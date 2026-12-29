"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { TextInput } from "@/components/ui/Field";
import { usePageView } from "@/lib/hooks";

interface Term {
  term: string;
  short?: string;
  definition: string;
}

interface Group {
  id: string;
  title: string;
  intro: string;
  terms: Term[];
}

const GROUPS: Group[] = [
  {
    id: "imaging",
    title: "Imaging basics",
    intro: "How the scans in the platform are acquired and displayed.",
    terms: [
      { term: "MRI (magnetic resonance imaging)", definition: "An imaging method that uses strong magnets and radio waves to build pictures of soft tissue such as ligaments, menisci and cartilage. It does not use ionizing radiation." },
      { term: "MRI planes", short: "axial, coronal, sagittal", definition: "A knee or other joint scan is stored as stacks of 2D slices taken along three directions. Axial slices are horizontal cuts (top to bottom), coronal slices are front-to-back cuts (seen from the front), and sagittal slices are side cuts (seen from the side). A single examination can contain dozens of slices per plane." },
      { term: "Slice", definition: "One 2D image from a 3D scan. A model must combine information from many slices to give one answer for the whole examination." },
      { term: "X-ray (radiograph)", definition: "A 2D projection image. Dense bone appears bright and air appears dark. Explore, Compare, Reference and Cases show X-rays as single images; slice controls apply to CT and MRI stacks and volumes." },
      { term: "X-ray projection", short: "AP, PA, lateral", definition: "The direction of the X-ray beam relative to the body. For example, an AP (anterior–posterior) view passes front to back. A projection is not a 3D stack; measurements from one projection cannot be turned into depth." },
      { term: "CT (computed tomography)", definition: "A 3D X-ray scan stored as a stack of slices. Each pixel has a calibrated density value, so window and level controls are meaningful. VerSe, RibFrac and TotalSegmentator use CT." },
      { term: "CT window and level", definition: "Controls that map the wide range of CT density values onto the display. Window is the width of the density range shown; level is its center. A bone window shows thin bone detail; a soft-tissue window shows muscles and organs. Window and level presets apply to CT, where values are in Hounsfield units; MRI brightness is adjusted with a separate intensity control." },
      { term: "Hounsfield unit (HU)", short: "HU", definition: "The CT density scale. Water is 0 HU, air is about −1000 HU and dense bone is several hundred to above +1000 HU." },
      { term: "Pixel spacing", definition: "The physical size of one pixel (for example millimeters per pixel) stored in the scan header. The platform only shows physical measurements when this value exists; it never invents millimeter scales." },
    ],
  },
  {
    id: "tasks",
    title: "Research tasks and outputs",
    intro: "Different questions about an image need different model outputs. OrthoScope keeps them separate.",
    terms: [
      { term: "Binary classification", definition: "One yes/no answer with a probability, for example normal versus abnormal on a single radiograph. MURA is a binary classification dataset." },
      { term: "Multilabel classification", definition: "Several independent yes/no answers for one examination, each with its own probability. MRNet is multilabel: one knee examination can be positive for abnormality, ACL tear and meniscal tear at the same time." },
      { term: "Multiclass classification", definition: "Exactly one answer chosen from more than two options." },
      { term: "Label schema", definition: "The exact list of labels a model was trained to predict. A model trained on abnormal/ACL/meniscus labels cannot be used on data with different labels." },
      { term: "Anatomical segmentation", definition: "Labeling every pixel or voxel with an anatomical structure (for example each vertebra or bone). It describes normal anatomy, not disease." },
      { term: "Pathology segmentation", definition: "Marking the pixels that belong to an injury or finding, such as a fracture region." },
      { term: "Bounding box", definition: "A rectangle drawn around a finding, used for object detection tasks such as fracture localization in FracAtlas or RibFrac." },
      { term: "Landmark localization", definition: "Finding the exact position of a key point, such as the center of a vertebral body." },
      { term: "Compatibility", definition: "A model can only be used with the modality, anatomical region, dataset format and label schema it declares. The platform blocks pairing a knee MRI model with a hand X-ray." },
    ],
  },
  {
    id: "metrics",
    title: "Evaluation and statistics",
    intro: "How performance is measured and how much trust a number deserves.",
    terms: [
      { term: "AUROC", short: "area under the ROC curve", definition: "The chance that a model gives a higher score to a random positive examination than to a random negative one. 0.5 is random guessing and 1.0 is perfect ranking. It does not depend on a chosen threshold." },
      { term: "AUPRC", short: "area under the precision–recall curve", definition: "A summary of precision and recall across all thresholds. It is more sensitive than AUROC when positives are rare." },
      { term: "Sensitivity (recall)", definition: "Of all positive examinations, the share the model marks as positive. A high sensitivity means few missed positives." },
      { term: "Specificity", definition: "Of all negative examinations, the share the model marks as negative. A high specificity means few false alarms." },
      { term: "Precision", definition: "Of the examinations the model marks as positive, the share that really are positive." },
      { term: "F1 score", definition: "The harmonic mean of precision and recall. It summarises both in one number at one threshold." },
      { term: "Balanced accuracy", definition: "The average of sensitivity and specificity. It treats positive and negative classes equally even when one is much more common." },
      { term: "Confusion matrix", definition: "A 2×2 table of true positives, true negatives, false positives and false negatives at one threshold." },
      { term: "Threshold", definition: "The cut-off probability above which a continuous score becomes a positive call. Changing the threshold trades sensitivity against specificity. Thresholds should be chosen on tuning data, not the test data." },
      { term: "Calibration", definition: "Whether predicted probabilities match observed frequencies. If the model says 0.8 for 100 examinations, about 80 should be positive if calibration is good. A model can rank well (high AUROC) and still be poorly calibrated." },
      { term: "Brier score", definition: "The mean squared difference between predicted probability and the true 0/1 outcome. Lower is better." },
      { term: "ECE (expected calibration error)", definition: "The average gap between predicted probability and observed frequency across probability bins. Lower is better." },
      { term: "Confidence interval (95% CI)", definition: "A range that should contain the true value in about 95 out of 100 repeated samples. Narrow intervals mean a more precise estimate. If an interval for a difference includes zero, the difference is not clear at that confidence level." },
      { term: "Bootstrap", definition: "A resampling method. The platform repeatedly resamples examinations with replacement, recomputes the metric and uses the spread to build a confidence interval." },
      { term: "Ablation", definition: "An experiment that removes or changes one component to measure its effect, for example removing attention or removing data augmentation." },
      { term: "Robustness", definition: "How performance changes when the input is degraded in a realistic way, such as noise or contrast shifts." },
      { term: "External validation", definition: "Testing a model on data from another hospital or population that was not used for training or tuning. OrthoScope has not performed external validation." },
    ],
  },
  {
    id: "explainability",
    title: "Explainability and aggregation",
    intro: "How slice-level models reach an examination-level answer, and how the explanation images are made.",
    terms: [
      { term: "Mean pooling", definition: "The conventional way to combine slice features: average them. Every slice counts equally." },
      { term: "Attention pooling", definition: "A learned way to combine slices: give each slice a weight that depends on its content, then take a weighted average. The research question asks whether this beats mean pooling under identical conditions." },
      { term: "Max pooling", definition: "Keeping the largest feature value across slices. It is a simple alternative to mean pooling." },
      { term: "Grad-CAM", short: "gradient-weighted class activation mapping", definition: "A method that shows which regions of an image contributed most to a model output. On OrthoScope it produces coarse heatmaps over the input image. A heatmap shows where the model looked, not where an injury is; it is not proof of a diagnosis." },
      { term: "Slice influence", definition: "A score for how much each slice changes the examination-level prediction. It is separate from a Grad-CAM heatmap." },
      { term: "Attention weight", definition: "The relative weight the attention layer gave to each slice. A high weight means the slice mattered for the pooled answer. It is not a segmentation." },
      { term: "Overlay", definition: "A heatmap drawn on top of the image. Opacity controls let you compare the overlay with the original image." },
    ],
  },
  {
    id: "data",
    title: "Datasets and governance",
    intro: "Where data comes from, what may be done with it, and how synthetic data differs.",
    terms: [
      { term: "Synthetic fixture", definition: "Computer-generated phantom images made by the project to test the software end to end. The 128 × 128 knee phantom volumes in the public demonstration contain no patient data. Results on them check the pipeline only and say nothing about real MRI." },
      { term: "Research-use agreement", definition: "A data access agreement that limits who may use a dataset and for what. Stanford MRNet and MURA require registration and acceptance of terms. OrthoScope never downloads restricted data or accepts agreements for you." },
      { term: "Redistribution", definition: "Sharing copies of data with others. Restricted datasets such as MRNet and MURA do not allow it, so their images stay out of the repository and public demonstration." },
      { term: "Stanford MRNet", definition: "1,370 knee MRI examinations from Stanford with examination-level labels for abnormality, ACL tear and meniscal tear. Access is restricted. The official release labels the tuning split “valid”." },
      { term: "Stanford MURA", definition: "Large collection of about 40,000 upper-extremity radiographs (shoulder, humerus, elbow, forearm, wrist, hand, finger) labeled normal or abnormal at study level. The label is a general abnormality flag, not a fracture diagnosis." },
      { term: "FracAtlas", definition: "Musculoskeletal fracture radiographs with image-level fracture labels, bounding boxes and fracture segmentation masks across several body regions." },
      { term: "VerSe", definition: "Spine CT dataset with vertebral localisation and segmentation, labeling individual vertebrae by level." },
      { term: "RibFrac", definition: "CT dataset for rib fracture detection and segmentation." },
      { term: "GRAZPEDWRI-DX", definition: "Pediatric wrist radiograph dataset. Findings apply to children, not adults." },
      { term: "TotalSegmentator", definition: "CT and MRI dataset of anatomical segmentations for many structures, including bones. Anatomical segmentation describes normal anatomy, not pathology." },
      { term: "Page view, session, person", definition: "A page view is one page load. A session is a group of events from one browser tab. Neither is a verified person. The private analytics dashboard reports anonymous session estimates and never calls them verified unique visitors." },
    ],
  },
];

export default function GlossaryPage() {
  usePageView("glossary");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const tracked = useRef(false);

  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    void import("@/lib/analytics").then((m) => m.track("glossary_view", "glossary"));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GROUPS.filter((g) => group === "all" || g.id === group)
      .map((g) => ({
        ...g,
        terms: g.terms.filter((t) => !q || `${t.term} ${t.short ?? ""} ${t.definition}`.toLowerCase().includes(q)),
      }))
      .filter((g) => g.terms.length > 0);
  }, [query, group]);

  const total = GROUPS.reduce((n, g) => n + g.terms.length, 0);
  const shown = filtered.reduce((n, g) => n + g.terms.length, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Reference"
        title="Glossary"
        subtitle="Plain-language definitions for the imaging, machine-learning and dataset terms used across OrthoScope. Definitions are written for students and researchers who are new to medical imaging."
      />

      <div className="mb-6 flex flex-wrap items-end gap-3 border-y border-line py-3">
        <div className="min-w-[220px] flex-1 sm:max-w-sm">
          <label htmlFor="glossary-search" className="sr-only">
            Filter glossary terms
          </label>
          <TextInput
            id="glossary-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter terms (for example: AUROC, pooling, MURA)"
            autoComplete="off"
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by section">
          <button
            type="button"
            onClick={() => setGroup("all")}
            aria-pressed={group === "all"}
            className={`rounded border px-2.5 py-1 text-xs ${group === "all" ? "border-teal bg-teal-soft text-ink" : "border-line text-muted hover:text-ink"}`}
          >
            All
          </button>
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroup(g.id)}
              aria-pressed={group === g.id}
              className={`rounded border px-2.5 py-1 text-xs ${group === g.id ? "border-teal bg-teal-soft text-ink" : "border-line text-muted hover:text-ink"}`}
            >
              {g.title}
            </button>
          ))}
        </div>
        <span className="ml-auto font-mono text-[11px] text-faint">
          {shown} of {total} terms
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded border border-dashed border-line-strong bg-surface2 px-6 py-10 text-center text-[13px] text-muted">
          No glossary term matches “{query}”.{" "}
          <button type="button" className="text-accent underline" onClick={() => { setQuery(""); setGroup("all"); }}>
            Clear filter
          </button>
        </div>
      ) : (
        <div className="space-y-9">
          {filtered.map((g) => (
            <section key={g.id} aria-labelledby={`glossary-${g.id}`}>
              <h2 id={`glossary-${g.id}`} className="font-display text-xl text-ink">
                {g.title}
              </h2>
              <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-muted">{g.intro}</p>
              <dl className="mt-4 border-t border-line">
                {g.terms.map((t) => (
                  <div key={t.term} className="grid gap-1 border-b border-line py-3 sm:grid-cols-[220px_minmax(0,1fr)] sm:gap-5">
                    <dt className="text-[13px] font-semibold leading-snug text-ink">
                      {t.term}
                      {t.short && <span className="mt-0.5 block font-mono text-[11px] font-normal text-faint">{t.short}</span>}
                    </dt>
                    <dd className="text-[13px] leading-relaxed text-ink/90">{t.definition}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      )}

      <p className="mt-8 border-t border-line pt-4 text-xs leading-relaxed text-muted">
        Need a term that is missing? Send a suggestion through the{" "}
        <Link href="/feedback" className="text-accent hover:underline">feedback form</Link>. For methods detail, see the{" "}
        <Link href="/docs" className="text-accent hover:underline">Research Documentation</Link>.
      </p>
    </div>
  );
}
