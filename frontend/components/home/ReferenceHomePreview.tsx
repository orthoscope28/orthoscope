"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { clsx } from "clsx";
import { referenceImageById, referenceStackById } from "@/lib/referenceImages";

type PreviewTab = {
  id: string;
  label: string;
  kind: "stack" | "image";
};

const TABS: PreviewTab[] = [
  { id: "chest-ct", label: "Chest CT", kind: "stack" },
  { id: "chest-pa", label: "Chest X-ray", kind: "image" },
  { id: "cervical-spine-lateral", label: "Cervical X-ray", kind: "image" },
  { id: "knee-ap", label: "Knee X-ray", kind: "image" },
  { id: "knee-mri-pd-fs", label: "Knee MRI", kind: "image" },
];

const DEFAULT_SLICE_INDEX = 11;

/**
 * Compact, interactive preview of genuine public reference imaging for the
 * homepage hero. It loads only the selected image (not the whole library) and
 * never presents reference images as model cases or diagnoses.
 */
export function ReferenceHomePreview() {
  const [tabId, setTabId] = useState(TABS[0].id);
  const [sliceIndex, setSliceIndex] = useState(DEFAULT_SLICE_INDEX);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const stack = tabId === "chest-ct" ? referenceStackById("chest-ct") : undefined;
  const image = !stack ? referenceImageById(tabId) : undefined;
  const safeSlice = stack ? Math.max(0, Math.min(sliceIndex, stack.sliceCount - 1)) : 0;
  const src = stack ? stack.slices[safeSlice] : image?.file;
  const active = stack ?? image;
  const tabLabel = TABS.find((t) => t.id === tabId)?.label ?? "Reference image";

  useEffect(() => {
    setFailedSrc(null);
  }, [src]);

  // Preload only the next/previous CT slice while the chest CT tab is open.
  useEffect(() => {
    if (!stack) return;
    for (const delta of [-1, 1]) {
      const idx = safeSlice + delta;
      if (idx >= 0 && idx < stack.sliceCount) {
        const preload = new Image();
        preload.src = stack.slices[idx];
      }
    }
  }, [stack, safeSlice]);

  if (!active || !src) return null;

  const href = stack
    ? `/reference?stack=${stack.id}&slice=${safeSlice + 1}`
    : `/reference?image=${active.id}`;
  const failed = failedSrc === src;

  return (
    <div className="min-w-0" data-home-preview>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Choose a reference image preview">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTabId(tab.id)}
              aria-pressed={tabId === tab.id}
              className={clsx(
                "min-h-9 rounded border px-2.5 text-[11.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                tabId === tab.id ? "border-ink bg-ink text-bg" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-md border border-line-strong bg-[#070a0d] text-white" data-testid="home-reference-preview">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-white/10 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em]">
          <span className="text-[#6cc4b6]">Public reference · normal anatomy</span>
          <span className="text-white/65">
            {stack ? "Sampled axial CT stack" : `${active.modality} · ${active.region}`} · {active.license}
          </span>
        </div>

        <div className="flex h-[260px] items-center justify-center overflow-hidden bg-black sm:h-[330px]">
          {failed ? (
            <div role="alert" className="px-6 text-center text-[12px] leading-relaxed text-white/75">
              <p className="font-medium text-white">This preview image could not be loaded.</p>
              <p className="mt-1">Open the reference gallery to see all images.</p>
            </div>
          ) : (
            <img
              key={src}
              src={src}
              width={stack ? stack.width : image?.width}
              height={stack ? stack.height : image?.height}
              alt={
                stack
                  ? `${stack.title}, axial slice ${safeSlice + 1} of ${stack.sliceCount}. Public normal-anatomy reference, not medically reviewed.`
                  : `${active.title} — ${active.subtitle}. ${active.modality} reference image. Public normal-anatomy example, not medically reviewed.`
              }
              decoding="async"
              fetchPriority={tabId === TABS[0].id ? "high" : "auto"}
              draggable={false}
              onError={() => setFailedSrc(src)}
              className="mx-auto block h-full w-auto max-w-full object-contain"
            />
          )}
        </div>

        {stack ? (
          <div className="flex items-center gap-2 border-t border-white/10 px-3 py-2.5">
            <button
              type="button"
              onClick={() => setSliceIndex(Math.max(0, safeSlice - 1))}
              disabled={safeSlice <= 0}
              aria-label="Previous preview slice"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-white/25 text-white hover:bg-white/10 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              <ChevronLeft size={15} aria-hidden />
            </button>
            <label className="min-w-0 flex-1">
              <span className="sr-only">Chest CT preview slice</span>
              <input
                type="range"
                min={0}
                max={stack.sliceCount - 1}
                value={safeSlice}
                onChange={(event) => setSliceIndex(Number(event.target.value))}
                aria-valuetext={`Slice ${safeSlice + 1} of ${stack.sliceCount}`}
                className="h-2 w-full cursor-pointer accent-teal"
              />
            </label>
            <button
              type="button"
              onClick={() => setSliceIndex(Math.min(stack.sliceCount - 1, safeSlice + 1))}
              disabled={safeSlice >= stack.sliceCount - 1}
              aria-label="Next preview slice"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-white/25 text-white hover:bg-white/10 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              <ChevronRight size={15} aria-hidden />
            </button>
            <span className="tnum w-[92px] shrink-0 text-right font-mono text-[11px] text-white/75">
              {safeSlice + 1} / {stack.sliceCount} slices
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 border-t border-white/10 px-3 py-2.5 text-[11px] text-white/65">
            <span>{image?.subtitle}</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.08em]">Static image</span>
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <p className="max-w-lg text-[11.5px] leading-relaxed text-muted">
          <span className="font-medium text-ink">{tabLabel}:</span> {stack ? stack.description : image?.description}
        </p>
        <Link
          href={href}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 text-[12.5px] font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          Open in reference gallery <ArrowUpRight size={12} aria-hidden />
        </Link>
      </div>
      <p className="mt-1 text-[10.5px] leading-relaxed text-faint">
        Real public image from Wikimedia Commons. Normal-anatomy teaching example, not a diagnosis and not medically reviewed.{" "}
        <Link href="/reference" className="font-medium text-accent hover:underline">
          All {TABS.length} reference examinations
        </Link>
      </p>
    </div>
  );
}
