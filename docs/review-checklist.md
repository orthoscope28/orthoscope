# Local review checklist

Copy this checklist for each review session. Fill it in yourself after the reviewer finishes. Keep it private. Do not record the reviewer's name unless they gave explicit permission to be contacted; a response ID is enough.

- **Date:** __________
- **Reviewer audience:** student / medical educator or clinician / researcher / accessibility reviewer
- **Response ID (if sent via /feedback):** __________
- **Build reviewed:** git revision or source zip name: __________
- **Mode:** demo (synthetic only) — public URL or local URL: __________
- **Device / input:** desktop / laptop / tablet / phone · mouse+keyboard / keyboard only / touch · screen reader: yes/no
- **Browser (optional):** __________
- **Time taken:** __________

## Setup check (owner)

- [ ] The server runs with `ORTHOSCOPE_MODE=demo` (synthetic data only).
- [ ] `ORTHOSCOPE_OWNER_TOKEN` is set and kept private.
- [ ] The reviewer was shown the short privacy notice from `docs/pilot-kit.md`.
- [ ] The reviewer was told not to include patient or health information.
- [ ] Automated tests / analytics opt-out: your own browser has "Exclude my visits" switched on if you do not want your session counted.
- [ ] No real reviewer names, emails or health data are written in this checklist.

## Task check (mark what happened)

- [ ] Task was read exactly as written in `docs/pilot-kit.md`.
- [ ] Reviewer completed the task.
- [ ] Reviewer completed with help (describe help: __________).
- [ ] Reviewer could **not** complete the task (record the blocker: __________).
- [ ] Observable outcome met (see the task in `docs/pilot-kit.md`).

## Usability and clarity observations

- [ ] Where the reviewer got stuck (page, control, wording): __________
- [ ] Labels or statements the reviewer found confusing: __________
- [ ] Did the reviewer understand that the images are synthetic? yes / no / unsure — evidence: __________
- [ ] Overlay understanding (if seen): "injury location" / "model sensitivity" / "not sure" / not seen
- [ ] Anything that looked overstated or missing: __________
- [ ] One thing that worked well: __________

## Accessibility observations (for every session where relevant)

- [ ] Keyboard only: focus visible at every step.
- [ ] Keyboard only: slice / view / lesson controls operable without dragging.
- [ ] Escape closes popovers/panels and focus returns to the trigger.
- [ ] 200% zoom: no content lost or overlapped.
- [ ] Reduced motion respected: no unavoidable motion.
- [ ] Non-color cues exist for status and charts.
- [ ] Charts and anatomical schematic have text equivalents.
- [ ] Screen-reader names/announcements are clear.
- [ ] Focus lost or trapped at: __________

## Outcome

- **Outcome:** completed / completed with help / could not complete
- **Ease rating (optional, 1–5):** ____
- **Severity of top issue:** blocker / high / medium / low / none
- **Affected audience(s):** __________
- **Suggested change:** __________
- **Logged in `docs/feedback-log.md`?** yes/no — row reference: __________
- **Follow-up needed:** __________

## Privacy and deletion reminder

- [ ] The response is private to the owner and is not quoted or attributed without separate permission.
- [ ] If the reviewer asked for deletion, record the response ID and delete the row from `data/orthoscope.db` (`feedback` table) after backing up the database.
- [ ] This session is usability evidence only. It is not scientific validation, clinical validation or an endorsement.
