"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, Info, X } from "lucide-react";
import { clsx } from "clsx";
import { AnnotatedXray } from "@/components/explore/AnnotatedXray";
import { annotationForImage, type AnnotationStructure } from "@/lib/annotations";
import {
  COMPARE_PRESETS,
  compareItemImage,
  compareItemLabel,
  comparePresetById,
  compareRegionForSide,
  type ComparePreset,
  type CompareSide,
} from "@/lib/explore";
import { caseImageById } from "@/lib/cases";
import { licenseTextHref, referenceImageById, referenceStackById } from "@/lib/referenceImages";
import { track, trackOnce } from "@/lib/analytics";

function CreditLine({ side }: { side: CompareSide }) {
  if (side.kind === "case") {
    const image = caseImageById(side.id);
    if (!image) return null;
    return (
      <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
        <span className="font-medium text-muted">{image.author}</span> · {image.license} ·{" "}
        <a href={image.sourcePage} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-accent">
          Wikimedia Commons source
        </a>{" "}
        · Documented case image · {image.changes}
      </p>
    );
  }
  const item = side.kind === "stack" ? referenceStackById(side.id) : referenceImageById(side.id);
  if (!item) return null;
  const isStack = "sliceCount" in item;
  return (
    <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
      <span className="font-medium text-muted">{item.author}</span> · {item.license} ·{" "}
      <a href={item.sourcePage} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-accent">
        Wikimedia Commons source
      </a>{" "}
      ·{" "}
      <a href={licenseTextHref(item.licenseUrl)} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-accent">
        license
      </a>
      {isStack ? ` · ${item.sliceCount}-slice sample of ${item.sourceSlicesTotal} source slices` : ""} · {item.changes}
    </p>
  );
}

function StackPane({ stackId }: { stackId: string }) {
  const stack = referenceStackById(stackId);
  const [slice, setSlice] = useState(0);
  const initialized = useRef(false);
  useEffect(() => {
    if (!stack || initialized.current) return;
    initialized.current = true;
    setSlice(Math.floor(stack.sliceCount / 2));
  }, [stack]);
  if (!stack) return null;
  const safe = Math.max(0, Math.min(slice, stack.sliceCount - 1));
  const src = stack.slices[safe];
  return (
    <div>
      <div className="flex h-[320px] items-center justify-center overflow-hidden bg-[#05080a] sm:h-[420px]">
        <img
          key={src}
          src={src}
          alt={`${stack.title}, axial slice ${safe + 1} of ${stack.sliceCount}. Public normal-anatomy reference, not medically reviewed.`}
          className="max-h-full max-w-full object-contain"
          draggable={false}
        />
      </div>
      <div className="flex items-center gap-2 border-t border-white/10 bg-[#0a0f0e] px-3 py-2.5 text-white">
        <button type="button" onClick={() => setSlice(Math.max(0, safe - 1))} disabled={safe <= 0} aria-label="Previous slice" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-white/20 hover:bg-white/10 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]">
          <ChevronLeft size={15} aria-hidden />
        </button>
        <label className="min-w-0 flex-1">
          <span className="sr-only">CT slice</span>
          <input type="range" min={0} max={stack.sliceCount - 1} value={safe} onChange={(e) => setSlice(Number(e.target.value))} aria-valuetext={`Slice ${safe + 1} of ${stack.sliceCount}`} className="h-2 w-full cursor-pointer accent-[#5eead4]" />
        </label>
        <button type="button" onClick={() => setSlice(Math.min(stack.sliceCount - 1, safe + 1))} disabled={safe >= stack.sliceCount - 1} aria-label="Next slice" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-white/20 hover:bg-white/10 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]">
          <ChevronRight size={15} aria-hidden />
        </button>
        <span className="tnum w-[96px] shrink-0 text-right font-mono text-[11px] text-white/75">
          {safe + 1} / {stack.sliceCount} slices
        </span>
      </div>
    </div>
  );
}

export function CompareExperience() {
  const searchParams = useSearchParams();
  const requested = searchParams?.get("preset") ?? "";
  const initial = comparePresetById(requested) ?? COMPARE_PRESETS[0];
  const [presetId, setPresetId] = useState(initial.id);
  const [linkedStructureId, setLinkedStructureId] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const didMountRef = useRef(false);
  const lastPresetRef = useRef<string | null>(null);

  // Follow real URL changes (for example clicking "Compare" in the header while
  // a preset is open). Internal replaceState calls record their preset first.
  useEffect(() => {
    const wanted = searchParams?.get("preset") ?? "";
    if (!didMountRef.current) {
      didMountRef.current = true;
      lastPresetRef.current = wanted;
      return;
    }
    if (wanted === lastPresetRef.current) return;
    lastPresetRef.current = wanted;
    setPresetId((comparePresetById(wanted) ?? COMPARE_PRESETS[0]).id);
  }, [searchParams]);
  const preset: ComparePreset = useMemo(() => comparePresetById(presetId) ?? COMPARE_PRESETS[0], [presetId]);

  useEffect(() => {
    setLinkedStructureId(null);
    setAnswer(null);
  }, [presetId]);

  useEffect(() => {
    trackOnce(`compare-opened-${preset.id}`, "comparison_opened", "compare", { preset: preset.id, region: preset.regionName.toLowerCase() });
    track("comparison_viewed", "compare", { preset: preset.id, views: "side-by-side" });
  }, [preset.id, preset.regionName]);

  const selectPreset = useCallback((id: string) => {
    setPresetId(id);
    track("compare_preset_changed", "compare", { preset: id });
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("preset", id);
      lastPresetRef.current = id;
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* ignore */
    }
  }, []);

  const bothShareStructure = useCallback(
    (s: AnnotationStructure | null) => {
      setLinkedStructureId(s ? s.id : null);
    },
    [],
  );

  const renderPane = (side: CompareSide, caption: string) => {
    const annotated = side.kind === "image" && annotationForImage(side.id) !== null;
    const region = compareRegionForSide(side);
    return (
      <div className="min-w-0">
        <div className="overflow-hidden rounded-lg border border-line bg-[#070a0d]">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-white/10 px-3 py-2">
            <span className="text-[11.5px] font-semibold text-white">{caption}</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/55">{compareItemLabel(side)}</span>
          </div>
          {side.kind === "stack" ? (
            <StackPane stackId={side.id} />
          ) : annotated ? (
            <AnnotatedXray
              imageId={side.id}
              surface="compare"
              variant="pane"
              heightClass="h-[320px] sm:h-[420px]"
              showPanel={false}
              showChips={false}
              showHeader={false}
              showCredit={false}
              showToolbar
              initialStructureId={linkedStructureId}
              onStructureChange={bothShareStructure}
            />
          ) : (
            <div className="flex h-[320px] items-center justify-center overflow-hidden bg-[#05080a] sm:h-[420px]">
              {(() => {
                const img = compareItemImage(side);
                const ref = side.kind === "image" ? referenceImageById(side.id) : undefined;
                const caseImage = side.kind === "case" ? caseImageById(side.id) : undefined;
                const alt = ref
                  ? `${ref.title} — ${ref.subtitle}. ${ref.modality} public reference image.`
                  : caseImage
                    ? `${caseImage.title}. Documented pathology case image, not medically reviewed.`
                    : "Public reference image";
                return img ? <img src={img.file} alt={alt} className="max-h-full max-w-full object-contain" draggable={false} /> : null;
              })()}
            </div>
          )}
        </div>
        <CreditLine side={side} />
        {region ? (
          <Link href={`/explore?region=${region.id}`} className="mt-1 inline-flex min-h-8 items-center gap-1 text-[11.5px] font-medium text-accent hover:underline">
            Open {region.name} in Explore <ArrowUpRight size={11} aria-hidden />
          </Link>
        ) : null}
      </div>
    );
  };

  const region = compareRegionForSide(preset.left);

  return (
    <div className="mx-auto max-w-[1180px]">
      <header className="max-w-3xl">
        <div className="eyebrow">Compare</div>
        <h1 className="mt-1.5 font-display text-[30px] font-semibold leading-[1.08] tracking-tight text-ink sm:text-[38px]">
          One body part. Two ways of seeing it.
        </h1>
        <p className="mt-2.5 text-[14.5px] leading-relaxed text-muted">
          Put two real medical images next to each other. Compare projections, imaging methods and MRI sequences, and read what each one shows best. Positions are never synchronized unless the images are truly registered.
        </p>
      </header>

      {/* Preset picker */}
      <div className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Choose a comparison">
        {COMPARE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => selectPreset(p.id)}
            aria-pressed={p.id === preset.id}
            className={clsx(
              "min-h-10 shrink-0 rounded-md border px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
              p.id === preset.id ? "border-ink bg-ink text-bg" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
            )}
          >
            {p.shortTitle}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-display text-[22px] font-semibold leading-snug text-ink sm:text-[26px]">{preset.title}</h2>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">{preset.regionName} · side by side</span>
      </div>

      <div className="mt-3 grid gap-5 lg:grid-cols-2 lg:gap-6">
        {renderPane(preset.left, preset.leftCaption)}
        {renderPane(preset.right, preset.rightCaption)}
      </div>

      <p className="mt-3 flex items-start gap-2 rounded-md border border-line bg-surface2 px-3 py-2.5 text-[12px] leading-relaxed text-muted">
        <Info size={14} className="mt-0.5 shrink-0 text-teal" aria-hidden />
        <span>
          <span className="font-medium text-ink">Are these the same person?</span> {preset.disclosure}
        </span>
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-label="What to notice">
          <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">What to notice</h3>
          <ul className="mt-2 space-y-2">
            {preset.points.map((point) => (
              <li key={point} className="flex items-start gap-2 text-[13px] leading-relaxed text-muted">
                <span className="mt-[7px] inline-block h-1 w-1 shrink-0 rounded-full bg-teal" aria-hidden />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </section>

        {preset.question ? (
          <section aria-label="Quick check" className="rounded-lg border border-line bg-surface p-4">
            <div className="eyebrow">Quick check · predict, then reveal</div>
            <h3 className="mt-1.5 font-display text-[18px] font-semibold leading-snug text-ink">{preset.question.prompt}</h3>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Answer choices">
              {preset.question.options.map((opt) => {
                const revealed = answer !== null;
                const isCorrect = opt.id === preset.question!.correct;
                const picked = answer === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={revealed}
                    onClick={() => {
                      setAnswer(opt.id);
                      track("exercise_answered", "learn", { kind: "compare_question", preset: preset.id, result: isCorrect ? "correct" : "incorrect" });
                    }}
                    className={clsx(
                      "inline-flex min-h-10 items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                      !revealed && "border-line bg-surface text-ink hover:border-teal hover:bg-teal-soft/40",
                      revealed && isCorrect && "border-success/60 bg-success-soft text-ink",
                      revealed && picked && !isCorrect && "border-danger/60 bg-danger-soft text-ink",
                      revealed && !isCorrect && !picked && "border-line bg-surface text-faint opacity-70",
                    )}
                  >
                    {opt.label}
                    {revealed && isCorrect ? <Check size={14} className="text-success" aria-hidden /> : null}
                    {revealed && picked && !isCorrect ? <X size={14} className="text-danger" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
            <div aria-live="polite">
              {answer !== null ? (
                <div className="mt-3 border-t border-line pt-3 text-[12.5px] leading-relaxed">
                  <p className="font-semibold text-ink">
                    {answer === preset.question.correct ? "Correct." : `Not quite. The answer is "${preset.question.options.find((o) => o.id === preset.question!.correct)?.label}".`}
                  </p>
                  <p className="mt-1 text-muted">{preset.question.explanation}</p>
                </div>
              ) : (
                <p className="mt-2.5 text-[11.5px] text-faint">Make a guess first. The explanation appears after you choose.</p>
              )}
            </div>
          </section>
        ) : (
          <section aria-label="Next steps" className="rounded-lg border border-line bg-surface p-4">
            <div className="eyebrow">Keep going</div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              {preset.points.length} things to notice above. Open the region in Explore to interact with the outlines, or try the daily challenge to test yourself.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              {region ? (
                <Link href={`/explore?region=${region.id}`} className="inline-flex min-h-9 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
                  Explore {region.name} <ArrowRight size={12} aria-hidden />
                </Link>
              ) : null}
              <Link href="/learn#daily-challenge" className="inline-flex min-h-9 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
                Daily challenge <ArrowRight size={12} aria-hidden />
              </Link>
            </div>
          </section>
        )}
      </div>

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-4 text-[12px] text-muted">
        <p>
          {[preset.left, preset.right].some((side) => side.kind === "case")
            ? "This comparison contains documented pathology case images from Wikimedia Commons (see the disclosure above). They are teaching examples, not a diagnosis, and not medically reviewed. Draft outlines are separate unreviewed annotations."
            : "These are normal-anatomy teaching images from Wikimedia Commons. They are not a diagnosis and not medically reviewed. Localization outlines are draft annotations."}
        </p>
        <Link href="/research/model-comparison" className="inline-flex min-h-9 shrink-0 items-center gap-1 font-medium text-accent hover:underline">
          Compare research models <ArrowUpRight size={12} aria-hidden />
        </Link>
      </footer>
    </div>
  );
}
