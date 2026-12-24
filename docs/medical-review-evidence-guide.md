# Medical review — evidence guide

Version 1.0.0 · 2026-12-24. Companion to [medical-review-packet.md](medical-review-packet.md) and the [review register](../frontend/public/review/orthoscope-review-register.csv).

**How to send it:** this guide is an owner/repository document, not a file in the public `/review/` folder. Send it to the reviewer together with the packet and register.

## Current status

No content has qualified medical review. All 85 register rows are `not_reviewed`. OrthoScope has not contacted any reviewer and has no reviewer names, credentials, signatures or endorsements. This guide explains what a real review needs and what evidence to keep.

## Who counts as a qualified reviewer

A reviewer should have real, checkable expertise for the content they review. Good choices:

- A licensed physician or radiologist with musculoskeletal imaging experience, for the X-ray, CT and MRI examples and their captions.
- A qualified anatomist or anatomy educator, for the 54 Anatomy Explorer entries.
- A radiology educator, licensed clinician or qualified imaging educator, for the 12 lessons and the training material.

A reviewer does not need to review all 85 items. Split the work by section in the register and record each reviewer's actual scope. Do not describe a reviewer as a "medical reviewer" if their qualification is in a different field.

## What counts as evidence

Keep these items together in one private folder outside this repository:

| Evidence | What it must show |
| --- | --- |
| Reviewer identity and qualification | Full name, credentials or licence, role, and how you checked the qualification (for example a licence lookup, institutional profile or public professional page). Keep contact details private. |
| Written agreement | The reviewer agreed in writing to review the listed items. A separate, explicit line records whether they allow their name to appear publicly. |
| Exact version and scope | Content version reviewed (currently `1.0.0`) and the item IDs from the register. If content changes later, the old review does not cover the new text. |
| Completed register | For each item actually reviewed: real `reviewer_name`, `reviewer_qualifications`, `review_date`; one value in the `decision` column — `approved`, `corrections_required` or `reject`; concrete fixes in `corrections`; and optional `notes`. Leave `review_status` as `not_reviewed` in the reviewer's working copy. `review_status` is only changed later from documented evidence, through the generator/update step, with a clear status definition (for example `reviewed` once corrections are closed). The original `decision` stays as the reviewer's record. |
| Reviewer statement | A dated email, letter or signed form from the reviewer stating what they reviewed, what they found, any required corrections and any conflicts of interest. |
| Resolution log | What you changed after `corrections_required`, the date, who checked the change, and whether the reviewer re-checked it. |

A review is only "complete" for an item when the evidence shows a real reviewer, their qualification, the date, the exact version and a clear outcome. A verbal comment, a self-check, an AI answer, a paid positive review without evidence or a public quote without permission does not count.

## Suggested workflow

1. Pick the reviewer and confirm their qualification privately.
2. Send the packet and register, and ask for a written agreement that also covers the exact scope and version.
3. The reviewer fills the register (name, qualifications, date, `decision`, `corrections`, optional `notes`) and returns it with a dated statement. Do not edit their entries.
4. Fix any item whose `decision` is `corrections_required` or `reject`. Record the change and ask the reviewer to re-check that item.
5. Only after this evidence exists, update the packet and register generator from the real results, including the final `review_status` definition. A developer must run the generator, update tests, rebuild the site and redeploy. Never hand-edit only the public copy.
6. Publish a reviewer's name only with the consent recorded in the evidence. Otherwise report the review status without naming them. Keep the evidence folder private and out of Git and the source ZIP.

## Labels to use

| Situation | Honest label |
| --- | --- |
| No reviewer evidence | "Not medically reviewed" or "review pending" |
| Partial review finished and documented | "Reviewed by [name/qualification] on [date] for [scope]; other items not reviewed" |
| All 85 items reviewed and documented | "Medically reviewed" with date, reviewer names (if consented) and scope |

Never use "medically reviewed", "validated", "endorsed" or a reviewer's name before the evidence exists. Never use a review of the synthetic model exercise as clinical validation, and never treat a normal-anatomy reference image review as diagnosis approval.

## Request template (not sent)

> Subject: Request for medical/anatomy review of OrthoScope 1.0.0 educational content
>
> Hello [name],
> OrthoScope is a free educational website about musculoskeletal imaging. All reference images are normal-anatomy examples from Wikimedia Commons, and the model exercise uses computer-generated synthetic knee MRI. It is not a diagnostic tool and makes no clinical claim.
> We have a review packet, an evidence guide and an 85-row register for 19 reference selections, 54 anatomy entries and 12 lessons at version 1.0.0. Would you be willing to review [scope]? The register lets you put approved, corrections required or reject in the `decision` column for each item, with notes.
> If you agree, please tell us your qualifications and whether you allow your name to be shown publicly. We will keep your contact details private.
> Packet: /review/orthoscope-medical-review-packet.md · Register: /review/orthoscope-review-register.csv
> Thank you.

Only send this from an address you own. A dedicated project email address is optional and should be separate from a private address used for reviewer correspondence.

## What OrthoScope will not do

- Invent or imply a reviewer, credential, endorsement or affiliation.
- Buy reviews, trade for positive outcomes or hide corrections.
- Put reviewer contact details, identity documents or private correspondence into the public build.
- Mark items reviewed without dated, attributable evidence.

See [release-1.0-owner-checklist.md](release-1.0-owner-checklist.md) for the owner-only task list.
