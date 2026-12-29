# OrthoScope Classroom (optional educator layer)

OrthoScope Classroom is an optional feature under **Educators** (`/educators` → **Optional · OrthoScope Classroom**). It does not replace the URL-only assignment builder, the classroom presenter, the worksheet export or the teaching collections. It does not appear in primary navigation, the homepage or the static education build.

The classroom route exists only in the full app (`/classroom`). The static education build (`scripts/build_static_education.py`) does not export `/classroom` and hides the Educators launch card.

**Live:** OrthoScope Classroom is available on the production full app at https://orthoscope-web.onrender.com/classroom since 2026-12-29 (runtime commit `e558bd6`).

## What teachers can do

- Create a classroom with a title and a six-digit join code (`100000`–`999999`, unique).
- Assign existing content without duplicating it:
  - one knowledge-check question from each of the 24 lessons in `LESSON_CATALOG`;
  - one identification question for every draft structure on the 13 annotated images in `ANNOTATED_IMAGES` (114 questions; identification uses the existing `AnnotatedXray` quiz view);
  - one question from each of the 19 documented cases in `CASES`.
  - Up to 20 activities and 60 questions per classroom.
- Share the six-digit code, a join link (`/classroom?join=CODE`) or an on-page QR code.
- Start and end one live competition round per classroom, lock class answers when the live round ends, and choose whether students see the anonymous leaderboard. The leaderboard ranks class answers by correct answers first, then total time.
- Watch participation, completion and accuracy update while the page is open (polled every 3.5 seconds).
- See participants, completion rate, average completion, class accuracy, practice/adaptive counts, per-activity and per-question accuracy, and commonly misunderstood concepts (class accuracy below 70%, at most 8 concepts).
- Download the current report as CSV or Markdown.
- Close the classroom to stop new joins and answers. Reports remain available.
- Delete a classroom and all of its anonymous participant seats, answers and report data at any time (two-step confirmation). Closed classrooms are also purged automatically after 30 days by default.
- Reopen a classroom from this browser's saved list, or with its classroom ID and teacher key on another device.

## What students can do

- Join with a six-digit code. No account, real name, email address, phone number or other personal field is requested.
- Receive an auto-generated anonymous handle such as “Calm Otter 42”.
- Use three modes:
  - **Class & live** — one answer per question; counts for class completion, accuracy, question statistics and the live leaderboard. A live round is optional. When the live round ends, class answers lock so final standings stay final; individual practice and adaptive review stay open.
  - **Individual practice** — unlimited attempts over all assigned questions; excluded from class stats and the leaderboard.
  - **Adaptive review** — questions whose latest attempt (in any mode) was incorrect. A later correct answer in any mode removes the question from the list. Adaptive attempts are excluded from class stats and the leaderboard.
- See live status and, when the teacher enables it, the anonymous leaderboard (top 12 handles, correct answers, time, and their own rank). The leaderboard is hidden before the live round starts and when the teacher turns it off. It ranks by class answers correct first, then total time, then questions answered.
- Use **Switch student** on a shared device to clear the saved seat so the next student gets a new anonymous handle. **Leave classroom** keeps the seat for the same student when they return on that device.

## Privacy model

- No student accounts, names, email addresses, phone numbers, free-text answers or IP addresses are stored.
- Student tokens and teacher keys are random values returned once. The server stores only their SHA-256 hashes (`classrooms.host_key_hash`, `classroom_participants.token_hash`).
- The raw teacher key and student token live only in the browser's `localStorage` (`orthoscope-classroom-teachers-v1` and `orthoscope-classroom-student-v1:<join code>`). The raw values are sent only in the `X-Classroom-Key` and `X-Participant-Token` headers.
- Teacher titles and assignment labels are teacher-supplied; the UI tells teachers not to enter student names or personal information.
- Rate limiting uses the existing in-memory salted hash limiter; the client address and hash are never stored or logged. Create and join are limited by visitor address (first `X-Forwarded-For` hop when present, else the socket peer). State and answer calls are limited per participant-token hash; teacher, live and settings calls per teacher-key hash. This keeps students behind one school NAT or one web proxy in separate buckets. A direct caller can spoof the unauthenticated create/join header; treat those limits as abuse friction, not identity.
- Classroom tables are created beside the existing tables without changing the main database schema version (stays 4).
- Teacher deletion removes the classroom, participant seats and attempts immediately. Closing records `closed_at`; closed classrooms older than `ORTHOSCOPE_CLASSROOM_CLOSED_RETENTION_DAYS` (default 30, minimum 1) are purged when the service starts and at the start of every classroom route (create, join, state, answer, teacher report, live, settings and delete). An expired classroom therefore returns `404` on any route and its rows are removed.
- Scoring is low-stakes and computed in the browser; the server stores the reported correctness needed for class statistics. The UI labels class answers as browser-scored and not proctored; the feature is not an exam proctor.

## API summary

All routes live under `/api/classrooms`. Errors use the standard structured error shape. Request bodies and responses use JSON.

| Method and path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/classrooms` | none (rate-limited) | Create a classroom; returns six-digit code, one-time teacher key and the initial report |
| `POST /api/classrooms/join` | none (rate-limited) | Join with `{join_code}`; returns a participant token, anonymous handle and student state |
| `GET /api/classrooms/{id}/state` | `X-Participant-Token` | Student state, progress, missed questions, live state and optional leaderboard |
| `POST /api/classrooms/{id}/answers` | `X-Participant-Token` | Record a class, practice or adaptive answer (`question_id`, `correct`, `elapsed_ms`, `mode`) |
| `GET /api/classrooms/{id}/teacher` | `X-Classroom-Key` | Full teacher report |
| `POST /api/classrooms/{id}/live` | `X-Classroom-Key` | `{action: "start" | "end" | "close"}` |
| `POST /api/classrooms/{id}/settings` | `X-Classroom-Key` | `{leaderboard_enabled: boolean}` |
| `DELETE /api/classrooms/{id}` | `X-Classroom-Key` | Permanently delete the classroom, participant seats and attempts; returns `{"deleted": true, "classroom_id": id}` |

The Next.js API proxy forwards `X-Classroom-Key` and `X-Participant-Token` to the backend, and backend CORS allows both headers and the `DELETE` method.

## Limits and validation

- Title: 2–80 characters, no control characters.
- 1–20 activities, 1–60 questions; unique IDs; each question must belong to a listed activity of the same kind; each activity's `question_count` must match its questions.
- Join codes must be exactly six digits (`100000`–`999999`); letters, spaces and shorter or longer codes are rejected.
- Join codes are unique across all classrooms, including closed ones.
- One class-mode answer per participant and question is enforced by a partial unique SQLite index; practice and adaptive answers may repeat.
- Any answer to a question outside the classroom assignment is rejected.
- One live round lifecycle per classroom: idle → live → ended (or closed). Starting after ending returns `409 live_ended`. After the live round ends, class-mode answers return `409 live_ended`; practice and adaptive answers stay open and do not change class stats or the final leaderboard.
- Rate limits (in memory): create 30/min and join 120/min per visitor address; state 6000/min and answers 12000/min per participant-token hash; teacher report 3000/min, live 600/min, settings 1200/min and delete 120/min per teacher-key hash. Headroom is generous because a whole class can share one school network address; lesson start-up and practice bursts still work behind a single NAT.
- Deleting a classroom removes its classroom row, participant rows and attempt rows in one transaction under the service lock. Unknown or already-deleted classrooms return `404`; wrong or missing teacher keys return `403`. Because join codes are unique among live classrooms, a deleted code is no longer valid.

## Tests

- `tests/test_classroom.py` (32 tests, including 6 parameterized expiry-route cases): API tests for creation, validation, limits, joins, anonymous identity, credential hashing, closed classrooms, class/practice/adaptive behavior, live rounds and the post-live class lock, leaderboard ordering (correct, time, then answered), settings, report statistics, misconceptions, teacher deletion, retention expiry on every classroom route, per-credential and proxy-aware rate limiting, and CORS headers/methods.
- `frontend/lib/classroom.test.ts` (10 tests): question-bank reuse and counts, option validity including same-image decoys, deterministic ordering, assignment builder limits, report CSV/Markdown helpers including closed timestamps, escaping and formula-injection guards.
- Browser QA covers teacher creation, live round, student join and answering, adaptive and practice modes, leaderboard visibility, classroom close and delete, switch student, live-lock after the live round, reports, QR display and 390 px mobile layout.
- Production check (2026-12-29): `/classroom` returns 200 on https://orthoscope-web.onrender.com and `/educators` shows the classroom card. Creation, join, state, class answer, teacher report, live start/end, practice after live end and deletion passed through the public web origin; a public-browser run passed create, live round, join, answer, lock and delete. The test classroom was deleted.

## Limitations

- Live state is updated by polling, not WebSockets.
- Scoring trusts the browser's correctness flag; this is a low-stakes teaching tool, not a secure exam system.
- The teacher key is bearer access: anyone with it can view reports and control the live round. There is no teacher account recovery.
- Identification questions reuse draft, unreviewed annotations; clinical cases are documented examples, not medically reviewed.
- Automatic retention covers closed classrooms only (`closed_at` older than the configured window, default 30 days); open classrooms remain until the teacher closes or deletes them.
- The unauthenticated create/join rate limit trusts `X-Forwarded-For` for the visitor address. Behind the documented proxy this is the real visitor; a direct public caller can forge the header to rotate buckets. Authenticated routes have a separate bucket per credential hash, so rotating invalid tokens or keys also rotates their bucket; valid credentials remain individually bounded.
- Assignment metadata comes from the teacher browser's existing question catalog. The API validates the structure, limits, kinds and activity consistency, but not that every ID exists in the frontend catalog; normal UI use is unaffected.
