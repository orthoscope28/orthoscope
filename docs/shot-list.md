# 45-second video shot list

Use **only** interactions that work in the build you record. In the Workspace and model exercise, every image is a computer-generated synthetic phantom; say so on screen. The public Reference images page shows normal-anatomy X-ray, CT and MRI examples from Wikimedia Commons; label those as normal-anatomy reference images that are not medically reviewed by OrthoScope, not as synthetic phantoms or diagnostic patient cases. No patient footage, no invented numbers, no clinical claims, no "diagnose" or "detect injury" wording. Always end on the research-only disclaimer.

Before recording, open each page once and confirm the behaviour. If a shot does not work in your build, drop it and extend another; do not fake it. Suggested screen size: 1366×768 or larger. Use a clean browser profile with "Do not count my visits" switched on so the recording does not inflate the analytics.

| Time | Shot | What you do | On-screen text / voice-over |
| --- | --- | --- | --- |
| 0:00–0:05 | **Home** | Load `/`. Hold on the headline and the reference preview (chest CT stack by default). | "OrthoScope — an interactive platform for exploring musculoskeletal imaging and learning anatomy." / "This reference preview shows a public normal-anatomy CT stack; the workspace uses simulated knee MRI." |
| 0:05–0:12 | **Scrub a series** | Use the home reference preview (press Next preview slice on the chest CT stack) or open `/workspace`: move the slice control forward 3–4 slices. | "Move through a CT reference stack slice by slice, or a simulated knee MRI series in the workspace." |
| 0:12–0:20 | **Change the view** | In `/workspace`, switch plane (for example sagittal → coronal) and move the slice again. | "Change the view. Each plane is a different stack of slices." |
| 0:20–0:26 | **Raw vs preprocessed** | Toggle the raw/preprocessed view on the same slice. | "See what the model actually gets: resized, intensity-normalised slices." |
| 0:26–0:33 | **Overlay (if a stored explanation is shown)** | Turn on a stored explanation map for a synthetic case. Keep the note visible. | "The heatmap shows model sensitivity — it is not a proven injury location." |
| 0:33–0:39 | **Compare two matched runs** | On `/compare`, select the matched mean-pooling and gated-attention runs (same encoder, seed 42). Point at the per-label AUROC and intervals. | "Same data, same seed, same training budget: does attention pooling help? Here the differences are small and the intervals cross zero." |
| 0:39–0:44 | **Learn or model card** | Open `/learn` (lesson 1: what changes between slices) or a model card in `/registry` if `/learn` is not in your build. | "Learn the basics, then read the limitations." |
| 0:44–0:45 | **End card** | Static end card on the About/feedback page. | "For research and educational purposes only. Not for diagnosis, clinical decisions or treatment. Synthetic results only." |

Optional short caption in the video description:

> The model exercise uses synthetic data only. Public reference images are normal-anatomy examples from Wikimedia Commons, not DICOM, with no measurements, not medically reviewed. Research and education demo; no clinical claims. Screens and results come from stored runs; details on the site's About and Methods sections.

Do not add: "AI detects ACL tears", "clinically validated", "replaces radiologists", reviewer quotes, endorsement logos, real scan footage or numbers that are not visible in the build.
