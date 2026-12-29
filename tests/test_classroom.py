"""OrthoScope Classroom API tests: anonymous joins, live rounds, adaptive misses, reports and privacy."""
from __future__ import annotations

import copy
import json
import re
import sqlite3
from pathlib import Path
from types import SimpleNamespace

import pytest

from backend.errors import APIError
from backend.schemas import ClassroomCreate, ClassroomJoinRequest

BASE_PAYLOAD = {
    "title": "Imaging 101",
    "leaderboard_enabled": True,
    "activities": [
        {"id": "quiz:mri_basics", "kind": "quiz", "label": "MRI basics", "question_count": 1},
        {"id": "identify:hand-dorsoplantar", "kind": "identify", "label": "Hand — Dorsoplantar view", "question_count": 2},
        {"id": "case:acl-tear", "kind": "case", "label": "ACL tear", "question_count": 1},
    ],
    "questions": [
        {"id": "quiz:mri_basics:q1", "activity_id": "quiz:mri_basics", "kind": "quiz", "concept": "MRI basics"},
        {"id": "identify:hand-dorsoplantar:scaphoid", "activity_id": "identify:hand-dorsoplantar", "kind": "identify", "concept": "Scaphoid"},
        {"id": "identify:hand-dorsoplantar:lunate", "activity_id": "identify:hand-dorsoplantar", "kind": "identify", "concept": "Lunate"},
        {"id": "case:acl-tear:q1", "activity_id": "case:acl-tear", "kind": "case", "concept": "ACL tear"},
    ],
}

Q1 = "quiz:mri_basics:q1"
Q2 = "identify:hand-dorsoplantar:scaphoid"
Q3 = "identify:hand-dorsoplantar:lunate"
Q4 = "case:acl-tear:q1"


def _payload(**overrides):
    data = copy.deepcopy(BASE_PAYLOAD)
    data.update(overrides)
    return data


def _create(client, **overrides):
    r = client.post("/api/classrooms", json=_payload(**overrides))
    assert r.status_code == 201, r.text
    return r.json()


def _join(client, code):
    r = client.post("/api/classrooms/join", json={"join_code": code})
    assert r.status_code == 200, r.text
    return r.json()


def _answer(client, classroom_id, token, question_id, correct=True, elapsed_ms=1000, mode="class"):
    return client.post(
        f"/api/classrooms/{classroom_id}/answers",
        headers={"X-Participant-Token": token},
        json={"question_id": question_id, "correct": correct, "elapsed_ms": elapsed_ms, "mode": mode},
    )


def _teacher(client, classroom_id, key):
    return client.get(f"/api/classrooms/{classroom_id}/teacher", headers={"X-Classroom-Key": key})


def _live(client, classroom_id, key, action):
    return client.post(f"/api/classrooms/{classroom_id}/live", headers={"X-Classroom-Key": key}, json={"action": action})


def _state(client, classroom_id, token):
    return client.get(f"/api/classrooms/{classroom_id}/state", headers={"X-Participant-Token": token})


# --------------------------------------------------------------------------- create / privacy
def test_create_classroom_returns_join_code_key_and_empty_report(demo_env):
    data = _create(demo_env.client)
    classroom = data["classroom"]
    assert re.fullmatch(r"\d{6}", classroom["join_code"])
    assert classroom["title"] == "Imaging 101"
    assert classroom["live_state"] == "idle" and classroom["closed"] is False
    assert classroom["question_count"] == 4
    assert len(classroom["activities"]) == 3
    key = data["teacher_key"]
    assert isinstance(key, str) and len(key) >= 24
    report = data["report"]
    assert report["summary"]["participants"] == 0
    assert report["summary"]["completion_rate_pct"] == 0.0
    assert report["summary"]["class_accuracy_pct"] is None
    assert report["leaderboard"] == [] and report["misunderstood_concepts"] == []
    assert len(report["questions"]) == 4 and len(report["activities"]) == 3

    # The teacher key is returned once and stored only as a hash. The classroom tables
    # do not change the main database schema version.
    db_path = Path(demo_env.settings.db_path)
    raw = db_path.read_bytes()
    assert key.encode() not in raw
    con = sqlite3.connect(str(db_path))
    try:
        assert con.execute("PRAGMA user_version").fetchone()[0] == 4
        row = con.execute("SELECT host_key_hash FROM classrooms WHERE id = ?", (classroom["id"],)).fetchone()
        assert row and row[0] != key and len(row[0]) == 64
        columns = [r[1] for r in con.execute("PRAGMA table_info(classroom_participants)").fetchall()]
        assert columns == ["id", "classroom_id", "token_hash", "handle", "joined_at", "last_seen_at"]
    finally:
        con.close()


def test_teacher_endpoints_require_the_classroom_key(demo_env):
    data = _create(demo_env.client)
    cid, key = data["classroom"]["id"], data["teacher_key"]
    for headers in ({}, {"X-Classroom-Key": "wrong"}, {"X-Research-Token": "s3cret-token"}):
        assert demo_env.client.get(f"/api/classrooms/{cid}/teacher", headers=headers).status_code == 403
        assert demo_env.client.post(f"/api/classrooms/{cid}/live", headers=headers, json={"action": "start"}).status_code == 403
        assert demo_env.client.post(f"/api/classrooms/{cid}/settings", headers=headers, json={"leaderboard_enabled": False}).status_code == 403
        assert demo_env.client.delete(f"/api/classrooms/{cid}", headers=headers).status_code == 403
    r = demo_env.client.get("/api/classrooms/doesnotexist/teacher", headers={"X-Classroom-Key": key})
    assert r.status_code == 404 and r.json()["error"]["code"] == "classroom_not_found"
    assert _teacher(demo_env.client, cid, key).status_code == 200


@pytest.mark.parametrize(
    "mutate",
    [
        lambda p: p.update(title="A"),
        lambda p: p.update(title="x" * 81),
        lambda p: p.update(title="Line\nbreak"),
        lambda p: p.update(activities=[], questions=[]),
        lambda p: p["activities"].append(copy.deepcopy(p["activities"][0])),
        lambda p: p["questions"].append(copy.deepcopy(p["questions"][0])),
        lambda p: p["questions"].append({"id": "quiz:nope:q1", "activity_id": "quiz:nope", "kind": "quiz", "concept": "Nope"}),
        lambda p: p["activities"][0].update(question_count=2),
        lambda p: p["activities"][1].update(id="quiz:hand", kind="quiz"),
        lambda p: p["questions"][0].update(kind="case"),
        lambda p: p["questions"][0].update(concept="   "),
        lambda p: p.update(leaderboard_enabled="not-a-bool"),
    ],
)
def test_create_rejects_invalid_assignments(demo_env, mutate):
    payload = _payload()
    mutate(payload)
    r = demo_env.client.post("/api/classrooms", json=payload)
    assert r.status_code == 422, r.text
    assert r.json()["error"]["code"] == "request_validation_error"


def test_limits_and_join_code_validation(demo_env):
    # At most 20 activities and 60 questions.
    many_activities = []
    many_questions = []
    for i in range(21):
        aid = f"quiz:lesson-{i}"
        many_activities.append({"id": aid, "kind": "quiz", "label": f"Lesson {i}", "question_count": 1})
        many_questions.append({"id": f"{aid}:q1", "activity_id": aid, "kind": "quiz", "concept": f"Concept {i}"})
    r = demo_env.client.post("/api/classrooms", json={"title": "Too many", "activities": many_activities, "questions": many_questions[:21]})
    assert r.status_code == 422
    aid = "quiz:big"
    questions = [{"id": f"{aid}:q{i}", "activity_id": aid, "kind": "quiz", "concept": f"Concept {i}"} for i in range(61)]
    r = demo_env.client.post(
        "/api/classrooms",
        json={"title": "Too many questions", "activities": [{"id": aid, "kind": "quiz", "label": "Big", "question_count": 61}], "questions": questions},
    )
    assert r.status_code == 422

    for code in ("12345", "1234567", "abcdef", "12345a", ""):
        r = demo_env.client.post("/api/classrooms/join", json={"join_code": code})
        assert r.status_code == 422, (code, r.text)
    r = demo_env.client.post("/api/classrooms/join", json={"join_code": "000000"})
    assert r.status_code in (404, 409)


# --------------------------------------------------------------------------- join / auth / privacy
def test_join_creates_anonymous_participant_without_personal_data(demo_env):
    data = _create(demo_env.client)
    cid, code = data["classroom"]["id"], data["classroom"]["join_code"]
    r = demo_env.client.post("/api/classrooms/join", json={"join_code": "111111"})
    if "111111" != code:
        assert r.status_code == 404 and r.json()["error"]["code"] == "classroom_not_found"

    joined = _join(demo_env.client, code)
    assert re.fullmatch(r"[A-Z][a-z]+ [A-Z][a-z]+ \d{2}", joined["state"]["participant"]["handle"])
    token = joined["participant_token"]
    state = joined["state"]
    assert state["classroom"]["title"] == "Imaging 101"
    assert state["progress"]["answered"] == 0 and state["progress"]["total"] == 4
    assert state["progress"]["missed_question_ids"] == []
    assert state["leaderboard"] is None
    assert "join_code" not in state["classroom"]

    # Token is stored only as a hash, never in the database file.
    db_path = Path(demo_env.settings.db_path)
    assert token.encode() not in db_path.read_bytes()
    con = sqlite3.connect(str(db_path))
    try:
        rows = con.execute("SELECT handle, token_hash FROM classroom_participants WHERE classroom_id = ?", (cid,)).fetchall()
        assert len(rows) == 1
        assert rows[0][0] == joined["state"]["participant"]["handle"]
        assert rows[0][1] != token and len(rows[0][1]) == 64
    finally:
        con.close()

    # A second join gets a separate anonymous identity.
    second = _join(demo_env.client, code)
    assert second["participant_token"] != token
    assert second["state"]["participant"]["handle"] != joined["state"]["participant"]["handle"]

    # Student state requires a valid token.
    for headers in ({}, {"X-Participant-Token": "wrong"}, {"X-Research-Token": "s3cret-token"}):
        r = demo_env.client.get(f"/api/classrooms/{cid}/state", headers=headers)
        assert r.status_code == 403 and r.json()["error"]["code"] == "classroom_participant_required"
    assert _state(demo_env.client, cid, token).status_code == 200


def test_closed_classroom_blocks_join_answers_and_live_start(demo_env):
    data = _create(demo_env.client)
    cid, code, key = data["classroom"]["id"], data["classroom"]["join_code"], data["teacher_key"]
    token = _join(demo_env.client, code)["participant_token"]

    r = _live(demo_env.client, cid, key, "close")
    assert r.status_code == 200
    report = r.json()
    assert report["classroom"]["closed"] is True and report["classroom"]["live_state"] == "idle"

    r = demo_env.client.post("/api/classrooms/join", json={"join_code": code})
    assert r.status_code == 409 and r.json()["error"]["code"] == "classroom_closed"
    r = _answer(demo_env.client, cid, token, Q1)
    assert r.status_code == 409 and r.json()["error"]["code"] == "classroom_closed"
    r = _live(demo_env.client, cid, key, "start")
    assert r.status_code == 409 and r.json()["error"]["code"] == "classroom_closed"
    # Existing participants can still see the closed state and their results.
    r = _state(demo_env.client, cid, token)
    assert r.status_code == 200 and r.json()["classroom"]["closed"] is True


# --------------------------------------------------------------------------- answering / adaptive
def test_class_answer_once_practice_and_adaptive_tracking(demo_env):
    data = _create(demo_env.client)
    cid, code, key = data["classroom"]["id"], data["classroom"]["join_code"], data["teacher_key"]
    token = _join(demo_env.client, code)["participant_token"]

    r = _answer(demo_env.client, cid, token, Q1, True, 1200, "class")
    assert r.status_code == 200 and r.json()["accepted"] is True
    r = _answer(demo_env.client, cid, token, Q1, True, 1200, "class")
    assert r.status_code == 409 and r.json()["error"]["code"] == "already_answered"
    # Practice and adaptive modes may repeat questions, including ones already answered in class.
    assert _answer(demo_env.client, cid, token, Q1, True, 500, "practice").status_code == 200
    assert _answer(demo_env.client, cid, token, Q1, False, 500, "adaptive").status_code == 200
    # Latest attempt for Q1 is now adaptive (wrong), so it is in the adaptive pool.
    state = _state(demo_env.client, cid, token).json()
    assert state["progress"]["missed_question_ids"] == [Q1]
    assert state["progress"]["class_answers"] == {Q1: {"correct": True}}

    # Wrong in class -> missed; wrong in adaptive keeps it; correct adaptive clears it.
    assert _answer(demo_env.client, cid, token, Q2, False, 2000, "class").status_code == 200
    state = _state(demo_env.client, cid, token).json()
    assert state["progress"]["missed_question_ids"] == [Q1, Q2]
    assert _answer(demo_env.client, cid, token, Q2, False, 900, "adaptive").status_code == 200
    state = _state(demo_env.client, cid, token).json()
    assert Q2 in state["progress"]["missed_question_ids"]
    assert _answer(demo_env.client, cid, token, Q2, True, 900, "adaptive").status_code == 200
    state = _state(demo_env.client, cid, token).json()
    assert Q2 not in state["progress"]["missed_question_ids"]

    # Practice mistakes also feed adaptive practice; a later correct answer clears them.
    assert _answer(demo_env.client, cid, token, Q3, False, 700, "practice").status_code == 200
    state = _state(demo_env.client, cid, token).json()
    assert Q3 in state["progress"]["missed_question_ids"]
    assert _answer(demo_env.client, cid, token, Q3, True, 700, "class").status_code == 200
    state = _state(demo_env.client, cid, token).json()
    assert Q3 not in state["progress"]["missed_question_ids"]

    progress = state["progress"]
    assert progress["answered"] == 3 and progress["correct"] == 2 and progress["total"] == 4
    assert progress["completed"] is False and progress["completion_pct"] == 75.0
    assert progress["practice_attempts"] == 2 and progress["adaptive_attempts"] == 3

    # Server validates assignment membership and basic fields.
    r = _answer(demo_env.client, cid, token, "quiz:mri_basics:unknown")
    assert r.status_code == 400 and r.json()["error"]["code"] == "unknown_question"
    assert _answer(demo_env.client, cid, token, Q4, True, -1, "class").status_code == 422
    assert _answer(demo_env.client, cid, token, Q4, True, 900001, "class").status_code == 422
    assert _answer(demo_env.client, cid, token, Q4, True, 100, "exam").status_code == 422
    r = demo_env.client.post(f"/api/classrooms/{cid}/answers", json={"question_id": Q4, "correct": True, "mode": "class"})
    assert r.status_code == 403

    # Practice and adaptive attempts are excluded from class completion and the teacher's class stats.
    report = _teacher(demo_env.client, cid, key).json()
    summary = report["summary"]
    assert summary["participants"] == 1
    assert summary["class_attempts"] == 3 and summary["class_correct"] == 2
    assert summary["practice_attempts"] == 2 and summary["adaptive_attempts"] == 3
    assert summary["participants_completed"] == 0
    q1_stat = next(q for q in report["questions"] if q["question_id"] == Q1)
    assert q1_stat["attempts"] == 1 and q1_stat["accuracy_pct"] == 100.0


# --------------------------------------------------------------------------- live / leaderboard
def test_live_competition_anonymous_leaderboard_and_settings(demo_env):
    data = _create(demo_env.client)
    cid, code, key = data["classroom"]["id"], data["classroom"]["join_code"], data["teacher_key"]
    p1 = _join(demo_env.client, code)
    p2 = _join(demo_env.client, code)
    p3 = _join(demo_env.client, code)
    t1, t2, t3 = p1["participant_token"], p2["participant_token"], p3["participant_token"]
    h1, h2, h3 = (p["state"]["participant"]["handle"] for p in (p1, p2, p3))

    # Leaderboard stays hidden before the live round starts.
    s1 = _state(demo_env.client, cid, t1).json()
    assert s1["leaderboard"] is None and s1["leaderboard_total"] is None and s1["progress"]["rank"] is None

    assert _live(demo_env.client, cid, key, "end").status_code == 409
    started = _live(demo_env.client, cid, key, "start")
    assert started.status_code == 200
    assert started.json()["classroom"]["live_state"] == "live" and started.json()["classroom"]["live_active"] is True
    assert _live(demo_env.client, cid, key, "start").status_code == 409

    # p3 and p1 both score 2 correct; p3 is faster so ranks first. p2 has 1 correct.
    assert _answer(demo_env.client, cid, t1, Q1, True, 3000, "class").status_code == 200
    assert _answer(demo_env.client, cid, t1, Q2, True, 1000, "class").status_code == 200
    assert _answer(demo_env.client, cid, t2, Q1, True, 1000, "class").status_code == 200
    assert _answer(demo_env.client, cid, t2, Q2, False, 1500, "class").status_code == 200
    assert _answer(demo_env.client, cid, t3, Q1, True, 1200, "class").status_code == 200
    assert _answer(demo_env.client, cid, t3, Q2, True, 1200, "class").status_code == 200

    s1 = _state(demo_env.client, cid, t1).json()
    assert s1["leaderboard"] is not None
    assert [e["handle"] for e in s1["leaderboard"]] == [h3, h1, h2]
    assert [e["rank"] for e in s1["leaderboard"]] == [1, 2, 3]
    assert [e["is_you"] for e in s1["leaderboard"]] == [False, True, False]
    assert s1["leaderboard"][0]["correct"] == 2 and s1["leaderboard"][0]["elapsed_ms"] == 2400
    assert s1["leaderboard"][0]["completion_pct"] == 50.0
    assert s1["progress"]["rank"] == 2 and s1["leaderboard_total"] == 3
    assert all("participant_id" not in e and "token" not in e for e in s1["leaderboard"])

    # Teacher sees the leaderboard even when hidden from students; setting hides it for students.
    r = demo_env.client.post(f"/api/classrooms/{cid}/settings", headers={"X-Classroom-Key": key}, json={"leaderboard_enabled": False})
    assert r.status_code == 200
    hidden_report = r.json()
    assert hidden_report["classroom"]["leaderboard_enabled"] is False
    assert [e["handle"] for e in hidden_report["leaderboard"]] == [h3, h1, h2]
    s1 = _state(demo_env.client, cid, t1).json()
    assert s1["leaderboard"] is None and s1["progress"]["rank"] is None
    assert _state(demo_env.client, cid, t2).json()["leaderboard"] is None

    # Turning it back on restores visibility during live and after the round ends.
    r = demo_env.client.post(f"/api/classrooms/{cid}/settings", headers={"X-Classroom-Key": key}, json={"leaderboard_enabled": True})
    assert r.status_code == 200
    assert _state(demo_env.client, cid, t1).json()["leaderboard"] is not None

    ended = _live(demo_env.client, cid, key, "end")
    assert ended.status_code == 200
    final_report = ended.json()
    assert final_report["classroom"]["live_state"] == "ended" and final_report["classroom"]["live_active"] is False
    assert final_report["summary"]["live_submissions"] == 6
    assert [e["handle"] for e in final_report["leaderboard"]] == [h3, h1, h2]
    s1 = _state(demo_env.client, cid, t1).json()
    assert s1["classroom"]["live_state"] == "ended" and s1["leaderboard"] is not None
    assert _live(demo_env.client, cid, key, "end").status_code == 409
    r = _live(demo_env.client, cid, key, "start")
    assert r.status_code == 409 and r.json()["error"]["code"] == "live_ended"

    # Once the live round ends, class answers are locked so final standings stay final.
    r = _answer(demo_env.client, cid, t2, Q3, True, 800, "class")
    assert r.status_code == 409 and r.json()["error"]["code"] == "live_ended"
    # Practice stays open after the live round and does not change class stats or rankings.
    assert _answer(demo_env.client, cid, t2, Q3, True, 800, "practice").status_code == 200
    report = _teacher(demo_env.client, cid, key).json()
    assert report["summary"]["live_submissions"] == 6
    assert report["summary"]["class_attempts"] == 6
    assert report["summary"]["practice_attempts"] == 1
    assert [e["handle"] for e in report["leaderboard"]] == [h3, h1, h2]


# --------------------------------------------------------------------------- reports
def test_teacher_report_statistics_and_misunderstood_concepts(demo_env):
    data = _create(demo_env.client)
    cid, code, key = data["classroom"]["id"], data["classroom"]["join_code"], data["teacher_key"]
    p1 = _join(demo_env.client, code)
    p2 = _join(demo_env.client, code)
    p3 = _join(demo_env.client, code)
    t1, t2 = p1["participant_token"], p2["participant_token"]
    h1, h2, h3 = (p["state"]["participant"]["handle"] for p in (p1, p2, p3))

    # p1 completes all four questions (2 correct) and uses practice/adaptive.
    _answer(demo_env.client, cid, t1, Q1, True, 1000)
    _answer(demo_env.client, cid, t1, Q2, False, 1200)
    _answer(demo_env.client, cid, t1, Q3, False, 1400)
    _answer(demo_env.client, cid, t1, Q4, True, 1600)
    _answer(demo_env.client, cid, t1, Q2, True, 800, "practice")
    _answer(demo_env.client, cid, t1, Q2, True, 700, "practice")
    _answer(demo_env.client, cid, t1, Q3, False, 900, "adaptive")
    # p2 answers three (2 correct): Scaphoid right, Lunate wrong, ACL right.
    _answer(demo_env.client, cid, t2, Q1, True, 900)
    _answer(demo_env.client, cid, t2, Q2, False, 1100)
    _answer(demo_env.client, cid, t2, Q3, True, 1300)
    # p3 joins but does not answer.

    r = _teacher(demo_env.client, cid, key)
    assert r.status_code == 200
    report = r.json()
    summary = report["summary"]
    assert summary["participants"] == 3
    assert summary["participants_with_class_answers"] == 2
    assert summary["participants_completed"] == 1
    assert summary["completion_rate_pct"] == 33.3
    assert summary["average_completion_pct"] == 58.3
    assert summary["class_attempts"] == 7 and summary["class_correct"] == 4
    assert summary["class_accuracy_pct"] == 57.1
    assert summary["practice_attempts"] == 2 and summary["adaptive_attempts"] == 1
    assert summary["live_submissions"] == 0
    assert summary["total_questions"] == 4

    by_q = {q["question_id"]: q for q in report["questions"]}
    assert (by_q[Q1]["attempts"], by_q[Q1]["correct"], by_q[Q1]["accuracy_pct"]) == (2, 2, 100.0)
    assert (by_q[Q2]["attempts"], by_q[Q2]["correct"], by_q[Q2]["accuracy_pct"]) == (2, 0, 0.0)
    assert (by_q[Q3]["attempts"], by_q[Q3]["correct"], by_q[Q3]["accuracy_pct"]) == (2, 1, 50.0)
    assert (by_q[Q4]["attempts"], by_q[Q4]["correct"], by_q[Q4]["accuracy_pct"]) == (1, 1, 100.0)
    assert by_q[Q2]["concept"] == "Scaphoid" and by_q[Q2]["kind"] == "identify"
    assert by_q[Q2]["activity_label"] == "Hand — Dorsoplantar view"

    by_act = {a["id"]: a for a in report["activities"]}
    assert (by_act["quiz:mri_basics"]["attempts"], by_act["quiz:mri_basics"]["accuracy_pct"]) == (2, 100.0)
    assert (by_act["identify:hand-dorsoplantar"]["attempts"], by_act["identify:hand-dorsoplantar"]["correct"]) == (4, 1)
    assert by_act["identify:hand-dorsoplantar"]["accuracy_pct"] == 25.0
    assert by_act["identify:hand-dorsoplantar"]["question_count"] == 2
    assert by_act["case:acl-tear"]["accuracy_pct"] == 100.0

    concepts = report["misunderstood_concepts"]
    assert report["low_accuracy_threshold_pct"] == 70.0
    assert [(c["concept"], c["attempts"], c["correct"], c["accuracy_pct"]) for c in concepts] == [
        ("Scaphoid", 2, 0, 0.0),
        ("Lunate", 2, 1, 50.0),
    ]
    assert all(c["accuracy_pct"] < 70.0 for c in concepts)

    # Anonymous leaderboard: correct answers first, then total time. h2 has the same
    # two correct answers as h1 but was faster (3300 ms vs 5200 ms), so h2 ranks first.
    assert [e["handle"] for e in report["leaderboard"]] == [h2, h1, h3]
    assert [e["rank"] for e in report["leaderboard"]] == [1, 2, 3]
    assert report["leaderboard"][0]["practice_attempts"] == 0
    assert report["leaderboard"][0]["adaptive_attempts"] == 0
    assert report["leaderboard"][1]["practice_attempts"] == 2
    assert report["leaderboard"][1]["adaptive_attempts"] == 1
    assert report["leaderboard"][2]["answered"] == 0 and report["leaderboard"][2]["completion_pct"] == 0.0
    assert [p["handle"] for p in report["participants"]] == [h2, h1, h3]
    assert report["participants"][0]["completed"] is False and report["participants"][1]["completed"] is True
    assert report["participants"][0]["completion_pct"] == 75.0
    assert report["participants"][0]["joined_at"] is not None and report["participants"][1]["last_seen_at"] is not None

    # The report contains no credentials or tokens.
    body = json.dumps(report)
    assert key not in body and t1 not in body and t2 not in body
    assert "token" not in body and "host_key_hash" not in body
    assert "generated_at" in report


def test_cors_preflight_allows_classroom_auth_headers(demo_env):
    r = demo_env.client.options(
        "/api/classrooms/abc/state",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "content-type,x-classroom-key,x-participant-token",
        },
    )
    assert r.status_code == 200, r.text
    allowed = r.headers.get("access-control-allow-headers", "").lower()
    assert "x-classroom-key" in allowed
    assert "x-participant-token" in allowed
    r = demo_env.client.options(
        "/api/classrooms/abc",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "DELETE",
            "Access-Control-Request-Headers": "x-classroom-key",
        },
    )
    assert r.status_code == 200
    assert "delete" in r.headers.get("access-control-allow-methods", "").lower()



# --------------------------------------------------------------------------- audit regressions
def test_leaderboard_ranks_correct_then_time_then_answered(demo_env):
    data = _create(demo_env.client)
    cid, code, key = data["classroom"]["id"], data["classroom"]["join_code"], data["teacher_key"]
    p1 = _join(demo_env.client, code)
    p2 = _join(demo_env.client, code)
    p3 = _join(demo_env.client, code)
    p4 = _join(demo_env.client, code)
    t1, t2, t3, t4 = (p["participant_token"] for p in (p1, p2, p3, p4))
    h1, h2, h3, h4 = (p["state"]["participant"]["handle"] for p in (p1, p2, p3, p4))
    assert _live(demo_env.client, cid, key, "start").status_code == 200

    # h1: 1 correct, 1 answered, 1000 ms.
    assert _answer(demo_env.client, cid, t1, Q1, True, 1000).status_code == 200
    # h2: 1 correct, 2 answered, 4100 ms (same correct total as h1, but slower).
    assert _answer(demo_env.client, cid, t2, Q1, True, 4000).status_code == 200
    assert _answer(demo_env.client, cid, t2, Q2, False, 100).status_code == 200
    # h4: 0 correct, 1 answered. h3: joined only, 0 correct, 0 answered.
    assert _answer(demo_env.client, cid, t4, Q1, False, 100).status_code == 200

    state = _state(demo_env.client, cid, t1).json()
    assert [e["handle"] for e in state["leaderboard"]] == [h1, h2, h4, h3]
    assert [e["rank"] for e in state["leaderboard"]] == [1, 2, 3, 4]
    assert state["leaderboard"][0]["answered"] == 1 and state["leaderboard"][0]["elapsed_ms"] == 1000
    assert state["leaderboard"][1]["answered"] == 2 and state["leaderboard"][1]["elapsed_ms"] == 4100
    assert state["leaderboard"][2]["correct"] == 0 and state["leaderboard"][2]["answered"] == 1
    assert state["leaderboard"][3]["answered"] == 0 and state["leaderboard"][3]["rank"] == 4
    assert state["progress"]["rank"] == 1 and state["leaderboard_total"] == 4

    report = _teacher(demo_env.client, cid, key).json()
    assert [e["handle"] for e in report["leaderboard"]] == [h1, h2, h4, h3]
    assert [p["handle"] for p in report["participants"]] == [h1, h2, h4, h3]
    assert report["participants"][1]["completed"] is False


def test_teacher_delete_removes_classroom_and_anonymous_data(demo_env):
    data = _create(demo_env.client)
    cid, code, key = data["classroom"]["id"], data["classroom"]["join_code"], data["teacher_key"]
    joined = _join(demo_env.client, code)
    token = joined["participant_token"]
    assert _answer(demo_env.client, cid, token, Q1, True, 500).status_code == 200

    r = demo_env.client.delete(f"/api/classrooms/{cid}")
    assert r.status_code == 403 and r.json()["error"]["code"] == "classroom_access_required"
    r = demo_env.client.delete(f"/api/classrooms/{cid}", headers={"X-Classroom-Key": "wrong"})
    assert r.status_code == 403
    r = demo_env.client.delete("/api/classrooms/doesnotexist", headers={"X-Classroom-Key": key})
    assert r.status_code == 404

    r = demo_env.client.delete(f"/api/classrooms/{cid}", headers={"X-Classroom-Key": key})
    assert r.status_code == 200 and r.json() == {"deleted": True, "classroom_id": cid}
    assert _teacher(demo_env.client, cid, key).status_code == 404
    assert _state(demo_env.client, cid, token).status_code == 404
    assert demo_env.client.post("/api/classrooms/join", json={"join_code": code}).status_code == 404
    assert _live(demo_env.client, cid, key, "start").status_code == 404

    con = sqlite3.connect(str(demo_env.settings.db_path))
    try:
        assert con.execute("SELECT COUNT(*) FROM classrooms WHERE id = ?", (cid,)).fetchone()[0] == 0
        assert con.execute("SELECT COUNT(*) FROM classroom_participants WHERE classroom_id = ?", (cid,)).fetchone()[0] == 0
        assert con.execute("SELECT COUNT(*) FROM classroom_attempts WHERE classroom_id = ?", (cid,)).fetchone()[0] == 0
    finally:
        con.close()


def test_closed_classroom_expires_after_retention_window(demo_env):
    data = _create(demo_env.client)
    cid, code, key = data["classroom"]["id"], data["classroom"]["join_code"], data["teacher_key"]
    token = _join(demo_env.client, code)["participant_token"]
    assert _answer(demo_env.client, cid, token, Q1, True, 500).status_code == 200
    closed = _live(demo_env.client, cid, key, "close")
    assert closed.status_code == 200
    assert closed.json()["classroom"]["closed"] is True
    assert closed.json()["classroom"]["closed_at"] is not None

    con = sqlite3.connect(str(demo_env.settings.db_path))
    try:
        con.execute("UPDATE classrooms SET closed_at = ? WHERE id = ?", ("2000-01-01T00:00:00Z", cid))
        con.commit()
    finally:
        con.close()

    # Creating another classroom runs the retention cleanup for closed rooms past the window.
    fresh = _create(demo_env.client, title="Next period")
    assert _teacher(demo_env.client, fresh["classroom"]["id"], fresh["teacher_key"]).status_code == 200
    assert _teacher(demo_env.client, cid, key).status_code == 404
    assert _state(demo_env.client, cid, token).status_code == 404
    con = sqlite3.connect(str(demo_env.settings.db_path))
    try:
        for table in ("classrooms", "classroom_participants", "classroom_attempts"):
            col = "id" if table == "classrooms" else "classroom_id"
            assert con.execute(f"SELECT COUNT(*) FROM {table} WHERE {col} = ?", (cid,)).fetchone()[0] == 0
    finally:
        con.close()



@pytest.mark.parametrize("route", ["teacher", "state", "answer", "live", "settings", "delete"])
def test_expired_closed_classroom_is_purged_on_every_route(demo_env, route):
    data = _create(demo_env.client, title=f"Expiry via {route}")
    cid, code, key = data["classroom"]["id"], data["classroom"]["join_code"], data["teacher_key"]
    token = _join(demo_env.client, code)["participant_token"]
    assert _answer(demo_env.client, cid, token, Q1, True, 500).status_code == 200
    assert _live(demo_env.client, cid, key, "close").status_code == 200
    con = sqlite3.connect(str(demo_env.settings.db_path))
    try:
        con.execute("UPDATE classrooms SET closed_at = ? WHERE id = ?", ("2000-01-01T00:00:00Z", cid))
        con.commit()
    finally:
        con.close()

    if route == "teacher":
        r = _teacher(demo_env.client, cid, key)
    elif route == "state":
        r = _state(demo_env.client, cid, token)
    elif route == "answer":
        r = _answer(demo_env.client, cid, token, Q2, True, 400, "practice")
    elif route == "live":
        r = _live(demo_env.client, cid, key, "start")
    elif route == "settings":
        r = demo_env.client.post(
            f"/api/classrooms/{cid}/settings",
            headers={"X-Classroom-Key": key},
            json={"leaderboard_enabled": False},
        )
    else:
        r = demo_env.client.delete(f"/api/classrooms/{cid}", headers={"X-Classroom-Key": key})

    assert r.status_code == 404
    assert r.json()["error"]["code"] == "classroom_not_found"
    con = sqlite3.connect(str(demo_env.settings.db_path))
    try:
        for table in ("classrooms", "classroom_participants", "classroom_attempts"):
            col = "id" if table == "classrooms" else "classroom_id"
            assert con.execute(f"SELECT COUNT(*) FROM {table} WHERE {col} = ?", (cid,)).fetchone()[0] == 0
    finally:
        con.close()

def _fake_request(peer: str, forwarded: str | None = None, headers: dict | None = None):
    merged: dict[str, str] = {}
    if forwarded:
        merged["x-forwarded-for"] = forwarded
    if headers:
        merged.update(headers)
    return SimpleNamespace(client=SimpleNamespace(host=peer), headers=merged)


def test_rate_limit_identity_behind_separate_web_service_and_per_credential(demo_env, monkeypatch):
    svc = demo_env.client.app.state.services.classrooms
    body = ClassroomCreate.model_validate(_payload())
    peer = "10.42.0.9"  # non-loopback web service address, shared by every visitor

    visitor_a = _fake_request(peer, "203.0.113.10")
    for _ in range(30):
        svc.create(body, request=visitor_a)
    with pytest.raises(APIError) as exc:
        svc.create(body, request=visitor_a)
    assert exc.value.status_code == 429 and exc.value.code == "rate_limited"

    # A different proxy-forwarded visitor behind the same web service is not throttled.
    created = svc.create(body, request=_fake_request(peer, "203.0.113.11"))
    cid = created["classroom"]["id"]
    code = created["classroom"]["join_code"]
    key = created["teacher_key"]
    p1 = svc.join(ClassroomJoinRequest(join_code=code), request=_fake_request(peer, "198.51.100.7"))
    p2 = svc.join(ClassroomJoinRequest(join_code=code), request=_fake_request(peer, "198.51.100.7"))

    calls: list[tuple[str, str]] = []
    monkeypatch.setattr(svc._limiter, "check", lambda client, bucket, limit, window: calls.append((client, bucket)))
    svc.state(cid, request=_fake_request(peer, "198.51.100.7", {"x-participant-token": p1["participant_token"]}))
    svc.state(cid, request=_fake_request(peer, "198.51.100.7", {"x-participant-token": p2["participant_token"]}))
    svc.teacher_report(cid, request=_fake_request(peer, "198.51.100.7", {"x-classroom-key": key}))
    with pytest.raises(APIError) as exc:
        svc.state(cid, request=_fake_request(peer, "198.51.100.7"))
    assert exc.value.status_code == 403

    assert [bucket for _, bucket in calls] == [
        "classroom:state", "classroom:state", "classroom:teacher", "classroom:state",
    ]
    assert calls[0][0] != calls[1][0], "students behind one network must have separate buckets"
    assert calls[0][0].startswith("participant:") and calls[1][0].startswith("participant:")
    assert p1["participant_token"] not in calls[0][0] and p2["participant_token"] not in calls[1][0]
    assert calls[2][0].startswith("teacher:") and key not in calls[2][0]
    assert calls[3][0] == "visitor:198.51.100.7"

def test_classroom_rate_limit_is_bounded(demo_env):
    payload = _payload()
    for _ in range(30):
        r = demo_env.client.post("/api/classrooms", json=payload)
        assert r.status_code == 201
    r = demo_env.client.post("/api/classrooms", json=payload)
    assert r.status_code == 429
    assert r.json()["error"]["code"] == "rate_limited"
    assert "Retry-After" in r.headers
