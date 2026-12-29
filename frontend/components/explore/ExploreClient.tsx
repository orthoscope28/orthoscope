"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, CircleHelp, Info, X } from "lucide-react";
import { clsx } from "clsx";
import { AnnotatedXray } from "@/components/explore/AnnotatedXray";
import { ANNOTATION_STRUCTURE_COUNT, ANNOTATED_IMAGES, annotationForImage, annotationMethodLabel } from "@/lib/annotations";
import {
  COMPARE_PRESETS,
  EXPLORE_REGIONS,
  INTERACTIVE_IMAGE_IDS,
  defaultVolumeForRegion,
  exploreRegionById,
  exploreRegionForImage,
  exploreRegionForStack,
  exploreRegionForVolume,
  regionHasAnnotations,
  type ExploreRegion,
} from "@/lib/explore";
import { caseById } from "@/lib/cases";
import { COUNTS } from "@/lib/contentCounts";
import { referenceImageById, referenceStackById } from "@/lib/referenceImages";
import { volumeById, VOLUME_COUNT, VOLUME_LABEL_COUNT, VOLUME_MESH_COUNT } from "@/lib/volumes";
import { VolumeViewer } from "@/components/explore/VolumeViewer";
import { track, trackOnce } from "@/lib/analytics";
import { usePageView } from "@/lib/hooks";


function humanize(id: string): string {
  const s = id.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function defaultImageForRegion(region: ExploreRegion): string | null {
  return region.imageIds.find((id) => annotationForImage(id) !== null) ?? region.imageIds[0] ?? null;
}

function defaultView(region: ExploreRegion): { imageId: string | null; stackId: string | null; volumeId: string | null } {
  const imageId = defaultImageForRegion(region);
  if (imageId) return { imageId, stackId: null, volumeId: null };
  const volumeId = defaultVolumeForRegion(region);
  if (volumeId) return { imageId: null, stackId: null, volumeId };
  return { imageId: null, stackId: region.stackIds[0] ?? null, volumeId: null };
}

/* ------------------------------------------------------------- Stack viewer */

function StackExplorer({ stackId }: { stackId: string }) {
  const stack = referenceStackById(stackId);
  const stackComparePreset = stack
    ? COMPARE_PRESETS.find((p) => [p.left, p.right].some((side) => side.kind === "stack" && side.id === stack.id)) ?? null
    : null;
  const [slice, setSlice] = useState(0);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initRef = useRef<string | null>(null);

  useEffect(() => {
    if (!stack || initRef.current === stack.id) return;
    initRef.current = stack.id;
    setSlice(Math.floor(stack.sliceCount / 2));
  }, [stack]);

  const safe = stack ? Math.max(0, Math.min(slice, stack.sliceCount - 1)) : 0;
  const src = stack ? stack.slices[safe] : "";
  const region = stack ? exploreRegionForStack(stack.id) : null;
  const sliceCount = stack?.sliceCount ?? 0;

  useEffect(() => {
    if (!stack) return;
    for (const d of [-1, 1]) {
      const i = safe + d;
      if (i >= 0 && i < stack.sliceCount) {
        const preload = new Image();
        preload.src = stack.slices[i];
      }
    }
  }, [stack, safe]);

  useEffect(() => {
    setFailedSrc(null);
  }, [src]);

  if (!stack) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="min-w-0">
        <div className="overflow-hidden rounded-lg border border-line bg-[#070a0d] text-white">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-white/10 px-3 py-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7dd3c7]">
              {stack.modality} · {stack.region} · axial stack
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/55">
              Public reference · normal anatomy · {stack.license}
            </span>
          </div>
          <div className="flex h-[360px] items-center justify-center overflow-hidden bg-[#05080a] p-3 sm:h-[520px] xl:h-[600px]">
            {failedSrc === src ? (
              <p role="alert" className="px-6 text-center text-[12.5px] text-white/75">This slice could not be loaded. Try the slider again.</p>
            ) : (
              <img
                key={src}
                src={src}
                width={stack.width}
                height={stack.height}
                alt={`${stack.title}, axial slice ${safe + 1} of ${stack.sliceCount}. Public normal-anatomy reference, not medically reviewed.`}
                className="max-h-full max-w-full object-contain"
                draggable={false}
                onError={() => setFailedSrc(src)}
                onLoad={() => trackOnce("first-annotated-image-rendered", "first_image_rendered", "explore", { image: stack.id })}
              />
            )}
          </div>
          <div className="flex items-center gap-2 border-t border-white/10 bg-[#0a0f0e] px-3 py-2.5">
            <button type="button" onClick={() => setSlice(Math.max(0, safe - 1))} disabled={safe <= 0} aria-label="Previous slice" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-white/20 hover:bg-white/10 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]">
              <ChevronLeft size={16} aria-hidden />
            </button>
            <label className="min-w-0 flex-1">
              <span className="sr-only">CT slice number</span>
              <input
                type="range"
                min={0}
                max={stack.sliceCount - 1}
                value={safe}
                onChange={(e) => setSlice(Number(e.target.value))}
                aria-valuetext={`Slice ${safe + 1} of ${stack.sliceCount}`}
                className="h-2 w-full cursor-pointer accent-[#5eead4]"
              />
            </label>
            <button type="button" onClick={() => setSlice(Math.min(stack.sliceCount - 1, safe + 1))} disabled={safe >= stack.sliceCount - 1} aria-label="Next slice" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-white/20 hover:bg-white/10 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]">
              <ChevronRight size={16} aria-hidden />
            </button>
            <span className="tnum w-[96px] shrink-0 text-right font-mono text-[11px] text-white/75">
              {safe + 1} / {sliceCount} slices
            </span>
          </div>
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
          <span className="font-medium text-muted">{stack.author}</span> · {stack.license} ·{" "}
          <a href={stack.sourcePage} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-accent">source</a> · {stack.changes} {stack.note}
        </p>
      </div>
      <aside className="rounded-lg border border-line bg-surface p-4">
        <div className="eyebrow">CT slice stack</div>
        <h3 className="mt-1.5 font-display text-[20px] font-semibold leading-snug text-ink">{stack.title}</h3>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">{stack.description}</p>
        <div className="mt-3 border-t border-line pt-3">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">Structures visible in this stack</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {stack.structures.map((s) => (
              <span key={s} className="inline-flex min-h-8 items-center rounded-md border border-line bg-surface2 px-2.5 text-[12px] font-medium text-muted">
                {humanize(s)}
              </span>
            ))}
          </div>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
            No guided outlines are available on this CT stack yet. Move the slider or the arrow buttons to scroll through the cross-sections.
          </p>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-3 border-t border-line pt-2.5 text-[11.5px]">
          {stackComparePreset ? (
            <Link href={`/compare?preset=${stackComparePreset.id}`} className="inline-flex min-h-8 items-center gap-1 font-medium text-accent hover:underline">
              {stackComparePreset.shortTitle} <ArrowUpRight size={11} aria-hidden />
            </Link>
          ) : null}
          <Link href="/anatomy" className="inline-flex min-h-8 items-center gap-1 font-medium text-muted hover:text-accent hover:underline">
            Anatomy Explorer <ArrowUpRight size={11} aria-hidden />
          </Link>
        </div>
      </aside>
    </div>
  );
}

/* ---------------------------------------------------- Unannotated image view */

function PlainImageViewer({ imageId }: { imageId: string }) {
  const image = referenceImageById(imageId);
  const [failed, setFailed] = useState(false);
  if (!image) return null;
  const region = exploreRegionForImage(image.id);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="min-w-0">
        <div className="overflow-hidden rounded-lg border border-line bg-[#070a0d] text-white">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-white/10 px-3 py-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7dd3c7]">
              {image.modality} · {image.region} · {image.subtitle}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/55">
              Public reference · normal anatomy · {image.license}
            </span>
          </div>
          <div className="flex h-[360px] items-center justify-center overflow-hidden bg-[#05080a] p-3 sm:h-[520px] xl:h-[600px]">
            {failed ? (
              <p role="alert" className="px-6 text-center text-[12.5px] text-white/75">This image could not be loaded. Check your connection and try again.</p>
            ) : (
              <img
                src={image.file}
                width={image.width}
                height={image.height}
                alt={`${image.title} — ${image.subtitle}. ${image.modality} public reference image. ${image.description}`}
                className="max-h-full max-w-full object-contain"
                draggable={false}
                onError={() => setFailed(true)}
                onLoad={() => trackOnce("first-annotated-image-rendered", "first_image_rendered", "explore", { image: image.id })}
              />
            )}
          </div>
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
          <span className="font-medium text-muted">{image.author}</span> · {image.license} ·{" "}
          <a href={image.sourcePage} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-accent">source</a> · {image.changes}
        </p>
      </div>
      <aside className="rounded-lg border border-line bg-surface p-4">
        <div className="eyebrow">Reference image</div>
        <h3 className="mt-1.5 font-display text-[20px] font-semibold leading-snug text-ink">{image.title}</h3>
        <p className="mt-1 text-[12px] text-muted">{image.subtitle}</p>
        <p className="mt-2.5 text-[13px] leading-relaxed text-muted">{image.description}</p>
        <div className="mt-3 border-t border-line pt-3">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">Structures listed by the image source</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {image.structures.map((s) => (
              <span key={s} className="inline-flex min-h-8 items-center rounded-md border border-line bg-surface2 px-2.5 text-[12px] font-medium text-muted">
                {humanize(s)}
              </span>
            ))}
          </div>
          <p className="mt-2.5 flex items-start gap-1.5 rounded-md border border-warn/30 bg-warn-soft/60 px-2.5 py-2 text-[11.5px] leading-relaxed text-ink/85">
            <Info size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden />
            <span>Guided outlines are not available for this image yet. Only images with checked draft outlines show hover labels. We do not invent boundaries.</span>
          </p>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-3 border-t border-line pt-2.5 text-[11.5px]">
          {region ? (
            <Link
              href={(() => {
                const match = COMPARE_PRESETS.find((p) => p.regionName === region.name);
                return match ? `/compare?preset=${match.id}` : "/compare";
              })()}
              className="inline-flex min-h-8 items-center gap-1 font-medium text-accent hover:underline"
            >
              Compare views <ArrowUpRight size={11} aria-hidden />
            </Link>
          ) : null}
          <Link href="/anatomy" className="inline-flex min-h-8 items-center gap-1 font-medium text-muted hover:text-accent hover:underline">
            Anatomy Explorer <ArrowUpRight size={11} aria-hidden />
          </Link>
        </div>
      </aside>
    </div>
  );
}

/* ----------------------------------------------------------------- Explore */

interface InitialState {
  regionId: string;
  imageId: string | null;
  stackId: string | null;
  volumeId: string | null;
  structureId: string | null;
  tour: boolean;
}

function resolveInitial(params: URLSearchParams | null): InitialState {
  const regionParam = params?.get("region") ?? "";
  const imageParam = params?.get("image") ?? "";
  const stackParam = params?.get("stack") ?? "";
  const volumeParam = params?.get("volume") ?? "";
  const structureParam = params?.get("structure") ?? "";
  const tour = params?.get("tour") === "1";
  let region: ExploreRegion | null = null;
  if (tour) {
    return { regionId: "knee", imageId: "knee-ap", stackId: null, volumeId: null, structureId: null, tour: true };
  }
  if (imageParam) {
    const r = exploreRegionForImage(imageParam);
    if (r) {
      const annotated = annotationForImage(imageParam);
      return {
        regionId: r.id,
        imageId: imageParam,
        stackId: null,
        volumeId: null,
        structureId: structureParam && annotated?.structures.some((s) => s.id === structureParam) ? structureParam : null,
        tour: false,
      };
    }
  }
  if (volumeParam) {
    const vol = volumeById(volumeParam);
    // Keep the requested region when it lists this volume (for example the
    // torso CT under "Abdomen and pelvis"); otherwise use the volume's home region.
    const requested = regionParam ? exploreRegionById(regionParam) : null;
    const r = requested && requested.volumeIds.includes(volumeParam) ? requested : exploreRegionForVolume(volumeParam);
    if (r && vol) {
      const valid = structureParam && vol.structures.some((st) => String(st.id) === structureParam);
      return { regionId: r.id, imageId: null, stackId: null, volumeId: volumeParam, structureId: valid ? structureParam : null, tour: false };
    }
  }
  if (stackParam) {
    const r = exploreRegionForStack(stackParam);
    if (r) return { regionId: r.id, imageId: null, stackId: stackParam, volumeId: null, structureId: null, tour: false };
  }
  if (regionParam) region = exploreRegionById(regionParam);
  if (!region) region = exploreRegionById("knee") ?? EXPLORE_REGIONS[0];
  return { regionId: region.id, ...defaultView(region), structureId: null, tour: false };
}

export function ExploreClient() {
  const searchParams = useSearchParams();
  const [initial] = useState<InitialState>(() => resolveInitial(searchParams));
  const [regionId, setRegionId] = useState(initial.regionId);
  const [imageId, setImageId] = useState<string | null>(initial.imageId);
  const [stackId, setStackId] = useState<string | null>(initial.stackId);
  const [volumeId, setVolumeId] = useState<string | null>(initial.volumeId);
  const [structureId, setStructureId] = useState<string | null>(initial.structureId);
  const [tourStep, setTourStep] = useState<number | null>(initial.tour ? 0 : null);
  const tourFirstRef = useRef<string | null>(initial.structureId);
  const didMountRef = useRef(false);
  const lastQueryRef = useRef<string | null>(null);

  usePageView("explore");

  useEffect(() => {
    if (initial.tour) {
      track("onboarding_started", "explore", { entry: "homepage_tour" });
    }
  }, [initial.tour]);

  // Follow real URL changes (for example clicking "Explore" in the header while
  // a query string is active). Internal replaceState calls record their query
  // first, so they do not re-run this reset.
  useEffect(() => {
    const qs = searchParams?.toString() ?? "";
    if (!didMountRef.current) {
      didMountRef.current = true;
      lastQueryRef.current = qs;
      return;
    }
    if (qs === lastQueryRef.current) return;
    lastQueryRef.current = qs;
    const next = resolveInitial(searchParams);
    setRegionId(next.regionId);
    setImageId(next.imageId);
    setStackId(next.stackId);
    setVolumeId(next.volumeId);
    setStructureId(next.structureId);
    tourFirstRef.current = next.structureId;
    setTourStep(next.tour ? 0 : null);
    if (next.tour) track("onboarding_started", "explore", { entry: "homepage_tour" });
  }, [searchParams]);

  const region = useMemo(() => exploreRegionById(regionId) ?? EXPLORE_REGIONS[0], [regionId]);
  const annotated = imageId ? annotationForImage(imageId) : null;

  const syncUrl = useCallback((next: { regionId: string; imageId: string | null; stackId: string | null; volumeId?: string | null; structureId: string | null }) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("region", next.regionId);
      if (next.imageId) url.searchParams.set("image", next.imageId);
      else url.searchParams.delete("image");
      if (next.stackId) url.searchParams.set("stack", next.stackId);
      else url.searchParams.delete("stack");
      if (next.volumeId) url.searchParams.set("volume", next.volumeId);
      else url.searchParams.delete("volume");
      if (next.structureId) url.searchParams.set("structure", next.structureId);
      else url.searchParams.delete("structure");
      url.searchParams.delete("tour");
      lastQueryRef.current = url.searchParams.toString();
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* ignore */
    }
  }, []);

  const chooseRegion = (id: string) => {
    const r = exploreRegionById(id);
    if (!r) return;
    const next = defaultView(r);
    setRegionId(id);
    setImageId(next.imageId);
    setStackId(next.stackId);
    setVolumeId(next.volumeId);
    setStructureId(null);
    syncUrl({ regionId: id, ...next, structureId: null });
    track("view_changed", "explore", { view: "region", region: id });
  };

  const chooseImage = (id: string) => {
    setImageId(id);
    setStackId(null);
    setVolumeId(null);
    setStructureId(null);
    syncUrl({ regionId, imageId: id, stackId: null, volumeId: null, structureId: null });
    track("view_changed", "explore", { view: "image", image: id });
  };

  const chooseStack = (id: string) => {
    setImageId(null);
    setStackId(id);
    setVolumeId(null);
    setStructureId(null);
    syncUrl({ regionId, imageId: null, stackId: id, volumeId: null, structureId: null });
    track("view_changed", "explore", { view: "stack", stack: id });
  };

  const chooseVolume = (id: string) => {
    setImageId(null);
    setStackId(null);
    setVolumeId(id);
    setStructureId(null);
    syncUrl({ regionId, imageId: null, stackId: null, volumeId: id, structureId: null });
    track("view_changed", "explore", { view: "volume", volume: id });
  };

  const onStructureChange = useCallback(
    (s: { id: string } | null) => {
      const nextId = s ? s.id : null;
      setStructureId(nextId);
      syncUrl({ regionId, imageId, stackId, volumeId, structureId: nextId });
      if (!s) return;
      if (tourStep === 0) {
        tourFirstRef.current = s.id;
        setTourStep(1);
      } else if (tourStep === 1 && tourFirstRef.current && s.id !== tourFirstRef.current) {
        setTourStep(2);
      }
    },
    [imageId, regionId, stackId, syncUrl, tourStep, volumeId],
  );

  const startTour = () => {
    setRegionId("knee");
    setImageId("knee-ap");
    setStackId(null);
    setVolumeId(null);
    setStructureId(null);
    tourFirstRef.current = null;
    setTourStep(0);
    syncUrl({ regionId: "knee", imageId: "knee-ap", stackId: null, volumeId: null, structureId: null });
    track("onboarding_started", "explore", { entry: "explore_button" });
  };

  const finishTour = (completed: boolean) => {
    setTourStep(null);
    if (completed) track("onboarding_completed", "explore", { steps: 4 });
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("tour");
      lastQueryRef.current = url.searchParams.toString();
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* ignore */
    }
  };

  const comparePreset = COMPARE_PRESETS.find((p) => p.regionName === region.name);

  const tourSteps = [
    {
      title: "This is a real knee X-ray.",
      body: "Move your pointer over the bones (or tap one). The platform names the structure and outlines it. Draft outlines are marked as not medically reviewed.",
    },
    {
      title: "Lock a structure or move to the next one.",
      body: "Click to lock a bone, click it again to clear, or use the arrow keys. Switch on the magnifier for small structures, and use the chips under the scan at any time.",
    },
    {
      title: "Zoom in and look closer.",
      body: "Use the + button, pinch, or hold Ctrl and scroll to zoom. Drag to pan when zoomed in. Press 0 or Reset to go back to the full view.",
    },
    {
      title: "Test yourself.",
      body: "You have tried the core interaction. Finish the tour, or open today's five-question challenge on the Learn page.",
    },
  ];

  return (
    <div className="mx-auto max-w-[1180px]">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div className="max-w-2xl">
          <div className="eyebrow">Explore</div>
          <h1 className="mt-1.5 font-display text-[30px] font-semibold leading-[1.08] tracking-tight text-ink sm:text-[38px]">
            Pick a body part. See what you are looking at.
          </h1>
          <p className="mt-2.5 text-[14.5px] leading-relaxed text-muted">
            Real public X-rays, CT and MRI. Hover or tap to identify structures: {COUNTS.labelledImages} images carry draft annotations ({COUNTS.draftOutlines} outlines on {COUNTS.outlineImages} X-rays and {COUNTS.landmarkPoints} landmark points on {COUNTS.landmarkImages} images), and {VOLUME_COUNT} real volumes carry {VOLUME_LABEL_COUNT} dataset labels across three planes. Images without labels are shown as published, without invented boundaries.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={startTour} className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
            <CircleHelp size={14} aria-hidden /> Take a quick tour
          </button>
          <Link href="/compare" className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
            Compare views <ArrowRight size={13} aria-hidden />
          </Link>
        </div>
      </header>

      {/* Body region picker */}
      <section aria-label="Choose a body part" className="mt-6">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
          {EXPLORE_REGIONS.map((r) => {
            const active = r.id === region.id;
            const count = r.imageIds.length + r.stackIds.length + r.volumeIds.length + r.caseIds.length;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => chooseRegion(r.id)}
                aria-pressed={active}
                className={clsx(
                  "flex min-h-[58px] flex-col justify-center gap-0.5 rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                  active ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:border-line-strong",
                )}
              >
                <span className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight">
                  {r.name}
                  {regionHasAnnotations(r) ? (
                    <span className={clsx("inline-block h-1.5 w-1.5 rounded-full", active ? "bg-[#5eead4]" : "bg-teal")} title="Has interactive draft outlines" aria-label="Has interactive draft outlines" />
                  ) : null}
                </span>
                <span className={clsx("font-mono text-[9.5px] uppercase tracking-[0.08em]", active ? "text-bg/70" : "text-faint")}>
                  {count} {count === 1 ? "example" : "examples"} ·{" "}
                  {Array.from(
                    new Set([
                      ...r.imageIds.map((id) => referenceImageById(id)?.modality).filter(Boolean),
                      ...r.stackIds.map((id) => referenceStackById(id)?.modality).filter(Boolean),
                      ...r.volumeIds.map((id) => (volumeById(id) ? `${volumeById(id)!.modality} volume` : null)).filter(Boolean),
                      ...(r.caseIds.length ? ["case"] : []),
                    ]),
                  ).join(" + ")}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
          <span className="font-medium text-ink">{region.name}:</span> {region.blurb}
        </p>
      </section>

      {/* Image picker for the region */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Images for ${region.name}`}>
        {region.imageIds.map((id) => {
          const img = referenceImageById(id);
          if (!img) return null;
          const active = imageId === id;
          const hasLabels = annotationForImage(id) !== null;
          return (
            <button
              key={id}
              type="button"
              onClick={() => chooseImage(id)}
              aria-pressed={active}
              className={clsx(
                "inline-flex min-h-10 items-center gap-2 rounded-md border px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                active ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              <span className={clsx("font-mono text-[9.5px] uppercase tracking-[0.08em]", active ? "text-muted" : "text-faint")}>{img.modality}</span>
              {img.title} · {img.subtitle}
              {hasLabels ? <span className="inline-block h-1.5 w-1.5 rounded-full bg-teal" aria-label="Interactive draft outlines" /> : null}
            </button>
          );
        })}
        {region.volumeIds.map((id) => {
          const vol = volumeById(id);
          if (!vol) return null;
          const active = volumeId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => chooseVolume(id)}
              aria-pressed={active}
              className={clsx(
                "inline-flex min-h-10 items-center gap-2 rounded-md border px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                active ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              <span className={clsx("font-mono text-[9.5px] uppercase tracking-[0.08em]", active ? "text-muted" : "text-faint")}>{vol.modality}</span>
              {vol.shortTitle} · {vol.structures.length} labels · 3 planes
            </button>
          );
        })}
        {region.stackIds.map((id) => {
          const stack = referenceStackById(id);
          if (!stack) return null;
          const active = stackId === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => chooseStack(id)}
              aria-pressed={active}
              className={clsx(
                "inline-flex min-h-10 items-center gap-2 rounded-md border px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                active ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
              )}
            >
              <span className={clsx("font-mono text-[9.5px] uppercase tracking-[0.08em]", active ? "text-muted" : "text-faint")}>{stack.modality}</span>
              {stack.title} · {stack.sliceCount}-slice stack
            </button>
          );
        })}
      </div>

      {region.caseIds.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Documented cases for ${region.name}`}>
          <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.1em] text-faint">Documented cases (not normal anatomy):</span>
          {region.caseIds.map((id) => {
            const item = caseById(id);
            if (!item) return null;
            return (
              <Link
                key={id}
                href={`/cases#${id}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-warn/40 bg-warn-soft/50 px-2.5 text-[12px] font-medium text-ink hover:border-warn focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                {item.shortTitle}
                <ArrowUpRight size={11} aria-hidden />
              </Link>
            );
          })}
        </div>
      ) : null}

      {/* Viewer */}
      <section aria-label="Image viewer" className="mt-4">
        {annotated && imageId ? (
          <AnnotatedXray
            key={imageId}
            imageId={imageId}
            surface="explore"
            variant="full"
            initialStructureId={structureId}
            onStructureChange={onStructureChange}
            heightClass="h-[380px] sm:h-[540px] xl:h-[600px]"
          />
        ) : volumeId ? (
          <VolumeViewer key={volumeId} volumeId={volumeId} initialStructureId={structureId} onStructureChange={(id) => onStructureChange(id ? { id } : null)} />
        ) : stackId ? (
          <StackExplorer stackId={stackId} />
        ) : imageId ? (
          <PlainImageViewer imageId={imageId} />
        ) : (
          <div className="rounded-lg border border-line bg-surface p-5">
            <div className="eyebrow">{region.name}</div>
            <h2 className="mt-1.5 font-display text-[20px] font-semibold text-ink">
              {region.caseIds.length > 0 ? "A documented case is the viewable example for this region" : "No viewable example yet"}
            </h2>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">{region.blurb}</p>
            {region.caseIds.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {region.caseIds.map((id) => {
                  const item = caseById(id);
                  if (!item) return null;
                  return (
                    <Link key={id} href={`/cases#${id}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                      Open the case: {item.title} <ArrowUpRight size={12} aria-hidden />
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* Below viewer */}
      <section className="mt-8 grid gap-6 border-t border-line pt-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <h2 className="font-display text-[19px] font-semibold text-ink">About these outlines</h2>
          <ul className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
            <li>• {ANNOTATED_IMAGES.length} X-rays carry {ANNOTATION_STRUCTURE_COUNT} draft outlines in total. Each outline is marked <span className="font-medium text-ink">not medically reviewed</span>.</li>
            <li>• {VOLUME_COUNT} real volumes carry {VOLUME_LABEL_COUNT} labels from the source dataset&apos;s automatic segmentation (CT: {volumeById("ct-torso")?.structures.length ?? 0} structures; MRI: {volumeById("mri-spine")?.structures.length ?? 0} structures), plus {VOLUME_MESH_COUNT} simplified 3D surfaces derived from the CT labels. They are unreviewed dataset output, not expert annotations.</li>
            <li>• Methods used: {Array.from(new Set(ANNOTATED_IMAGES.map((i) => annotationMethodLabel(i.annotationMethod)))).join("; ")}.</li>
            <li>• Dashed outlines mark a structure that overlaps another on that view (for example the patella over the femur on the knee AP view).</li>
            <li>• Adjacent unlabeled images and CT stacks stay available without outlines. No boundaries are invented for them.</li>
            <li>• Spotted a label that looks wrong? Tell us on the <Link href={`/feedback?from=explore${imageId ? `&image=${encodeURIComponent(imageId)}` : volumeId ? `&volume=${encodeURIComponent(volumeId)}` : stackId ? `&stack=${encodeURIComponent(stackId)}` : ""}${structureId ? `&structure=${encodeURIComponent(structureId)}` : ""}`} className="font-medium text-accent hover:underline">feedback page</Link> and name the image and structure.</li>
          </ul>
        </div>
        <div>
          <h2 className="font-display text-[19px] font-semibold text-ink">Keep exploring</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {region && comparePreset ? (
              <Link href={`/compare?preset=${comparePreset.id}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                Compare {region.name} views <ArrowRight size={13} aria-hidden />
              </Link>
            ) : null}
            <Link href="/learn#daily-challenge" className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
              Daily anatomy challenge <ArrowRight size={13} aria-hidden />
            </Link>
            <Link href="/cases" className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 text-[12.5px] font-medium text-muted hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
              Documented cases <ArrowUpRight size={13} aria-hidden />
            </Link>
            <Link href="/reference" className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 text-[12.5px] font-medium text-muted hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
              Full reference gallery <ArrowUpRight size={13} aria-hidden />
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
            {EXPLORE_REGIONS.filter((r) => r.id !== region.id)
              .slice(0, 5)
              .map((r) => (
                <button key={r.id} type="button" onClick={() => chooseRegion(r.id)} className="inline-flex min-h-8 items-center gap-1 font-medium text-accent hover:underline">
                  {r.name} <ArrowRight size={11} aria-hidden />
                </button>
              ))}
          </div>
        </div>
      </section>

      {/* Quick tour overlay */}
      {tourStep !== null ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-center p-3 sm:p-5" role="dialog" aria-modal="false" aria-label="Quick tour">
          <div className="pointer-events-auto w-full max-w-[560px] rounded-lg border border-teal/50 bg-surface p-4 shadow-2xl sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">
                Quick tour · step {tourStep + 1} of {tourSteps.length}
              </span>
              <button type="button" onClick={() => finishTour(false)} className="inline-flex min-h-8 items-center gap-1 text-[12px] font-medium text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                Skip tour <X size={13} aria-hidden />
              </button>
            </div>
            <h2 className="mt-2 font-display text-[20px] font-semibold leading-snug text-ink">{tourSteps[tourStep].title}</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{tourSteps[tourStep].body}</p>
            {tourStep <= 1 ? (
              <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-teal-soft px-2.5 py-1.5 text-[11.5px] font-medium text-ink">
                <Check size={12} className="text-teal" aria-hidden /> Select a bone on the scan to continue automatically.
              </p>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5" aria-hidden>
                {tourSteps.map((_, i) => (
                  <span key={i} className={clsx("inline-block h-1.5 rounded-full transition-all", i === tourStep ? "w-5 bg-teal" : "w-1.5 bg-line-strong")} />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => finishTour(false)} className="inline-flex min-h-9 items-center rounded-md px-3 text-[12.5px] font-medium text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                  End tour
                </button>
                {tourStep < tourSteps.length - 1 ? (
                  <button type="button" onClick={() => setTourStep((s) => Math.min(tourSteps.length - 1, (s ?? 0) + 1))} className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-ink px-4 text-[12.5px] font-semibold text-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                    Next <ArrowRight size={13} aria-hidden />
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={() => finishTour(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-4 text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                      Finish tour
                    </button>
                    <Link href="/learn#daily-challenge" onClick={() => finishTour(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-ink px-4 text-[12.5px] font-semibold text-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                      Open the daily challenge <ArrowRight size={13} aria-hidden />
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* hidden link used by the tour for keyboard users */}
      <p className="mt-6 text-[11px] text-faint">
        <ArrowLeft size={10} className="mr-1 inline" aria-hidden />
        <Link href="/" className="hover:text-accent hover:underline">Back to home</Link>
        <span className="mx-2">·</span>
        <button type="button" onClick={startTour} className="hover:text-accent hover:underline">Restart the quick tour</button>
      </p>
    </div>
  );
}
