# OrthoScope 1.0.0 — owner-only checklist

These items need the owner. None was done automatically in this release. No deployment, purchase, external account, legal agreement or outside contact was made.

## Release and deployment

- [ ] Read [release-1.0-report.md](release-1.0-report.md) and [release-1.0-before-after.md](release-1.0-before-after.md).
- [ ] Approve publication of release 1.0.0 (build `43222fd5824d`, 250 files, 11,726,338 bytes) to `https://orthoscope-education-y65uyy.freebuff.site`. The live site currently still serves `8b86287d5f97`.
- [ ] Confirm that the public `/review/` medical-review packet and register may be shared publicly (85 rows, all `not_reviewed`, no reviewer data).
- [ ] Save a complete rollback copy of the live build `8b86287d5f97`, including `/education-data/assets/` (no complete copy is kept in the repository; the 22:18 backup archive has HTML, JS and reference assets but not the generated education-data payload). Then deploy preview first, then production, using [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md).
- [ ] Run the post-deploy checks and verify `version.json` shows the new build ID and `/admin/`, `/atlas/`, `/api/`, `/docs/` return 404.

## Public analytics and feedback (optional, blocked on hosting)

- [ ] Decide whether to keep the static edition tracking-free (default, current build) or enable public collection.
- [ ] **Option A:** host the full app (FastAPI + Next.js) with HTTPS, persistent volume, `ORTHOSCOPE_MODE=demo`, a long random `ORTHOSCOPE_OWNER_TOKEN`, `ORTHOSCOPE_DB_PATH`, `SITE_URL` and optional retention/rate-limit variables. Open `/admin` and turn on **Exclude my visits**.
- [ ] **Option B:** host the API and full frontend elsewhere; set `ORTHOSCOPE_CORS_ORIGINS=https://orthoscope-education-y65uyy.freebuff.site`; rebuild the static site with `NEXT_PUBLIC_ANALYTICS_ENDPOINT` and `NEXT_PUBLIC_FEEDBACK_ENDPOINT`; set Worker `ANALYTICS_ORIGIN` in the Sites environment; republish and verify a page view returns 202 in the collector.
- [ ] Set `NEXT_PUBLIC_CONTACT_EMAIL` at build time only if the owner wants the feedback page to show a real contact address. Leave it unset while no address is approved.
- [ ] Check local privacy/legal requirements (for example GDPR/ePrivacy or school policy) with a qualified adviser before enabling collection or outreach.

## Medical and scientific review

- [ ] Send [medical-review-packet.md](medical-review-packet.md) (or the public `/review/` copy) and [orthoscope-review-register.csv](../frontend/public/review/orthoscope-review-register.csv) to a qualified reviewer.
- [ ] Record reviewer name, qualifications, date and outcome only with the reviewer’s consent and only for content actually reviewed. Update `review_status` from `not_reviewed` only after real review.
- [ ] Ask the reviewer to check the 19 reference selections (captions, view labels, structure mappings, caveats), 54 anatomy entries and 12 lessons.
- [ ] Do not present any content as medically reviewed, validated or endorsed until that review is complete and documented. Do not invent reviewers or quotes.

## Accessibility and human pilot

- [ ] Arrange a human accessibility review: keyboard-only, screen reader (NVDA/VoiceOver/TalkBack), 200% browser zoom and high-contrast display.
- [ ] Test on at least one real iOS and one real Android touch device; automated mobile emulation is not a substitute.
- [ ] Check Chromium-only results against Firefox and Safari/WebKit on real machines (the cloud host lacks the libraries to launch them).
- [ ] Recruit real pilot participants using [pilot-kit.md](pilot-kit.md). Record only genuine sessions; the repository currently has zero participants, ratings or quotes. Keep pilot feedback separate from clinical validation.
- [ ] Store any human-subject notes or consent records privately; do not commit them.

## Data, rights and future expansion

- [ ] Sign any dataset agreements directly with data owners if future work needs restricted data (MRNet, MURA, FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX, TotalSegmentator). None is included now.
- [ ] Keep the private atlas packs and bone models private until rights clearance and qualified-reader review are complete.
- [ ] If any image, caption or licence changes, update `frontend/lib/referenceImagesData.json` via `scripts/build_reference_images.py`, regenerate the review packet and inventories, rebuild and rerun checks.
- [ ] Rebuild the source ZIP and backup after any accepted change; see [release-1.0-backup-verification.md](release-1.0-backup-verification.md).

## Known limitations to keep visible

- Public reference images are normal-anatomy examples from Wikimedia Commons, not DICOM, not diagnostic cases, not measured, with no model output and not medically reviewed.
- The workspace shows only 3 synthetic knee MRI exams; it is not a clinical tool.
- The static CSP allows `'unsafe-inline'` scripts and styles because Next.js static export needs them.
- The live site is still build `8b86287d5f97` until the owner deploys.
