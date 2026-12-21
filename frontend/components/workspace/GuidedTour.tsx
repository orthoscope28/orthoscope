"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { track } from "@/lib/analytics";

const STORAGE_KEY = "orthoscope-tour-dismissed";

const STEPS: Array<{ title: string; body: string }> = [
  {
    title: "Choose an examination",
    body: "Use the Research cases list on the left. The public demonstration shows the synthetic MRNet-format fixture. Every case is marked “Synthetic fixture”: these are computer-generated test images, not patient scans.",
  },
  {
    title: "Read the series",
    body: "Each examination has up to three planes: axial, coronal and sagittal. The line above the viewer shows how many slices each plane has. A missing plane is marked “missing” and is never filled with invented pixels.",
  },
  {
    title: "Navigate the image",
    body: "Drag the slice slider or use the arrow keys. Zoom with the + and − buttons, pan by dragging the image, and adjust brightness and contrast. “Inverted grayscale” flips dark and light. Compare “Raw stored slices” with “Preprocessed” to see what the model receives.",
  },
  {
    title: "Inspect the research annotation",
    body: "The label tags above the viewer are the dataset annotations (abnormality, ACL tear, meniscal tear). They come from the dataset, not from a model. On the synthetic fixture they are planted by the generator.",
  },
  {
    title: "View a model output",
    body: "In “Explainable AI overlay”, pick a registered model, an output label and a case that has a stored explanation (the panel lists available cases), then tick “Show overlay”. The heatmap starts at 50% opacity and can be adjusted.",
  },
  {
    title: "Read the heatmap with care",
    body: "The overlay shows which image regions and slices influenced one model output for one label. It is not proof that an injury is at that location, and it is not a diagnosis.",
  },
  {
    title: "Follow the evidence",
    body: "Open Experiments, Model Comparison and Validation to see the full evaluation: confidence intervals, calibration, the paired attention-versus-pooling analysis and the limits of synthetic data. New terms are defined in the Glossary.",
  },
];

/** Optional seven-step orientation strip. Dismissal is remembered in localStorage. */
export function GuidedTour() {
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) !== "1") setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  const dismiss = (completed: boolean) => {
    if (completed) track("demo_completed", "workspace", { steps: STEPS.length });
    setVisible(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* storage unavailable */
    }
  };

  const go = (next: number) => {
    setStep(next);
    track("demo_step", "workspace", { step: next + 1 });
  };

  if (!visible) return null;
  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <section aria-label="Guided demonstration" className="mb-5 rounded-md border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-teal">
          Guided demonstration · step {step + 1} of {STEPS.length}
        </div>
        <button type="button" onClick={() => dismiss(false)} className="inline-flex items-center gap-1 text-[11.5px] text-muted hover:text-ink">
          <X size={12} aria-hidden /> Hide tour
        </button>
      </div>
      <div className="px-4 py-3.5">
        <div className="flex items-baseline gap-2">
          <h2 className="font-display text-[19px] font-semibold text-ink">
            {step + 1}. {current.title}
          </h2>
        </div>
        <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-muted">{current.body}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="mr-2 flex items-center gap-1" aria-hidden>
            {STEPS.map((_, i) => (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                onClick={() => go(i)}
                className={`h-1.5 w-5 rounded-sm ${i === step ? "bg-teal" : i < step ? "bg-teal/40" : "bg-surface3"}`}
              />
            ))}
          </div>
          <Button size="sm" variant="secondary" disabled={step === 0} onClick={() => go(step - 1)}>
            <ArrowLeft size={13} aria-hidden /> Back
          </Button>
          {last ? (
            <Button size="sm" variant="primary" onClick={() => dismiss(true)}>
              Finish tour <ArrowRight size={13} aria-hidden />
            </Button>
          ) : (
            <Button size="sm" variant="primary" onClick={() => go(step + 1)}>
              Next <ArrowRight size={13} aria-hidden />
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
