# Anonymous review form

This is the copy and field guide for the review form. The live form is at `/feedback` and posts to `POST /api/feedback`. It matches the API schema exactly: no extra fields are promised or collected. Use this text for a paper copy or a local form.

## Privacy notice (show before the form)

> Comments are stored privately on this server and read only by the platform owner. No account is needed. Do not include patient information, medical records, images of patients or confidential research data. Contact details are optional and stored only if you choose to provide them; they are never shown publicly. Comments help improve the site. They are not clinical validation, scientific peer review or an endorsement. You can ask the owner to delete your comment at any time.

## Fields

| Field | Required | Limits | Notes |
| --- | --- | --- | --- |
| **Category** | yes | one of: `usability`, `scientific`, `evaluation`, `feature`, `application`, `other` | Labels on the page: Usability; Scientific or technical concern; Research or educational use; Feature request or missing function; Application or collaboration; Other |
| **Comment** | yes | 10–4,000 characters | Describe what you tried, what you expected and what happened |
| **Your background** | no | one of: prefer not to say, student, medical student, researcher or academic, clinician or physician, educator, other | Used only to group comments |
| **Field, specialty or level** | no | up to 120 characters | For example: biomedical engineering undergraduate |
| **Contact** | no | up to 120 characters | Only if you agree to be contacted about this comment; stored privately |

No name, email address, patient information, health information, age, sex, ethnicity or other demographics are requested. Role and background stay optional so anonymous review is possible.

## Copy for the form

**Title:** Feedback
**Subtitle:** OrthoScope Research improves through feedback from students, researchers, educators and clinicians. Tell us what is unclear, wrong or missing. Anonymous responses are welcome.

**Warning shown above the fields:** Do not include patient information, medical records, images of patients or confidential research data. This form is for comments about the platform only. Feedback is not clinical validation and is not a medical endorsement.

**Comment hint:** 10–4,000 characters. Describe what you tried, what you expected and what happened.

**Button:** Send feedback
**Safeguard note:** No account is needed. Please do not include patient data.

### Optional review task lines (paste into the comment if you used the pilot kit)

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

The API stores these as part of the single free-text comment. The owner sorts them out during triage. Do not include names or patient data.

## What happens after sending

- The server replies with a reference number (for example `#12`) and stores the comment with status `received`.
- A successful submission is counted as one anonymous analytics event (category only, no comment text).
- Only the owner sees individual responses (owner console `/admin`, protected by `ORTHOSCOPE_OWNER_TOKEN`).
- The owner tracks each item as `received`, `under_review`, `implemented` or `declined`.
- Deleting a response: ask the owner (see `docs/owner-guide.md` for the deletion procedure).
- Never include patient data. Such submissions are removed.

## Alternatives (no online form)

- **Owner review locally:** read responses in `/admin` or export them as CSV/JSON from the owner console.
- **Paper/offline:** use the fields above, then the owner transcribes the comment into `/admin` only if the reviewer agrees. Keep paper copies locked and delete them after transcription.
- **Accessibility:** if the online form is hard to use with a screen reader or keyboard, the reviewer can send the same fields by whatever channel the owner arranged, or give verbal comments that the owner records without attribution.

## What the form is not

- It is not a channel for medical records, patient images or clinical questions.
- It is not scientific peer review, clinical validation or an endorsement.
- It does not collect contact details unless the reviewer chooses to add them.
