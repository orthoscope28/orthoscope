# Pilot testing kit — students and educators

Prepared 2026-12-23 for the OrthoScope public educational edition.

**Purpose:** usability and learning-clarity review by real students, educators and other visitors. This is **not** clinical validation, scientific peer review, medical-content review or an endorsement. Keep usability findings separate from clinical validation. No pilot has been run yet; no participants, feedback, outcomes or quotes exist in this repository. Do not invent them or contact anyone without the owner's approval.

**Materials needed:** one computer or tablet per participant, a modern browser, the reviewed site URL, a timer, a copy of this kit, and a private place to store notes. No account or participant email is required.

## 1. Five-minute introduction (read aloud or adapt)

> Thank you for helping test OrthoScope. It is an independent educational website by Cole Kim that shows musculoskeletal imaging, anatomy and how medical imaging models work. The model exercise uses computer-generated knee MRI phantoms. A separate Reference images page shows public normal-anatomy X-ray, CT and MRI examples from Wikimedia Commons. It is not a diagnostic tool and gives no medical advice.
>
> Today I will ask you to try five short tasks and think aloud. There are no wrong answers about you. I am testing the website, not you. Please do not enter patient information, medical records or personal health details anywhere. The feedback form is anonymous unless you choose to add a contact.
>
> The session takes about 15–20 minutes. You can stop at any time. Please ask questions only after a task ends, so I can see what the site explains on its own. Do not look at the code, documentation or test files during tasks.
>
> First, open the site and tell me in your own words what you think it is for and who it is for. Then I will give you the first task. Explore mode is the default; Research mode adds technical detail.

Say this only if the owner has approved recording or notes; otherwise take handwritten notes with no names. Do not record audio or video without separate consent.

## 2. Five realistic user tasks

Give one task at a time. Record the time, whether it was completed without help, what the participant said and any visible confusion. Stop a task after 5 minutes and note it as not completed.

| # | Task | Success looks like | Watch for |
| --- | --- | --- | --- |
| 1 | **Find anatomy with viewable imaging.** Open the Anatomy Explorer, turn on the available-imaging filter, choose a structure with an example (for example the wrist), and open its image or model case. | Uses the body map, search or **Available imaging (38)** filter, reads that 38 of 54 structures have a viewable example (14 of 15 regions), and opens a reference image or a simulated knee case in the workspace. | Confusing the schematic body map with imaging; assuming public reference images are diagnostic scans or medically reviewed; expecting every bone to have an image. |
| 2 | **Explore a scan slice by slice.** In the workspace, switch to a different plane, move through slices, and turn on the verified heatmap. Explain what the heatmap shows and does not show. | Changes plane, moves the slice slider or arrow keys, turns on **Show heatmap** when available, and says it reflects model influence, not a diagnosis. | Looking for a diagnosis or injury marker; not finding the plane tabs or slice controls. |
| 3 | **Start learning about planes and slices.** Open Learn and complete one knowledge check from the first three lessons. Then name one thing learned. | Opens a lesson, uses the hands-on activity, answers a knowledge check, reads the feedback and can explain one idea. | Thinking progress is saved to an account; missing the lesson list on a small screen; too much text. |
| 4 | **Understand the model comparison responsibly.** Open Model Comparison and explain in plain words what is being compared and what the result does not prove. | Reads the Explore summary or switches to Research, identifies mean pooling versus attention over the same slices, and says this is a synthetic teaching fixture, not clinical evidence. | Reading AUROC as diagnosis accuracy; not finding the mode switch. |
| 5 | **Give feedback about a problem or idea.** Open the Feedback page and describe one confusing part. Check whether the form says how the response is sent and what not to include. | Finds Feedback, sees the privacy/no-medical-data notice, and understands whether the response is stored, emailed or copied on this edition. | Trying to include personal or medical data; thinking a static edition has a server inbox when it does not. |

Optional sixth task for educators: find a printable worksheet or lesson link in Learn and say how you would use it in a class.

## 3. Short usability questionnaire

After the tasks, ask each question aloud and tick or write the answer. Five-point scales are optional; the free comment matters more.

1. In one sentence, what is OrthoScope for?
2. Who do you think it is for? (student / educator / researcher / other)
3. How easy was it to navigate? (1 = very hard … 5 = very easy)
4. Which feature was most helpful? (anatomy explorer / workspace / lessons / model comparison / other)
5. What was confusing or slow? (record exact words)
6. What would you like added or changed?
7. Would you use it again? (yes / maybe / no) Why?
8. Did anything look or sound like medical advice or a diagnosis? If yes, where?
9. Did the site make it clear that the model exercise uses simulated knee MRI, that public reference images are normal-anatomy examples not medically reviewed by OrthoScope, that 38 of 54 structures have a viewable example, and that it is not a medical device?
10. Any other comments?

## 4. Optional knowledge assessment (before and after)

Use only if the owner or educator wants a light learning check. It is not a validated test and must not be reported as an educational outcome without a proper study.

Ask the participant to write one or two sentences before starting and again after the tasks:

1. What does an MRI scanner measure to form an image?
2. What is the difference between an axial, sagittal and coronal plane?
3. What does a model heatmap show, and what does it not prove?
4. Why can a low AUROC comparison on a synthetic fixture not prove clinical performance?

Short reference answers (for the facilitator, not to read before the tasks):

1. Radio signals from hydrogen nuclei after a magnetic field and radiofrequency pulses (not X-ray absorption or sound echoes).
2. Axial = horizontal cross-section; sagittal = side view dividing left/right; coronal = front view dividing front/back.
3. Which image regions most influenced a model's score for one label; it does not locate a tear, prove a diagnosis or predict a radiologist's report.
4. The data are computer-generated and small; it tests the software and teaching, not clinical performance on real patients.

Record only anonymous before/after text and whether the participant is a student or educator. Do not record names, schools, ages or health information.

## 5. Feedback recording template

Copy one row per participant into a private local or owner-only document. Use codes P01, P02, … and keep the key (if any) separate and private.

| Field | Entry |
| --- | --- |
| Participant code / date / edition build_id | P__ / YYYY-MM-DD / build_id from `/version.json` |
| Role group (student / educator / researcher / other / prefer not to say) | |
| Audience band (high school / undergraduate / graduate / educator / other) | |
| Mode used (Explore / Research / both) | |
| Device (laptop / desktop / tablet / phone) and browser | |
| Task 1–5: completed (yes / no / partial), time, help needed (yes / no) | |
| Most positive comment (exact words, optional) | |
| Main confusion or friction (exact words, no identifying details) | |
| Medical-advice or accuracy concern? (yes / no, detail) | |
| Ease rating (1–5) | |
| Would use again (yes / maybe / no) | |
| Wanted features | |
| Optional before/after knowledge answers | |
| Technical issue ids (link to issue log) | |
| Permission to quote anonymously? (yes / no / not asked) | |
| Follow-up needed? | |

Do not publish or quote a participant's words without explicit permission. Never invent a participant, quote, rating or outcome.

## 6. Technical issue log template

Record issues separately from opinions. Use the same participant code.

| Issue id | Date | Build_id | Page / URL | Device + browser + viewport | What the participant did (steps) | Expected | Actual | Screenshot or console note (no personal data) | Severity (blocker / major / minor / cosmetic) | Affects navigation, imaging, lessons, feedback or analytics? | Status (open / fixed / verified / won't fix) | Fix commit / note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T01 | | | | | | | | | | | | |

Severity guide: **blocker** = task impossible; **major** = task completed only with help or wrong information shown; **minor** = task done with extra effort; **cosmetic** = visual only. Never include patient data, tokens, email addresses or passwords in the log. For a broken image or load error, note the page path, what you saw and whether reload helped. Do not open browser developer tools if it would reveal secrets; otherwise copy only the error family or status code.

## 7. Summary report template

Complete after every pilot session and after the whole pilot round. Keep real numbers only.

```markdown
# OrthoScope pilot summary — <date>

- Build tested: <build_id from /version.json>; edition: public static / full app
- Facilitator:
- Number of participants: <n> (students: <n>, educators: <n>, other: <n>)
- Recruitment note: how invited, no personal details
- Consent/recording note:
- Scope: usability and clarity only; not clinical validation and not a learning-outcome study

## Task completion

| Task | Completed without help | Completed with help | Not completed | Median time | Main friction |
| --- | --- | --- | --- | --- | --- |
| 1. Find viewable anatomy | | | | | |
| 2. Explore slices + heatmap | | | | | |
| 3. Complete a lesson check | | | | | |
| 4. Explain model comparison | | | | | |
| 5. Give feedback | | | | | |

## Ratings

- Ease of navigation (mean of valid 1–5 answers, n=): 
- Would use again: yes <n>, maybe <n>, no <n>
- Most helpful feature counts:

## What worked (with evidence)

## Top problems (ranked, each with participant codes and issue ids)

1.

## Medical-advice / accuracy concerns raised

## Technical issues

- Blockers: <n>; major: <n>; minor: <n>; fixed and verified: <n>; open: <n>

## Optional knowledge check (anonymous, not a validated outcome)

- Participants who answered before/after: <n>
- Plain description of changes (no causal claims):

## Changes made because of this round

| Change | Issue ids | Build after fix | Verified by |
| --- | --- | --- | --- |

## What remains / needs expert review

- Medical or anatomical content review: not done / requested
- Accessibility human review: not done / requested
- Unresolved limitations:

## Honest limits

- Small convenience sample, <date>, one edition; findings do not generalize.
- No clinical validation, no patient data, no diagnostic claim.
- Do not publish quotes without permission.
```

## 8. Version history of the pilot materials

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-22 | First pilot kit for the synthetic educational beta. |
| 2.0 | 2026-12-23 | Reworked for the public educational edition: 12 lessons, Explore/Research modes, Anatomy Explorer with availability filter, public About and Feedback pages, five tasks, structured feedback fields, knowledge-check section, issue log and summary template. No pilot participants yet. |
| 2.1 | 2026-12-23 | Added the public Reference images page (13 X-rays, 2 knee MRI slices, 2 CT stacks) and reference links in Anatomy Explorer; 36 of 54 structures and 13 of 15 regions now have viewable examples. Updated task 1, question 9 and the introduction. No pilot participants yet. |
| 3.0 | 2026-12-23 | Release 1.0.0: added 2 public-domain cervical spine X-rays, so 38 of 54 structures and 14 of 15 regions have viewable examples; only Skull and jaw is reference-only. Added focused home page, `/search/`, `/educators/` and an improved mobile reference viewer. Task 1, question 9 and counts updated. No pilot participants yet. |

## 9. Process for recording improvements

1. After each session, enter anonymous notes in the feedback recording template and technical issues in the issue log within 24 hours. Delete accidental personal or medical data immediately.
2. Group findings by theme (navigation, imaging controls, lessons, wording, accessibility, technical). Mark how many participants hit each theme and the worst severity.
3. Pick fixes by impact on learning and task completion, not by visual polish alone. Record each accepted fix in the "Changes made" table with its issue ids and new build id.
4. For every fix, rerun the relevant automated checks (`bun run typecheck`, `bun test`, `pytest`, static build, `scripts/check_links.py`, `scripts/uptime_check.py`, and the browser suite), then verify the specific task with at least one new participant if possible.
5. Keep an append-only change log in `CHANGELOG.md` and update `docs/pilot-writeup.md` only with real, dated evidence. Leave human-evidence fields empty until a real person takes part.
6. Medical, anatomical or clinical accuracy comments go to a separate list for qualified review. Do not change medical claims based on a single comment; do not present the platform as medically verified.
7. At the end of the pilot round, write the summary report, state the limits, and decide with the owner whether a second round is warranted. Archive raw anonymous notes privately; keep nothing in the public repository.
