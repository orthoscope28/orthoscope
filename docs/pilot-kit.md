# Pilot review kit (anonymous, local)

This kit prepares independent usability review of the OrthoScope Research synthetic educational beta. It is for **usability and clarity** review only. It is **not** scientific validation, clinical evaluation, peer review or an endorsement. Do not contact people, quote comments or imply endorsement without the owner's permission.

Everything here runs locally. No outside service receives responses. No health information, patient details, contact details or unnecessary demographics are requested.

## Ground rules for the owner

- Ask people only after you decide outreach is appropriate. This kit does not authorize contact.
- Do not ask for medical records, images of patients or confidential research data.
- Keep responses private (they are stored in the owner-only feedback panel/console).
- Do not attribute a comment to a reviewer without separate permission.
- Delete a response on request (see "Deletion" below).
- Record real reviewer evidence only after a real person takes part. Leave the human-evidence columns in `docs/feedback-log.md` empty until then. Never invent reviews.
- Automated checks (test scripts, Playwright runs) are labeled as tests and are excluded from visitor analytics. They are not reviewer evidence.

## Short privacy notice (show or read to a reviewer)

> You are reviewing a research and education website. Your comments are stored privately on this server for the owner. Do not include patient information, health information or confidential data. Do not write your name or email unless you choose to and agree to be contacted. You can ask the owner to delete your comment at any time. Comments are used to improve the site and are not published with your name.

## Where responses go

- **Preferred:** the anonymous form at `/feedback` (see `docs/feedback-form.md`). Category suggestions: "Usability" for the tasks below, or "Scientific or technical concern" for a wrong statement or confusing label.
- **Owner-only review:** `/admin` with `ORTHOSCOPE_OWNER_TOKEN` (Feedback tab, CSV/JSON export).
- No account is needed. Contact information is optional and never required.

## Common questions for every audience

Ask these neutral questions after the task:

1. Where did you get stuck?
2. What did you think the overlay was showing? (when an overlay was seen)
3. What would you use this for again?
4. Ease rating (optional): 1 = very hard … 5 = very easy, plus **Could not complete**.
5. Anything that looked wrong, overstated or missing?

Do not ask "Did you like it?" or "Would you recommend it to patients?".

## Audience tasks

Each task has an observable outcome the reviewer can report, plus a suggested feedback category. Times are approximate.

### 1. Student (medical, bioengineering or computing) — 5–8 minutes

**Task:** Open the Imaging Workspace (`/workspace`). Look at one synthetic knee examination. Change the view (plane) or move through slices. Then answer: is this image a real patient scan or computer-generated? Explain how you can tell from the page.

- **Observable outcome:** the reviewer opens a series, changes the view or slice, and states correctly that the images are synthetic (for example from the visible "Synthetic" label or the simulated-knee wording).
- **Suggested category:** Usability.
- **If it is unclear:** note the exact page and wording.

### 2. Medical educator or clinician — 8–12 minutes

**Task:** Open one synthetic example in `/workspace` (with an explanation overlay if available), and inspect the Dataset Library (`/datasets`). Find the source and annotation status of the data you are looking at. Then flag **one** confusing label or inaccurate-sounding statement, and say whether this could support teaching and under what limits.

- **Observable outcome:** the reviewer finds the dataset source and status, flags one label or statement (or confirms none found), and gives a teaching-use judgement with a limit.
- **Suggested category:** Scientific or technical concern, or Usability.
- **Reminder:** do not ask for or accept patient data or clinical advice.

### 3. Researcher — 10–15 minutes

**Task:** On the Model Comparison page (`/compare`), reconstruct the matched comparison between mean pooling and gated attention (same residual encoder, seed 42). Identify which evaluation split is reported, retrieve the resolved configuration or model card for one run, and name **one** reason the result might not generalize.

- **Observable outcome:** the reviewer identifies the two matched runs, the evaluation split, where the config/model card is, and names at least one valid generalization limit (for example synthetic fixture, small evaluation set, single seed, single site, no external validation).
- **Suggested category:** Scientific or technical concern / Research or educational use.
- **Reminder:** if the page gives a different answer than the reviewer expects, record it as an issue; do not coach.

### 4. Accessibility reviewer — 10–15 minutes

**Task:** Complete one lesson or the workspace slice change using **only the keyboard** (no mouse, no trackpad). Check visible focus, slider or button operation, and Escape/focus return where panels open. Identify where focus is lost or where an action is impossible without dragging.

- **Observable outcome:** the reviewer reaches the image, changes slice/view by keyboard (or documents the blocker), and lists focus/keyboard issues.
- **Suggested category:** Usability, with "(keyboard)" in the text.
- **Also useful:** 200% zoom, reduced-motion setting, and a screen-reader pass over the lesson or workspace controls.

## Optional structured record (keep privately)

Reviewers may include these lines in their feedback message if they wish:

```
Audience: student | educator/clinician | researcher | accessibility
Task: workspace-view | source-status | reproduce-comparison | keyboard
Outcome: completed | completed-with-help | could-not-complete
Ease (1-5, optional):
Where I got stuck:
What I thought the overlay was showing:
One thing that looked wrong or missing:
What I would use this for again:
```

No names, email addresses, patient information or demographic details are required. If a reviewer wants a reply, they can optionally use the contact field on `/feedback` and say so.

## Local owner checklist

Use `docs/review-checklist.md` during or right after each session. Keep the completed checklist and the reviewer's response ID (not their name) in your private records.

## Turning responses into changes

Record each issue in `docs/feedback-log.md` with the evidence (response ID or test name), affected audience, severity, proposed change, before/after measure, retest result and remaining concern. Automated test findings go in the same log but are labeled "automated test", not "reviewer". Group new owner feedback without external tools:

```bash
# Owner-only: list feedback by status and category for your own triage (no data leaves the machine)
python - <<'PY'
import json, urllib.request, os
base = "http://127.0.0.1:8000"
token = os.environ["ORTHOSCOPE_OWNER_TOKEN"]
for status in ("received", "under_review", "implemented", "declined"):
    req = urllib.request.Request(f"{base}/api/owner/feedback?status={status}&limit=500", headers={"X-Owner-Token": token})
    data = json.load(urllib.request.urlopen(req))
    print(f"== {status}: {data.get('total', len(data.get('items', [])))} ==")
    for item in data.get("items", []):
        print(f"  #{item['id']} [{item.get('category')}] {item.get('role') or 'anonymous'}: {item['message'][:120].replace(chr(10), ' ')}")
PY
```

This command reads the local API only. It sends nothing to an external service.

## Deletion and retention

- A reviewer can ask the owner to delete their response at any time. Delete it from `data/orthoscope.db` (table `feedback`) or overwrite/remove the row with the owner's own SQLite tooling, then note the deletion date in private records.
- Do not keep reviewer names or contact details longer than needed to reply.
- Back up `data/orthoscope.db` before deleting anything (see `docs/owner-guide.md`).

## What this kit does not do

- It does not establish clinical validity, diagnostic accuracy or educational effectiveness.
- It does not replace research ethics review, dataset agreements or independent scientific peer review.
- It does not authorize contacting reviewers, publishing their comments or claiming endorsement.
