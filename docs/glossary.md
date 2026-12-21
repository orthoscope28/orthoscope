# Glossary

Plain-language definitions for terms used in OrthoScope Research and in musculoskeletal imaging research. Where a term has a specific meaning on this platform, the platform meaning is stated.

## Imaging and anatomy

**MRI (magnetic resonance imaging)** — An imaging method that uses strong magnets and radio waves to show soft tissues such as ligaments, cartilage and menisci.

**MRI plane** — A direction of slicing. **Axial** slices cross the body like a loaf of bread; **sagittal** slices divide left from right; **coronal** slices divide front from back. A knee MRI usually has all three.

**Slice** — One 2D image from a stack that together forms a 3D scan.

**Radiograph (X-ray)** — A single projection image, for example of a wrist. Unlike MRI, there are no slices to scroll through.

**CT (computed tomography)** — A 3D scan built from X-ray projections. CT values are measured in Hounsfield units.

**Hounsfield unit (HU)** — The CT intensity scale. Water is 0 HU and air is about −1000 HU. **Window** and **level** are display controls: level picks the centre value, window picks the range around it. They change how the image looks, not the data.

**Projection** — The view direction of a radiograph (for example front-to-back). A single radiograph is one projection, so slice controls do not apply.

**Laterality** — Left or right side. Paired structures exist on both sides; midline structures do not.

**Segmentation** — Labelling an image pixel by pixel, for example outlining a bone or a fracture. *Anatomical segmentation* outlines normal structures; *pathology segmentation* outlines a finding.

**Bounding box** — A rectangle around a finding, used in object detection.

**Landmark** — A specific point, for example the centre of a vertebra.

## Machine learning and evaluation

**Model** — A trained program that turns an image into a prediction. On this platform, every model is a research model registered with a version.

**Classification** — Assigning a class or probability to a whole examination. **Binary** means normal versus abnormal. **Multilabel** means several independent labels (here: abnormality, ACL tear, meniscal tear). **Multiclass** means one of several exclusive classes.

**Attention pooling** — A way to combine information from many slices where the model learns a weight for each slice. High weight means the slice mattered more to that prediction.

**Mean pooling** — A simple baseline that averages slice features with equal weights.

**Ablation** — Removing or changing one component to measure its effect (for example removing augmentation).

**AUROC** — Area under the receiver operating characteristic curve. It is the chance that a randomly chosen positive case scores higher than a randomly chosen negative case. 0.5 is chance; 1.0 is perfect ranking. It does not depend on a threshold.

**AUPRC** — Area under the precision–recall curve. More informative than AUROC when positives are rare.

**Sensitivity (recall)** — Of the cases that truly have the label, the share the model marks positive.

**Specificity** — Of the cases that truly do not have the label, the share the model marks negative.

**Precision** — Of the cases the model marks positive, the share that truly have the label.

**F1 score** — The balanced mean of precision and recall.

**Balanced accuracy** — The average of sensitivity and specificity.

**Confusion matrix** — Counts of true positives, true negatives, false positives and false negatives at one threshold.

**Threshold** — The probability cut-off used to turn a score into a positive or negative call. Here it is chosen on the validation split (Youden's J) and reported next to the fixed 0.5 threshold.

**Calibration** — Whether predicted probabilities match observed frequencies. A model that says 0.8 should be right about 80% of the time.

**Brier score** — Mean squared error of predicted probabilities. Lower is better.

**ECE (expected calibration error)** — Average gap between predicted probability and observed frequency across probability bins. Lower is better.

**Confidence interval (CI)** — A range that expresses uncertainty from a finite sample. The platform uses bootstrap resampling: it re-samples examinations to see how much a metric moves.

**Bootstrap** — Re-sampling with replacement from the evaluation examinations to estimate uncertainty.

**Grad-CAM** — A heatmap that shows which image regions most influenced a model's output. It shows model sensitivity, **not** proof of where an injury is.

**Slice influence** — For attention models, the normalized attention weight of each slice. It shows which slices the model relied on.

**Robustness check** — Re-testing a trained model on deliberately perturbed images (for example added noise).

**Calibration slope and intercept** — A regression of observed outcomes on predicted log-odds. A slope near 1 and intercept near 0 indicate good calibration.

**Preprocessing** — Fixed steps applied to every image before a model sees it: here per-slice intensity normalization, resize to 80 × 80 and at most 9 evenly spaced slices per plane.

**Data leakage** — When evaluation information reaches training. The platform checks that exam and patient IDs do not overlap between splits.

**Synthetic fixture** — Computer-generated data made for software testing. The bundled `synthetic-mrnet` fixture is procedural, not a real scan and not generative AI. Results on it do not estimate clinical performance.

**Research-use agreement** — A legal agreement that a dataset owner requires before releasing restricted data (for example the Stanford MRNet and MURA agreements).

## Platform terms

**Registry** — A machine-readable list. OrthoScope has an anatomy registry, a dataset registry, a task registry and a model registry.

**Experiment** — One recorded training run with its configuration, metrics and artifacts, identified as `exp-0001` and so on.

**Model card** — A generated document that describes one model version: purpose, data, metrics, limits and prohibited uses.

**Suite** — A fixed set of experiments designed to be compared (here the 15-run attention-versus-pooling suite).

**Split** — A part of the data: `train` for fitting, `val` for tuning, `test` for held-out evaluation. MRNet calls its tuning split `valid`.

**Demo mode / research mode** — Demo mode is the public, read-only state that exposes only the synthetic fixture. Research mode is a local environment that can read restricted datasets placed on the same machine.

**Owner token** — A secret (`ORTHOSCOPE_OWNER_TOKEN`) that unlocks the owner-only analytics and feedback console at `/admin`.
