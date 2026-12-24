# Demonstration script and shot list

A 30–60 second screen recording that shows what OrthoScope does. Record the real interface. Do not use AI-generated images or mock-ups, and do not show a feature until it works on your deployment.

> For research and educational purposes only. Not a medical device.

## Before recording

1. Start the API and the web interface (see [installation.md](installation.md)).
2. Generate the synthetic fixture and confirm the 15-run suite artifacts are present, so the Overview, Experiments and Model Comparison pages show real (synthetic) data.
3. Set the browser window to 1440 × 900 or larger, zoom 100%.
4. Use a clean browser profile with no extensions. Close other tabs.
5. Decide on one synthetic case from the Imaging Workspace and one model with explanations.
6. Record in one take if possible, then cut. CapCut, DaVinci Resolve or any screen recorder works.

## Script (about 45 seconds)

| Time | Visual | Narration or on-screen text |
| --- | --- | --- |
| 0–4 s | Imaging Workspace, sagittal stack scrolling slice by slice in the dark viewer | "What does a computer actually look at inside a medical image?" |
| 4–10 s | Title card: OrthoScope wordmark and tagline "Explore human anatomy, one image at a time." | "OrthoScope is an interactive platform for exploring musculoskeletal imaging, learning anatomy and understanding the science behind medical imaging AI." |
| 10–18 s | Anatomy Explorer: click a region on the schematic body map, show the coverage panel for the knee and for the reference-only region Skull and jaw (or the reference-only coccyx) | "Explore the skeleton by region. See honestly which structures have a viewable example and which are reference only." |
| 18–26 s | Imaging Workspace: switch planes, toggle raw versus preprocessed, adjust window and level | "Choose a case and study its slices in the workstation. Compare the original image with the exact input the model sees." |
| 26–34 s | Same workspace: open the model explanation, move overlay opacity, show slice-influence bars | "See how a research model responds to the image. A heatmap shows model sensitivity, not the location of an injury." |
| 34–42 s | Model Comparison: select the attention and mean-pooling runs, show the AUROC table and the paired difference with confidence interval | "Compare models under the same conditions. All numbers come from stored runs, and the demo data is synthetic." |
| 42–48 s | Reference images or About page, then end card | "Explore OrthoScope. Built for research and education." |

Total narration is about 75 words. Keep pauses short. If you prefer no voice, show the bold text as captions and use a quiet backing track.

## Shot list

1. **Hero (3–4 s):** workspace viewer, sagittal stack auto-advancing through slices. Cursor hidden. Dark canvas only.
2. **Identity (4 s):** wordmark and tagline over a neutral background. No stock footage.
3. **Anatomy Explorer (8 s):** `/anatomy`. Click the knee on the schematic map and show its simulated knee MRI example. Then click the cervical spine or wrist to show a public reference X-ray, and click Skull and jaw to show the reference-only status. Reference images are normal-anatomy examples, not DICOM, no measurements, no model output, not medically reviewed; the synthetic model exercise is separate. Coverage is shown honestly.
4. **Workstation (8 s):** `/workspace`. Scroll slices; toggle Raw / Preprocessed; drag brightness or contrast; press a keyboard shortcut if you use one.
5. **Explainability (8 s):** on the same case, pick a registered model, open the explanation overlay, change opacity. Then show the slice-influence list. On-screen caption: "Sensitivity map, not injury location."
6. **Comparison (8 s):** `/compare`. Show the selected runs with their experiment IDs, the per-label table and the paired confidence interval. On-screen caption: "Synthetic data. Software test, not clinical evidence."
7. **End card (4–6 s):** "OrthoScope — Interactive Musculoskeletal Imaging" plus the live demo URL and "For research and education only."

## What not to show or say

- Do not call it an AI doctor, a diagnostic tool or a clinical product.
- Do not say "detects ACL tears" or "diagnoses knee injuries". Say "research classification" or "model output".
- Do not show private patient scans or restricted datasets (MRNet does not allow public display). The model exercise uses the synthetic fixture; the public Reference images page may be shown as normal-anatomy examples, labelled not DICOM, no measurements, no model output and not medically reviewed.
- Do not show the owner console with real feedback, tokens or visitor numbers.
- Do not promise accuracy figures. If you quote a number, say it is from synthetic runs and give the experiment ID.

## Captions for the post

> OrthoScope Research is an open platform for exploring musculoskeletal anatomy, viewing research imaging, and comparing research models under the same conditions. The public demo uses synthetic data generated for software testing. For research and education only; not for medical diagnosis or treatment.

## After publishing

Watch the owner console (`/admin`) for events with a `campaign` value. To attribute a post, link to the demo with `?ref=<name>`; the frontend records the value anonymously in the campaign field. Treat the counts as anonymous estimates, not unique people.
