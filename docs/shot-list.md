# 45-second video shot list

Use **only** interactions that work in the build you record. Every image is a computer-generated synthetic phantom; say so on screen. No patient footage, no invented numbers, no clinical claims, no "diagnose" or "detect injury" wording. Always end on the research-only disclaimer.

Before recording, open each page once and confirm the behaviour. If a shot does not work in your build, drop it and extend another; do not fake it. Suggested screen size: 1366×768 or larger. Use a clean browser profile with "Do not count my visits" switched on so the recording does not inflate the analytics.

| Time | Shot | What you do | On-screen text / voice-over |
| --- | --- | --- | --- |
| 0:00–0:05 | **Home** | Load `/`. Hold on the headline and the image preview. | "OrthoScope Research — an open lab for musculoskeletal imaging." / "These are simulated knee images, not patient scans." |
| 0:05–0:12 | **Scrub a series** | Use the home preview (or open `/workspace`): move the slice control forward 3–4 slices. | "Move through a knee MRI series, slice by slice." |
| 0:12–0:20 | **Change the view** | In `/workspace`, switch plane (for example sagittal → coronal) and move the slice again. | "Change the view. Each plane is a different stack of slices." |
| 0:20–0:26 | **Raw vs preprocessed** | Toggle the raw/preprocessed view on the same slice. | "See what the model actually gets: resized, intensity-normalised slices." |
| 0:26–0:33 | **Overlay (if a stored explanation is shown)** | Turn on a stored explanation map for a synthetic case. Keep the note visible. | "The heatmap shows model sensitivity — it is not a proven injury location." |
| 0:33–0:39 | **Compare two matched runs** | On `/compare`, select the matched mean-pooling and gated-attention runs (same encoder, seed 42). Point at the per-label AUROC and intervals. | "Same data, same seed, same training budget: does attention pooling help? Here the differences are small and the intervals cross zero." |
| 0:39–0:44 | **Learn or model card** | Open `/learn` (lesson 1: what changes between slices) or a model card in `/registry` if `/learn` is not in your build. | "Learn the basics, then read the limitations." |
| 0:44–0:45 | **End card** | Static end card on the About/feedback page. | "For research and educational purposes only. Not for diagnosis, clinical decisions or treatment. Synthetic results only." |

Optional short caption in the video description:

> Synthetic data only. Research and education demo. No clinical claims. Screens and results come from stored runs; details on the site's Validation, About and Methods pages.

Do not add: "AI detects ACL tears", "clinically validated", "replaces radiologists", reviewer quotes, endorsement logos, real scan footage or numbers that are not visible in the build.
