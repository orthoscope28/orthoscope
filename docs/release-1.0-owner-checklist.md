# OrthoScope 1.0.0 — owner-only checklist

Release 1.0.0 was deployed on 2026-12-24 after the owner gave approval. This list separates what is now done from what still needs the owner. No purchase, external account, legal agreement or outside contact was made.

## Release and deployment — done

- [ ] Read [release-1.0-report.md](release-1.0-report.md), [release-1.0-before-after.md](release-1.0-before-after.md) and the new [medical-review-evidence-guide.md](medical-review-evidence-guide.md) when convenient (reference reading; not a blocker).
- [x] Approve publication of release 1.0.0 (build `43222fd5824d`, 250 files, 11,726,338 bytes) to `https://orthoscope-education-y65uyy.freebuff.site`. Approval was given in the conversation on 2026-12-24.
- [x] Confirm that the public `/review/` medical-review packet and register may be shared publicly (85 rows, all `not_reviewed`, no reviewer data). Both files are live under `/review/`.
- [x] Save a complete rollback copy of the old live build `8b86287d5f97`, including `/education-data/assets/`. Copy: `backups/rollback-8b86287d5f97.tar.gz` (7,713,381 bytes, SHA-256 `95367303443a0342b06726568ff0d86a106e97fbcc1e43922ac8c2c08d6cbb19`), verified locally on all 8 routes.
- [x] Deploy preview first, then production, using [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md). Preview went live 2026-12-24T00:46:15Z and production 2026-12-24T00:47:21Z.
- [x] Run the post-deploy checks: `version.json` shows `43222fd5824d`; `uptime_check.py` PASS 16/16; `check_links.py --base-url` PASS (25 URLs); `/search/`, `/educators/` and both `/review/` files return 200; `/admin/`, `/atlas/`, `/api/` and `/docs/` return 404; headers are correct. See [release-1.0-test-results.md](release-1.0-test-results.md).

Keep the rollback archive until the next release is stable. Do not commit it or upload it to the site.

## Public analytics and feedback (optional, still open)

The 1.0.0 site is tracking-free: no visitor counts and no stored feedback inbox. If you want those, choose one route.

- [ ] **Option A — host the full app (easiest for one site with a database).** Run the FastAPI app and full Next.js frontend on a host that gives HTTPS, a persistent disk for SQLite and environment variables. Set `ORTHOSCOPE_MODE=demo`, a long random `ORTHOSCOPE_OWNER_TOKEN`, `ORTHOSCOPE_DB_PATH`, `SITE_URL` and optional retention/rate-limit variables. The owner console is at `/admin`; turn on **Exclude my visits** there. This is what "host a collector" means: a small server (API + database) that receives and stores visitor counts and feedback messages. A plain static file site cannot store them.
- [ ] **Option B — keep the static Freebuff site and host only the API elsewhere.** Host the API (and optionally its own frontend) on an HTTPS server with a persistent disk. Set `ORTHOSCOPE_CORS_ORIGINS=https://orthoscope-education-y65uyy.freebuff.site` on it. Rebuild the static site with `NEXT_PUBLIC_ANALYTICS_ENDPOINT` and `NEXT_PUBLIC_FEEDBACK_ENDPOINT` pointing to that API. Set the Sites Worker variable `ANALYTICS_ORIGIN` to the same origin. Republish and verify that a page view returns 202 and that `/admin` on the API host shows the event.
- [ ] **Option C — keep the site as it is.** Do nothing. The site stays tracking-free, and the feedback page only offers copying the message (plus email if a contact address is set). Outside hosting, Freebuff Sites injects a Cloudflare Insights beacon, but the site CSP blocks it, so it does not count visits.
- [ ] Check local privacy/legal requirements (for example GDPR/ePrivacy or school policy) with a qualified adviser before enabling collection, and publish a matching privacy notice.

Full setup steps: [release-1.0-analytics-feedback-setup.md](release-1.0-analytics-feedback-setup.md) and [analytics-access.md](analytics-access.md).

## Public contact email (optional, your decision)

- [ ] Decide whether the feedback page should show an email address. The site works without one. If you want email feedback, create a dedicated project address (for example a free Gmail or Outlook address used only for OrthoScope), not your personal or school address. You must own and monitor it; do not publish an address you will not read.
- [ ] If you create one, treat it as public: expect spam, never send patient data or private student information to it, and use a separate private address for reviewer correspondence.
- [ ] To show the address on the site, set `NEXT_PUBLIC_CONTACT_EMAIL` at build time, rebuild, run the checks and redeploy. No email account has been created for the project.

## Medical and scientific review (open; evidence needed)

No content is medically reviewed yet. OrthoScope cannot hire or contact a qualified reviewer for you, and it must not invent one. Read the new [medical-review-evidence-guide.md](medical-review-evidence-guide.md) for a practical evidence checklist.

- [ ] Find a qualified reviewer (for example a radiologist, radiology educator, anatomist or licensed clinician with musculoskeletal imaging experience). One reviewer can cover the reference images, another the anatomy entries and lessons.
- [ ] Send [medical-review-packet.md](medical-review-packet.md) (or the live `/review/` page), [orthoscope-review-register.csv](../frontend/public/review/orthoscope-review-register.csv) and the owner-side [medical-review-evidence-guide.md](medical-review-evidence-guide.md) through a channel you control. The guide is not inside public `/review/`; attach it separately.
- [ ] Get written agreement before review, including whether the reviewer allows public naming. Record the reviewer's real name, qualifications, date and outcome only for items actually reviewed, with their consent.
- [ ] Keep the evidence pack privately and outside the repository: the completed register, the reviewer's signed or emailed attestation, your check of their qualification, the exact content version reviewed, and a log of corrections and re-review.
- [ ] Update the register and packet from that evidence only after real reviews are complete; then rebuild, rerun tests and redeploy. Until then every public row stays `not_reviewed`.
- [ ] Do not present any content as medically reviewed, validated or endorsed before that evidence exists. Never invent reviewers, quotes or credentials.

## Accessibility and human pilot (open)

- [ ] Arrange a human accessibility review: keyboard-only, screen reader (NVDA/VoiceOver/TalkBack), 200% browser zoom and high-contrast display.
- [ ] Test on at least one real iOS and one real Android touch device; automated mobile emulation is not a substitute.
- [ ] Check Chromium-only results against Firefox and Safari/WebKit on real machines (the cloud host lacks the libraries to launch them).
- [ ] Recruit real pilot participants using [pilot-kit.md](pilot-kit.md). Record only genuine sessions; the repository currently has zero participants, ratings or quotes. Keep pilot feedback separate from clinical validation.
- [ ] Store human-subject notes or consent records privately; do not commit them.

## Data, rights and future expansion

- [ ] Sign any dataset agreements directly with data owners if future work needs restricted data (MRNet, MURA, FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX, TotalSegmentator). None is included now.
- [ ] Keep the private atlas packs and bone models private until rights clearance and qualified-reader review are complete.
- [ ] If any image, caption or licence changes, update `frontend/lib/referenceImagesData.json` via `scripts/build_reference_images.py`, regenerate the review packet and inventories, rebuild, rerun checks and redeploy.
- [ ] Rebuild the source ZIP and backup after any accepted change; see [release-1.0-backup-verification.md](release-1.0-backup-verification.md).

## Known limitations to keep visible

- Public reference images are normal-anatomy examples from Wikimedia Commons, not DICOM, not diagnostic cases, not measured, with no model output and not medically reviewed.
- The workspace shows only 3 synthetic knee MRI exams; it is not a clinical tool.
- The static CSP allows `'unsafe-inline'` scripts and styles because Next.js static export needs them. On Freebuff Sites the CSP also blocks the host-injected Cloudflare Insights beacon; no analytics data is collected.
- Automated checks ran in Chromium only. No human accessibility test, real-device test, pilot or external penetration test has been done.
- Firewall/uptime monitoring and external collector hosting remain optional owner choices.
