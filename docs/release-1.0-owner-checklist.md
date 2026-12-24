# OrthoScope 1.0.0 — owner-only checklist

Release 1.0.0 was deployed on 2026-12-24 after the owner gave approval, and the contact-email rebuild `2283f91c0759` was deployed the same day at 01:14:49Z. The owner created the project email `orthoscope28@gmail.com` and chose **Option A** (host the full app). This list separates what is now done from what still needs the owner. No purchase, external account (other than the owner's email), legal agreement or outside contact was made by the assistant.

## Release and deployment — done

- [ ] Read [release-1.0-report.md](release-1.0-report.md), [release-1.0-before-after.md](release-1.0-before-after.md) and the new [medical-review-evidence-guide.md](medical-review-evidence-guide.md) when convenient (reference reading; not a blocker).
- [x] Approve publication of release 1.0.0 (build `43222fd5824d`, 250 files, 11,726,338 bytes) to `https://orthoscope-education-y65uyy.freebuff.site`. Approval was given in the conversation on 2026-12-24.
- [x] Confirm that the public `/review/` medical-review packet and register may be shared publicly (85 rows, all `not_reviewed`, no reviewer data). Both files are live under `/review/`.
- [x] Save a complete rollback copy of the old live build `8b86287d5f97`, including `/education-data/assets/`. Copy: `backups/rollback-8b86287d5f97.tar.gz` (7,713,381 bytes, SHA-256 `95367303443a0342b06726568ff0d86a106e97fbcc1e43922ac8c2c08d6cbb19`), verified locally on all 8 routes.
- [x] Deploy preview first, then production, using [release-1.0-deployment-rollback.md](release-1.0-deployment-rollback.md). Preview went live 2026-12-24T00:46:15Z and production 2026-12-24T00:47:21Z.
- [x] Run the post-deploy checks: `version.json` shows `43222fd5824d`; `uptime_check.py` PASS 16/16; `check_links.py --base-url` PASS (25 URLs); `/search/`, `/educators/` and both `/review/` files return 200; `/admin/`, `/atlas/`, `/api/` and `/docs/` return 404; headers are correct. See [release-1.0-test-results.md](release-1.0-test-results.md).
- [x] Create the project email `orthoscope28@gmail.com` (owner) and configure it on the static site. Build `2283f91c0759` (250 files, 11,725,742 bytes) includes the address on `/about/` and in the `/feedback/` mail-app fallback; preview deployed 01:14:19Z and production 01:14:49Z. Checks: preview/live uptime 16/16 PASS, live links 25 URLs PASS, desktop suite 141/141, mobile suite 70/70, live Chromium smoke with email fallback passed. Rollback copy of `43222fd5824d` saved and verified (`backups/rollback-43222fd5824d.tar.gz`, SHA-256 `02a3c6d4d8cebd9a24eec2b23e82f682fb3ba03b5dc869faa09a07178c1b7dcf`).

Keep the rollback archives until the next release is stable. Do not commit them or upload them to the site.

## Public analytics and feedback — Option A deployed on Render (2026-12-24)

The 1.0.0 static site on Freebuff Sites is tracking-free: no visitor counts and no stored feedback inbox. The owner chose **Option A** (host the full app) and deployed it on Render on 2026-12-24: web `https://orthoscope-web.onrender.com`, API `https://orthoscope-imi.onrender.com`, source `https://github.com/orthoscope28/orthoscope` (commit `4807436`). Current setup and verified checks: [option-a-host-app.md](option-a-host-app.md).

- [x] **Option A — host the full app.** The owner created the Render account, connected the GitHub repository, set the secrets in the Render dashboard and paid for the API service ($7/month plan, 0.5 CPU / 512 MB, persistent disk at `/app/data`). The web service runs on the Free plan unless the owner upgrades it.
- [ ] **Web service:** add `SITE_URL=https://orthoscope-web.onrender.com` to the web service environment variables and redeploy, so `robots.txt` and `sitemap.xml` use the public URL instead of `http://localhost:3000`.
- [ ] **API service (optional):** add `ORTHOSCOPE_GITHUB_URL=https://github.com/orthoscope28/orthoscope` so the public summary shows the real repository link.
- [ ] **Owner checks on the live app:** open `https://orthoscope-web.onrender.com/admin`, enter your owner token, turn on **Exclude my visits**; send a test feedback message from a second browser and confirm it appears in the inbox; redeploy or restart the API once and confirm counts and feedback remain.
- [ ] **Option B — not chosen; only if you later prefer to keep the static site separate.** Keep the static Freebuff site and host the API elsewhere. Set `ORTHOSCOPE_CORS_ORIGINS=https://orthoscope-education-y65uyy.freebuff.site` on it. Rebuild the static site with `NEXT_PUBLIC_ANALYTICS_ENDPOINT` and `NEXT_PUBLIC_FEEDBACK_ENDPOINT` pointing to that API (this produces a new build ID), set the Sites Worker variable `ANALYTICS_ORIGIN` to the same origin, republish and verify a page view returns 202 and appears in `/admin`.
- [ ] **If hosting is delayed:** the static site stays tracking-free and keeps the email/copy fallback; outside hosting, the Cloudflare Insights beacon is blocked by CSP and does not count visits.
- [ ] Check local privacy/legal requirements (for example GDPR/ePrivacy or school policy) with a qualified adviser before enabling collection, and publish a matching privacy notice.

Full setup steps: [release-1.0-analytics-feedback-setup.md](release-1.0-analytics-feedback-setup.md), [analytics-access.md](analytics-access.md) and [option-a-host-app.md](option-a-host-app.md).

## Public contact email — done

- [x] Owner created the dedicated project address `orthoscope28@gmail.com` and chose to show it publicly.
- [x] Configured it on `/about/` and as the `/feedback/` mail-app fallback in build `2283f91c0759`; static site redeployed and checked on 2026-12-24. The feedback page tells visitors it opens their own mail app and does not claim automatic delivery.
- [ ] Treat it as public: monitor it for spam, never send patient data or private student information to it, and use a separate private address for reviewer correspondence. A stored feedback inbox still requires Option A hosting.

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
- Firewall/uptime monitoring remains an owner choice. The full app is hosted on Render (web `https://orthoscope-web.onrender.com`); the web service on the Free plan sleeps after about 15 minutes without visitors, so the first visit after a quiet period is slower. The full-app deployment does not send the static Worker's CSP and other security headers.
