"""Optional OrthoScope Classroom service.

Teachers create a classroom without an account. The server returns a six-digit
join code and a one-time teacher key (only its SHA-256 hash is stored). Students
join with the code and receive an auto-generated anonymous handle and token.
No names, email addresses, IP addresses, accounts or free-text answers are
stored. The classroom tables live beside the existing feedback/analytics tables
and do not change their schema or retention.

Question metadata (IDs, activity IDs and concept labels) is supplied by the
teacher client from the existing lessons, draft annotations and documented
cases. Scoring is done in the browser; this low-stakes classroom service stores
the reported correctness and computed statistics. It is not an exam proctor.
"""
from __future__ import annotations

import hashlib
import json
import re
import secrets
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

from backend.config import Settings
from backend.errors import APIError
from backend.services.analytics import _RateLimiter
from research.utils import utc_now

JOIN_CODE_RE = re.compile(r"^\d{6}$")
HANDLE_ADJECTIVES = (
    "Calm", "Bright", "Curious", "Gentle", "Keen", "Lucky", "Mellow", "Nimble",
    "Quiet", "Steady", "Swift", "Warm", "Wise", "Bold", "Clever", "Kind",
)
HANDLE_ANIMALS = (
    "Otter", "Finch", "Heron", "Koala", "Lemur", "Lynx", "Marten", "Owl",
    "Panda", "Robin", "Seal", "Sparrow", "Tiger", "Turtle", "Whale", "Wren",
)
LOW_ACCURACY_THRESHOLD = 70.0


def _hash_secret(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _pct(correct: int, attempts: int) -> float | None:
    return round(100.0 * correct / attempts, 1) if attempts else None


class ClassroomService:
    """SQLite-backed classroom rooms, anonymous participation and reports."""

    def __init__(self, settings: Settings):
        self.db_path = Path(settings.db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.retention_days = max(1, int(getattr(settings, "classroom_closed_retention_days", 30) or 30))
        self._lock = threading.Lock()
        self._limiter = _RateLimiter()
        self._init_schema()

    # ------------------------------------------------------------------ storage
    def _connect(self) -> sqlite3.Connection:
        con = sqlite3.connect(str(self.db_path), timeout=10.0)
        con.row_factory = sqlite3.Row
        return con

    def _init_schema(self) -> None:
        with self._lock, self._connect() as con:
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS classrooms (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    join_code TEXT NOT NULL UNIQUE,
                    host_key_hash TEXT NOT NULL,
                    activities_json TEXT NOT NULL,
                    questions_json TEXT NOT NULL,
                    leaderboard_enabled INTEGER NOT NULL DEFAULT 1,
                    live_active INTEGER NOT NULL DEFAULT 0,
                    live_started_at TEXT,
                    live_ended_at TEXT,
                    closed INTEGER NOT NULL DEFAULT 0,
                    closed_at TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS classroom_participants (
                    id TEXT PRIMARY KEY,
                    classroom_id TEXT NOT NULL,
                    token_hash TEXT NOT NULL UNIQUE,
                    handle TEXT NOT NULL,
                    joined_at TEXT NOT NULL,
                    last_seen_at TEXT NOT NULL
                )
                """
            )
            con.execute(
                """
                CREATE TABLE IF NOT EXISTS classroom_attempts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    classroom_id TEXT NOT NULL,
                    participant_id TEXT NOT NULL,
                    question_id TEXT NOT NULL,
                    activity_id TEXT NOT NULL,
                    concept TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    correct INTEGER NOT NULL,
                    elapsed_ms INTEGER,
                    live INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                )
                """
            )
            con.execute("CREATE INDEX IF NOT EXISTS idx_classrooms_join_code ON classrooms(join_code)")
            con.execute("CREATE INDEX IF NOT EXISTS idx_classroom_participants_room ON classroom_participants(classroom_id)")
            con.execute("CREATE INDEX IF NOT EXISTS idx_classroom_attempts_room ON classroom_attempts(classroom_id)")
            con.execute("CREATE INDEX IF NOT EXISTS idx_classroom_attempts_participant ON classroom_attempts(participant_id)")
            # One class-mode answer per participant and question; practice and adaptive may repeat.
            con.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_classroom_class_once "
                "ON classroom_attempts(participant_id, question_id) WHERE mode = 'class'"
            )
            # Lightweight migration for classrooms created before closed_at existed.
            columns = {r["name"] for r in con.execute("PRAGMA table_info(classrooms)").fetchall()}
            if "closed_at" not in columns:
                con.execute("ALTER TABLE classrooms ADD COLUMN closed_at TEXT")
            con.execute(
                "UPDATE classrooms SET closed_at = COALESCE(live_ended_at, updated_at) "
                "WHERE closed = 1 AND closed_at IS NULL"
            )
            self._purge_expired(con)

    def _purge_expired(self, con: sqlite3.Connection) -> int:
        """Remove closed classrooms whose retention window has passed."""
        cutoff = (datetime.now(timezone.utc) - timedelta(days=self.retention_days)).strftime("%Y-%m-%dT%H:%M:%SZ")
        rows = con.execute(
            "SELECT id FROM classrooms WHERE closed = 1 AND closed_at IS NOT NULL AND closed_at < ?",
            (cutoff,),
        ).fetchall()
        for row in rows:
            con.execute("DELETE FROM classroom_attempts WHERE classroom_id = ?", (row["id"],))
            con.execute("DELETE FROM classroom_participants WHERE classroom_id = ?", (row["id"],))
            con.execute("DELETE FROM classrooms WHERE id = ?", (row["id"],))
        if rows:
            # Commit now: the caller may raise (for example 404 for the purged room),
            # and sqlite3 would otherwise roll back this cleanup with that exception.
            con.commit()
        return len(rows)

    @staticmethod
    def _header(request, name: str) -> str:
        headers = getattr(request, "headers", None) if request is not None else None
        if not headers:
            return ""
        return (headers.get(name) or "").strip()

    @staticmethod
    def _visitor_identity(request) -> str:
        """Bucket for unauthenticated create/join calls.

        A separate web service (the documented deployment) reaches the API from its own
        non-loopback address, so the proxy-provided visitor address must win over the
        socket peer. Authenticated classroom routes use credential hashes instead, so a
        shared school or proxy address never merges whole classes into one bucket.
        """
        peer = request.client.host if getattr(request, "client", None) else "unknown"
        forwarded = (request.headers.get("x-forwarded-for") or "") if getattr(request, "headers", None) else ""
        first = forwarded.split(",")[0].strip()
        if first and first.lower() != "unknown":
            return f"visitor:{first}"
        return f"visitor:{peer}"

    @staticmethod
    def _secret_identity(scope: str, secret: str) -> str:
        return f"{scope}:{_hash_secret(secret)}"

    def _check_limit(self, request, bucket: str, limit: int, window: int, identity: str | None = None) -> None:
        if request is None:
            return
        key = identity or self._visitor_identity(request)
        self._limiter.check(key, f"classroom:{bucket}", limit, window)

    # ------------------------------------------------------------------ lookups / auth
    @staticmethod
    def _meta(row: sqlite3.Row | dict) -> dict:
        return {
            "id": row["id"],
            "title": row["title"],
            "join_code": row["join_code"],
            "leaderboard_enabled": bool(row["leaderboard_enabled"]),
            "live_active": bool(row["live_active"]),
            "live_state": "live" if row["live_active"] else ("ended" if row["live_ended_at"] else "idle"),
            "live_started_at": row["live_started_at"],
            "live_ended_at": row["live_ended_at"],
            "closed": bool(row["closed"]),
            "closed_at": row["closed_at"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "activities": json.loads(row["activities_json"]),
            "questions": json.loads(row["questions_json"]),
        }

    @staticmethod
    def _participant(row: sqlite3.Row) -> dict:
        return {
            "id": row["id"],
            "classroom_id": row["classroom_id"],
            "handle": row["handle"],
            "joined_at": row["joined_at"],
        }

    def _require_host(self, con: sqlite3.Connection, classroom_id: str, request) -> dict:
        row = con.execute("SELECT * FROM classrooms WHERE id = ?", (classroom_id,)).fetchone()
        if not row:
            raise APIError(404, "classroom_not_found", "That classroom could not be found. Check the classroom ID and try again.")
        key = (request.headers.get("x-classroom-key") or "").strip() if request is not None else ""
        if not key or not secrets.compare_digest(_hash_secret(key), row["host_key_hash"]):
            raise APIError(403, "classroom_access_required", "Teacher access requires the classroom key created with this classroom.")
        return self._meta(row)

    def _require_participant(self, con: sqlite3.Connection, classroom_id: str, request) -> tuple[dict, dict]:
        row = con.execute("SELECT * FROM classrooms WHERE id = ?", (classroom_id,)).fetchone()
        if not row:
            raise APIError(404, "classroom_not_found", "That classroom is no longer available.")
        token = (request.headers.get("x-participant-token") or "").strip() if request is not None else ""
        participant = con.execute(
            "SELECT * FROM classroom_participants WHERE classroom_id = ? AND token_hash = ?",
            (classroom_id, _hash_secret(token)) if token else (classroom_id, ""),
        ).fetchone()
        if not token or not participant:
            raise APIError(403, "classroom_participant_required", "Join the classroom again to continue.")
        return self._meta(row), self._participant(participant)

    @staticmethod
    def _find_question(meta: dict, question_id: str) -> dict | None:
        for item in meta["questions"]:
            if item["id"] == question_id:
                return item
        return None

    # ------------------------------------------------------------------ read models
    def _leaderboard(self, con: sqlite3.Connection, meta: dict, viewer_id: str | None = None) -> list[dict]:
        total = len(meta["questions"])
        participants = con.execute(
            "SELECT id, handle, joined_at FROM classroom_participants WHERE classroom_id = ? ORDER BY joined_at, id",
            (meta["id"],),
        ).fetchall()
        agg_rows = con.execute(
            "SELECT participant_id, COUNT(*) AS answered, COALESCE(SUM(correct), 0) AS correct, "
            "COALESCE(SUM(elapsed_ms), 0) AS elapsed_ms "
            "FROM classroom_attempts WHERE classroom_id = ? AND mode = 'class' GROUP BY participant_id",
            (meta["id"],),
        ).fetchall()
        agg = {r["participant_id"]: r for r in agg_rows}
        entries: list[dict] = []
        for p in participants:
            a = agg.get(p["id"])
            answered = int(a["answered"]) if a else 0
            correct = int(a["correct"]) if a else 0
            elapsed = int(a["elapsed_ms"] or 0) if a else 0
            entries.append(
                {
                    "participant_id": p["id"],
                    "handle": p["handle"],
                    "correct": correct,
                    "answered": answered,
                    "total": total,
                    "completion_pct": round(100.0 * answered / total, 1) if total else 0.0,
                    "elapsed_ms": elapsed,
                    "joined_at": p["joined_at"],
                    "is_you": bool(viewer_id and p["id"] == viewer_id),
                }
            )
        entries.sort(
            key=lambda e: (
                -e["correct"],
                e["elapsed_ms"] if e["answered"] else 10**12,
                -e["answered"],
                e["handle"].lower(),
                e["participant_id"],
            )
        )
        for index, entry in enumerate(entries, start=1):
            entry["rank"] = index
        return entries

    def _progress(self, con: sqlite3.Connection, meta: dict, participant_id: str) -> dict:
        questions = meta["questions"]
        total = len(questions)
        rows = con.execute(
            "SELECT question_id, correct, mode, id, created_at FROM classroom_attempts "
            "WHERE participant_id = ? ORDER BY id DESC",
            (participant_id,),
        ).fetchall()
        class_answers: dict[str, dict] = {}
        latest: dict[str, sqlite3.Row] = {}
        practice_attempts = 0
        adaptive_attempts = 0
        for r in rows:
            if r["mode"] == "class":
                class_answers[r["question_id"]] = {"correct": bool(r["correct"])}
            elif r["mode"] == "practice":
                practice_attempts += 1
            elif r["mode"] == "adaptive":
                adaptive_attempts += 1
            if r["question_id"] not in latest:
                latest[r["question_id"]] = r
        valid_ids = {q["id"] for q in questions}
        missed_question_ids = [
            q["id"] for q in questions if q["id"] in latest and not bool(latest[q["id"]]["correct"])
        ]
        answered = sum(1 for qid in class_answers if qid in valid_ids)
        correct = sum(1 for qid, ans in class_answers.items() if qid in valid_ids and ans["correct"])
        return {
            "total": total,
            "answered": answered,
            "correct": correct,
            "completed": bool(total and answered >= total),
            "completion_pct": round(100.0 * answered / total, 1) if total else 0.0,
            "practice_attempts": practice_attempts,
            "adaptive_attempts": adaptive_attempts,
            "missed_question_ids": missed_question_ids,
            "class_answers": class_answers,
            "rank": None,
        }

    def _student_state(self, con: sqlite3.Connection, meta: dict, participant: dict) -> dict:
        progress = self._progress(con, meta, participant["id"])
        live_state = meta["live_state"]
        leaderboard = None
        leaderboard_total = None
        if meta["leaderboard_enabled"] and live_state != "idle":
            full = self._leaderboard(con, meta, viewer_id=participant["id"])
            leaderboard = full[:12]
            leaderboard_total = len(full)
            for entry in full:
                if entry["is_you"]:
                    progress["rank"] = entry["rank"]
                    break
        count = con.execute(
            "SELECT COUNT(*) AS n FROM classroom_participants WHERE classroom_id = ?", (meta["id"],)
        ).fetchone()["n"]
        public_meta = {
            "id": meta["id"],
            "title": meta["title"],
            "closed": meta["closed"],
            "leaderboard_enabled": meta["leaderboard_enabled"],
            "live_active": meta["live_active"],
            "live_state": live_state,
            "live_started_at": meta["live_started_at"],
            "live_ended_at": meta["live_ended_at"],
            "participant_count": int(count),
            "activities": meta["activities"],
            "questions": [
                {"id": q["id"], "activity_id": q["activity_id"], "kind": q["kind"], "concept": q["concept"]}
                for q in meta["questions"]
            ],
            "server_time": utc_now(),
        }
        return {
            "classroom": public_meta,
            "participant": {"handle": participant["handle"], "joined_at": participant["joined_at"]},
            "progress": progress,
            "leaderboard": [
                {k: v for k, v in entry.items() if k != "participant_id"} for entry in (leaderboard or [])
            ]
            if leaderboard is not None
            else None,
            "leaderboard_total": leaderboard_total,
        }

    def _teacher_report(self, con: sqlite3.Connection, meta: dict) -> dict:
        questions = meta["questions"]
        total = len(questions)
        activity_by_id = {a["id"]: a for a in meta["activities"]}
        participants = con.execute(
            "SELECT id, handle, joined_at, last_seen_at FROM classroom_participants WHERE classroom_id = ? ORDER BY joined_at, id",
            (meta["id"],),
        ).fetchall()
        attempts = con.execute(
            "SELECT participant_id, question_id, activity_id, concept, mode, correct, elapsed_ms, live "
            "FROM classroom_attempts WHERE classroom_id = ? ORDER BY id",
            (meta["id"],),
        ).fetchall()
        class_attempts = [a for a in attempts if a["mode"] == "class"]
        practice_attempts = sum(1 for a in attempts if a["mode"] == "practice")
        adaptive_attempts = sum(1 for a in attempts if a["mode"] == "adaptive")
        live_submissions = sum(1 for a in class_attempts if a["live"])

        q_agg: dict[str, dict] = {q["id"]: {"attempts": 0, "correct": 0} for q in questions}
        p_agg: dict[str, dict] = {
            p["id"]: {"answered": 0, "correct": 0, "practice_attempts": 0, "adaptive_attempts": 0}
            for p in participants
        }
        concept_agg: dict[str, dict] = {}
        for a in attempts:
            mode = a["mode"]
            if a["participant_id"] in p_agg:
                if mode == "class":
                    p_agg[a["participant_id"]]["answered"] += 1
                    p_agg[a["participant_id"]]["correct"] += int(a["correct"])
                elif mode == "practice":
                    p_agg[a["participant_id"]]["practice_attempts"] += 1
                elif mode == "adaptive":
                    p_agg[a["participant_id"]]["adaptive_attempts"] += 1
            if mode != "class":
                continue
            if a["question_id"] in q_agg:
                q_agg[a["question_id"]]["attempts"] += 1
                q_agg[a["question_id"]]["correct"] += int(a["correct"])
            concept = a["concept"]
            c = concept_agg.setdefault(concept, {"attempts": 0, "correct": 0})
            c["attempts"] += 1
            c["correct"] += int(a["correct"])

        leaderboard = self._leaderboard(con, meta)
        participant_by_id = {p["id"]: p for p in participants}
        leaderboard_out = []
        participants_out = []
        for entry in leaderboard:
            pid = entry["participant_id"]
            participant_row = participant_by_id.get(pid)
            practice_n = p_agg[pid]["practice_attempts"] if pid in p_agg else 0
            adaptive_n = p_agg[pid]["adaptive_attempts"] if pid in p_agg else 0
            leaderboard_out.append(
                {
                    "rank": entry["rank"],
                    "handle": entry["handle"],
                    "correct": entry["correct"],
                    "answered": entry["answered"],
                    "total": entry["total"],
                    "completion_pct": entry["completion_pct"],
                    "elapsed_ms": entry["elapsed_ms"],
                    "practice_attempts": practice_n,
                    "adaptive_attempts": adaptive_n,
                }
            )
            participants_out.append(
                {
                    "rank": entry["rank"],
                    "handle": entry["handle"],
                    "joined_at": participant_row["joined_at"] if participant_row else None,
                    "last_seen_at": participant_row["last_seen_at"] if participant_row else None,
                    "class_answered": entry["answered"],
                    "class_correct": entry["correct"],
                    "completion_pct": entry["completion_pct"],
                    "completed": bool(total and entry["answered"] >= total),
                    "practice_attempts": practice_n,
                    "adaptive_attempts": adaptive_n,
                }
            )

        activities_out = []
        for activity in meta["activities"]:
            act_q = [q for q in questions if q["activity_id"] == activity["id"]]
            att = sum(q_agg[q["id"]]["attempts"] for q in act_q)
            cor = sum(q_agg[q["id"]]["correct"] for q in act_q)
            activities_out.append(
                {
                    "id": activity["id"],
                    "kind": activity["kind"],
                    "label": activity["label"],
                    "question_count": len(act_q),
                    "attempts": att,
                    "correct": cor,
                    "accuracy_pct": _pct(cor, att),
                }
            )

        questions_out = []
        for q in questions:
            agg = q_agg[q["id"]]
            activity = activity_by_id.get(q["activity_id"], {})
            questions_out.append(
                {
                    "question_id": q["id"],
                    "activity_id": q["activity_id"],
                    "activity_label": activity.get("label", q["activity_id"]),
                    "kind": q["kind"],
                    "concept": q["concept"],
                    "attempts": agg["attempts"],
                    "correct": agg["correct"],
                    "accuracy_pct": _pct(agg["correct"], agg["attempts"]),
                }
            )

        concepts_out = []
        for concept, agg in concept_agg.items():
            accuracy = _pct(agg["correct"], agg["attempts"])
            if accuracy is None:
                continue
            concepts_out.append(
                {
                    "concept": concept,
                    "attempts": agg["attempts"],
                    "correct": agg["correct"],
                    "accuracy_pct": accuracy,
                }
            )
        concepts_out.sort(key=lambda c: (c["accuracy_pct"], -c["attempts"], c["concept"].lower()))
        misunderstood = [c for c in concepts_out if c["accuracy_pct"] < LOW_ACCURACY_THRESHOLD][:8]

        participants_count = len(participants)
        class_count = len(class_attempts)
        class_correct = sum(int(a["correct"]) for a in class_attempts)
        completed_count = sum(1 for p in participants if total and p_agg[p["id"]]["answered"] >= total)
        average_completion = (
            round(sum(100.0 * p_agg[p["id"]]["answered"] / total for p in participants) / participants_count, 1)
            if participants_count and total
            else 0.0
        )
        return {
            "classroom": {
                "id": meta["id"],
                "title": meta["title"],
                "join_code": meta["join_code"],
                "leaderboard_enabled": meta["leaderboard_enabled"],
                "live_active": meta["live_active"],
                "live_state": meta["live_state"],
                "live_started_at": meta["live_started_at"],
                "live_ended_at": meta["live_ended_at"],
                "closed": meta["closed"],
                "closed_at": meta["closed_at"],
                "created_at": meta["created_at"],
                "question_count": total,
                "activities": meta["activities"],
            },
            "summary": {
                "participants": participants_count,
                "participants_with_class_answers": sum(1 for p in participants if p_agg[p["id"]]["answered"] > 0),
                "participants_completed": completed_count,
                "completion_rate_pct": round(100.0 * completed_count / participants_count, 1) if participants_count else 0.0,
                "average_completion_pct": average_completion,
                "class_attempts": class_count,
                "class_correct": class_correct,
                "class_accuracy_pct": _pct(class_correct, class_count),
                "practice_attempts": practice_attempts,
                "adaptive_attempts": adaptive_attempts,
                "live_submissions": live_submissions,
                "total_questions": total,
            },
            "leaderboard": leaderboard_out,
            "participants": participants_out,
            "questions": questions_out,
            "activities": activities_out,
            "misunderstood_concepts": misunderstood,
            "low_accuracy_threshold_pct": LOW_ACCURACY_THRESHOLD,
            "generated_at": utc_now(),
        }

    # ------------------------------------------------------------------ public API methods
    def create(self, body, request=None) -> dict:
        self._check_limit(request, "create", 30, 60)
        raw_key = secrets.token_urlsafe(24)
        now = utc_now()
        activities = [
            {"id": a.id, "kind": a.kind, "label": a.label, "question_count": a.question_count}
            for a in body.activities
        ]
        questions = [
            {"id": q.id, "activity_id": q.activity_id, "kind": q.kind, "concept": q.concept}
            for q in body.questions
        ]
        activities_json = json.dumps(activities, ensure_ascii=False)
        questions_json = json.dumps(questions, ensure_ascii=False)
        with self._lock, self._connect() as con:
            self._purge_expired(con)
            row = None
            for _ in range(30):
                classroom_id = secrets.token_hex(6)
                join_code = str(100000 + secrets.randbelow(900000))
                try:
                    con.execute(
                        "INSERT INTO classrooms (id, title, join_code, host_key_hash, activities_json, questions_json, "
                        "leaderboard_enabled, live_active, closed, created_at, updated_at) "
                        "VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)",
                        (
                            classroom_id, body.title, join_code, _hash_secret(raw_key), activities_json, questions_json,
                            1 if body.leaderboard_enabled else 0, now, now,
                        ),
                    )
                    row = con.execute("SELECT * FROM classrooms WHERE id = ?", (classroom_id,)).fetchone()
                    break
                except sqlite3.IntegrityError:
                    continue
            if row is None:
                raise APIError(500, "classroom_create_failed", "Could not create a unique classroom code. Please try again.")
            meta = self._meta(row)
            report = self._teacher_report(con, meta)
        return {"classroom": report["classroom"], "teacher_key": raw_key, "report": report}

    def join(self, body, request=None) -> dict:
        self._check_limit(request, "join", 120, 60)
        code = body.join_code.strip()
        if not JOIN_CODE_RE.match(code):
            raise APIError(400, "invalid_join_code", "Enter the six-digit class code.")
        with self._lock, self._connect() as con:
            self._purge_expired(con)
            row = con.execute("SELECT * FROM classrooms WHERE join_code = ?", (code,)).fetchone()
            if not row:
                raise APIError(404, "classroom_not_found", "No classroom matches that six-digit code.")
            if row["closed"]:
                raise APIError(409, "classroom_closed", "This classroom is closed and is not accepting students.")
            meta = self._meta(row)
            existing = {r["handle"] for r in con.execute(
                "SELECT handle FROM classroom_participants WHERE classroom_id = ?", (meta["id"],)
            ).fetchall()}
            handle = ""
            for _ in range(40):
                candidate = f"{secrets.choice(HANDLE_ADJECTIVES)} {secrets.choice(HANDLE_ANIMALS)} {10 + secrets.randbelow(90)}"
                if candidate not in existing:
                    handle = candidate
                    break
            if not handle:
                handle = f"Learner {secrets.randbelow(9000) + 1000}"
            token = secrets.token_urlsafe(24)
            participant_id = secrets.token_hex(8)
            now = utc_now()
            con.execute(
                "INSERT INTO classroom_participants (id, classroom_id, token_hash, handle, joined_at, last_seen_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (participant_id, meta["id"], _hash_secret(token), handle, now, now),
            )
            participant = {"id": participant_id, "classroom_id": meta["id"], "handle": handle, "joined_at": now}
            state = self._student_state(con, meta, participant)
        return {"participant_token": token, "state": state}

    def state(self, classroom_id: str, request=None) -> dict:
        token = self._header(request, "x-participant-token")
        identity = self._secret_identity("participant", token) if token else None
        self._check_limit(request, "state", 6000, 60, identity)
        with self._lock, self._connect() as con:
            self._purge_expired(con)
            meta, participant = self._require_participant(con, classroom_id, request)
            con.execute(
                "UPDATE classroom_participants SET last_seen_at = ? WHERE id = ?",
                (utc_now(), participant["id"]),
            )
            return self._student_state(con, meta, participant)

    def answer(self, classroom_id: str, body, request=None) -> dict:
        token = self._header(request, "x-participant-token")
        identity = self._secret_identity("participant", token) if token else None
        self._check_limit(request, "answer", 12000, 60, identity)
        with self._lock, self._connect() as con:
            self._purge_expired(con)
            row = con.execute("SELECT * FROM classrooms WHERE id = ?", (classroom_id,)).fetchone()
            if not row:
                raise APIError(404, "classroom_not_found", "That classroom is no longer available.")
            participant_row = con.execute(
                "SELECT * FROM classroom_participants WHERE classroom_id = ? AND token_hash = ?",
                (classroom_id, _hash_secret(token)) if token else (classroom_id, ""),
            ).fetchone()
            if not token or not participant_row:
                raise APIError(403, "classroom_participant_required", "Join the classroom again to continue.")
            meta = self._meta(row)
            if meta["closed"]:
                raise APIError(409, "classroom_closed", "This classroom is closed and is not accepting answers.")
            if body.mode == "class" and meta["live_state"] == "ended":
                raise APIError(409, "live_ended", "The live round has ended. Class answers are locked; practice is still open.")
            question = self._find_question(meta, body.question_id)
            if not question:
                raise APIError(400, "unknown_question", "That question is not part of this classroom assignment.")
            now = utc_now()
            live = 1 if (meta["live_active"] and body.mode == "class") else 0
            try:
                con.execute(
                    "INSERT INTO classroom_attempts (classroom_id, participant_id, question_id, activity_id, concept, "
                    "mode, correct, elapsed_ms, live, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        classroom_id, participant_row["id"], question["id"], question["activity_id"], question["concept"],
                        body.mode, 1 if body.correct else 0, int(body.elapsed_ms or 0), live, now,
                    ),
                )
            except sqlite3.IntegrityError:
                raise APIError(409, "already_answered", "You already answered this question in class mode.")
            con.execute(
                "UPDATE classroom_participants SET last_seen_at = ? WHERE id = ?", (now, participant_row["id"])
            )
            participant = self._participant(participant_row)
            state = self._student_state(con, meta, participant)
        return {"accepted": True, "state": state}

    def teacher_report(self, classroom_id: str, request=None) -> dict:
        key = self._header(request, "x-classroom-key")
        identity = self._secret_identity("teacher", key) if key else None
        self._check_limit(request, "teacher", 3000, 60, identity)
        with self._lock, self._connect() as con:
            self._purge_expired(con)
            meta = self._require_host(con, classroom_id, request)
            return self._teacher_report(con, meta)

    def live_action(self, classroom_id: str, action: str, request=None) -> dict:
        key = self._header(request, "x-classroom-key")
        identity = self._secret_identity("teacher", key) if key else None
        self._check_limit(request, "live", 600, 60, identity)
        with self._lock, self._connect() as con:
            self._purge_expired(con)
            meta = self._require_host(con, classroom_id, request)
            now = utc_now()
            if action == "start":
                if meta["closed"]:
                    raise APIError(409, "classroom_closed", "This classroom is closed.")
                if meta["live_state"] == "ended":
                    raise APIError(409, "live_ended", "This live competition has ended. Create a new classroom for another round.")
                if meta["live_active"]:
                    raise APIError(409, "live_already_active", "The live competition is already active.")
                con.execute(
                    "UPDATE classrooms SET live_active = 1, live_started_at = ?, updated_at = ? WHERE id = ?",
                    (now, now, classroom_id),
                )
            elif action == "end":
                if not meta["live_active"]:
                    raise APIError(409, "live_not_active", "The live competition is not active.")
                con.execute(
                    "UPDATE classrooms SET live_active = 0, live_ended_at = ?, updated_at = ? WHERE id = ?",
                    (now, now, classroom_id),
                )
            elif action == "close":
                ended_at = meta["live_ended_at"]
                if meta["live_active"] and not ended_at:
                    ended_at = now
                con.execute(
                    "UPDATE classrooms SET closed = 1, live_active = 0, live_ended_at = ?, "
                    "closed_at = COALESCE(closed_at, ?), updated_at = ? WHERE id = ?",
                    (ended_at, now, now, classroom_id),
                )
            else:
                raise APIError(400, "invalid_action", "Action must be start, end or close.")
            row = con.execute("SELECT * FROM classrooms WHERE id = ?", (classroom_id,)).fetchone()
            return self._teacher_report(con, self._meta(row))

    def update_settings(self, classroom_id: str, leaderboard_enabled: bool, request=None) -> dict:
        key = self._header(request, "x-classroom-key")
        identity = self._secret_identity("teacher", key) if key else None
        self._check_limit(request, "settings", 1200, 60, identity)
        with self._lock, self._connect() as con:
            self._purge_expired(con)
            self._require_host(con, classroom_id, request)
            con.execute(
                "UPDATE classrooms SET leaderboard_enabled = ?, updated_at = ? WHERE id = ?",
                (1 if leaderboard_enabled else 0, utc_now(), classroom_id),
            )
            row = con.execute("SELECT * FROM classrooms WHERE id = ?", (classroom_id,)).fetchone()
            return self._teacher_report(con, self._meta(row))

    def delete_classroom(self, classroom_id: str, request=None) -> dict:
        key = self._header(request, "x-classroom-key")
        identity = self._secret_identity("teacher", key) if key else None
        self._check_limit(request, "delete", 120, 60, identity)
        with self._lock, self._connect() as con:
            self._purge_expired(con)
            self._require_host(con, classroom_id, request)
            con.execute("DELETE FROM classroom_attempts WHERE classroom_id = ?", (classroom_id,))
            con.execute("DELETE FROM classroom_participants WHERE classroom_id = ?", (classroom_id,))
            con.execute("DELETE FROM classrooms WHERE id = ?", (classroom_id,))
        return {"deleted": True, "classroom_id": classroom_id}
