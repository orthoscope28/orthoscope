"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Link2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { clsx } from "clsx";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { Callout } from "@/components/ui/Callout";
import { educationFor } from "@/lib/anatomyEducation";
import { usePageView } from "@/lib/hooks";
import { track, trackOnce } from "@/lib/analytics";
import {
  REFERENCE_IMAGES,
  REFERENCE_IMAGES_NOTE,
  REFERENCE_REGIONS,
  REFERENCE_SELECTION_COUNT,
  REFERENCE_STACKS,
  isPublicDomainLicense,
  licenseTextHref,
  referenceCitation,
  referenceImageById,
  referenceLicenseLabel,
  referenceStackById,
  type AnyReferenceItem,
} from "@/lib/referenceImages";

type Selection = { kind: "stack"; id: string } | { kind: "image"; id: string };

const DEFAULT_SELECTION: Selection = {
  kind: "stack",
  id: REFERENCE_STACKS[0]?.id ?? "chest-ct",
};
const BOOKMARK_KEY = "orthoscope-reference-bookmarks-v1";
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

function selectionKey(selection: Selection): string {
  return `${selection.kind}:${selection.id}`;
}

function structureLabel(id: string): string {
  const common = educationFor(id)?.common_name;
  if (common) return common;
  return id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function loadBookmarks(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BOOKMARK_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === "string").slice(0, 100);
  } catch {
    return [];
  }
}

function BrowserItems({
  search,
  modality,
  savedOnly,
  bookmarks,
  selection,
  onChoose,
}: {
  search: string;
  modality: string;
  savedOnly: boolean;
  bookmarks: Set<string>;
  selection: Selection;
  onChoose: (next: Selection) => void;
}) {
  const needle = search.trim().toLowerCase();
  const matches = (item: AnyReferenceItem, itemModality: string) => {
    if (savedOnly && !bookmarks.has(selectionKey({ kind: "stack" as const, id: item.id })) && !bookmarks.has(selectionKey({ kind: "image" as const, id: item.id }))) {
      return false;
    }
    if (modality !== "all" && modality !== itemModality) return false;
    if (!needle) return true;
    return `${item.title} ${item.subtitle} ${item.region} ${itemModality} ${item.description}`.toLowerCase().includes(needle);
  };

  const stacks = REFERENCE_STACKS.filter((stack) => matches(stack, "CT"));
  const images = REFERENCE_IMAGES.filter((image) => matches(image, image.modality));
  const totalShown = stacks.length + images.length;

  if (totalShown === 0) {
    return (
      <div className="px-3 py-5 text-[12.5px] leading-relaxed text-muted">
        No reference images match these filters. Clear the search or choose <span className="font-medium text-ink">All modalities</span>.
      </div>
    );
  }

  return (
    <>
      {stacks.length > 0 && (
        <div className="border-b border-line px-3 py-3">
          <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">CT slice stacks</div>
          <ul className="space-y-1">
            {stacks.map((stack) => {
              const pressed = selection.kind === "stack" && selection.id === stack.id;
              const key = selectionKey({ kind: "stack", id: stack.id });
              return (
                <li key={stack.id}>
                  <button
                    type="button"
                    onClick={() => onChoose({ kind: "stack", id: stack.id })}
                    aria-pressed={pressed}
                    className={clsx(
                      "min-h-11 w-full rounded border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                      pressed ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface2/60",
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold leading-snug">{stack.title}</span>
                      <span className="flex shrink-0 items-center gap-1">
                        {bookmarks.has(key) && <BookmarkCheck size={12} className="text-teal" aria-hidden />}
                        <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.04em] text-teal">
                          {stack.modality}
                        </span>
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                      {stack.subtitle} · {stack.sliceCount} slices
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {REFERENCE_REGIONS.map((region) => {
        const items = images.filter((image) => image.region === region);
        if (items.length === 0) return null;
        return (
          <div key={region} className="border-b border-line px-3 py-3 last:border-b-0">
            <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">{region}</div>
            <ul className="space-y-1">
              {items.map((image) => {
                const pressed = selection.kind === "image" && selection.id === image.id;
                const key = selectionKey({ kind: "image", id: image.id });
                return (
                  <li key={image.id}>
                    <button
                      type="button"
                      onClick={() => onChoose({ kind: "image", id: image.id })}
                      aria-pressed={pressed}
                      className={clsx(
                        "min-h-11 w-full rounded border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                        pressed ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface2/60",
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-semibold leading-snug">{image.title}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          {bookmarks.has(key) && <BookmarkCheck size={12} className="text-teal" aria-hidden />}
                          <span
                            className={clsx(
                              "rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.04em]",
                              image.modality === "MRI" ? "border-warn/60 bg-warn/10 text-ink" : "border-line bg-surface text-teal",
                            )}
                          >
                            {image.modality}
                          </span>
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-muted">{image.subtitle}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}

export default function ReferenceImagesPage() {
  usePageView("reference");
  const [selection, setSelection] = useState<Selection>(DEFAULT_SELECTION);
  const [slice, setSlice] = useState(0);
  const [urlReady, setUrlReady] = useState(false);
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserSearch, setBrowserSearch] = useState("");
  const [modalityFilter, setModalityFilter] = useState("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [imageError, setImageError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const viewerRef = useRef<HTMLDivElement>(null);
  const imageWrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);

  // Deep links from Anatomy Explorer and shared links:
  // /reference?image=... or /reference?stack=...&slice=12 (1-based slice).
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const stackId = params.get("stack");
      const imageId = params.get("image");
      const requestedSlice = Number(params.get("slice") || "1");
      const next: Selection | null =
        stackId && referenceStackById(stackId)
          ? { kind: "stack", id: stackId }
          : imageId && referenceImageById(imageId)
            ? { kind: "image", id: imageId }
            : null;
      if (next) {
        setSelection(next);
        const stack = next.kind === "stack" ? referenceStackById(next.id) : undefined;
        if (stack && Number.isFinite(requestedSlice)) {
          setSlice(clamp(Math.round(requestedSlice) - 1, 0, stack.sliceCount - 1));
        }
      }
    } catch {
      /* URLSearchParams unavailable */
    }
    setUrlReady(true);
  }, []);

  // Desktop shows the browser open; phones start with it collapsed so the image
  // appears directly after the compact heading.
  useEffect(() => {
    try {
      if (window.matchMedia("(min-width: 1024px)").matches) setBrowserOpen(true);
    } catch {
      /* matchMedia unavailable */
    }
    setBookmarks(new Set(loadBookmarks()));
  }, []);

  const selectedStack = selection.kind === "stack" ? referenceStackById(selection.id) : undefined;
  const selectedImage = selection.kind === "image" ? referenceImageById(selection.id) : undefined;
  const active = selectedStack ?? selectedImage ?? null;
  const activeSliceIndex = selectedStack ? clamp(slice, 0, selectedStack.sliceCount - 1) : 0;
  const activeSlice = selectedStack ? selectedStack.slices[activeSliceIndex] : null;
  const activeSrc = selectedStack ? activeSlice : selectedImage?.file ?? null;
  // A retry adds a query key so the browser requests the file again instead of
  // reusing a failed in-memory image entry.
  const displaySrc = activeSrc && retryKey > 0 ? `${activeSrc}${activeSrc.includes("?") ? "&" : "?"}retry=${retryKey}` : activeSrc;
  const activeKey = selectionKey(selection);
  const activeIsSaved = bookmarks.has(activeKey);
  const activeCitation = active ? referenceCitation(active) : "";
  const activeLicenseUrl = active ? active.licenseUrl : "";
  const licenseHref = activeLicenseUrl ? licenseTextHref(activeLicenseUrl) : "#";
  const licenseIsExternal = licenseHref.startsWith("http");

  const onChoose = useCallback((next: Selection) => {
    setSelection(next);
    setSlice(0);
    setStatusMessage("");
    trackOnce("first_ref_selection", "view_changed", "reference", { change: "selection" });
    try {
      if (window.matchMedia("(max-width: 1023px)").matches) {
        setBrowserOpen(false);
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.setTimeout(() => viewerRef.current?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" }), 60);
      }
    } catch {
      /* matchMedia unavailable */
    }
  }, []);

  // Keep a shareable link with the selected image or stack and its slice.
  useEffect(() => {
    if (!urlReady) return;
    try {
      const url = new URL(window.location.href);
      url.search = "";
      url.searchParams.set(selection.kind, selection.id);
      if (selection.kind === "stack" && selectedStack) {
        url.searchParams.set("slice", String(activeSliceIndex + 1));
      }
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* history unavailable in some embedded views */
    }
  }, [selection, activeSliceIndex, selectedStack, urlReady]);

  // Reset the viewer when a different image or stack opens; keep zoom while
  // stepping through slices of the same stack.
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setImageError(false);
    setStatusMessage("");
  }, [selection.kind, selection.id]);

  useEffect(() => {
    setImageError(false);
    setRetryKey(0);
  }, [activeSrc]);

  // Preload nearby CT slices to reduce flicker while stepping or scrubbing.
  useEffect(() => {
    if (!selectedStack) return;
    for (const delta of [-2, -1, 1, 2]) {
      const idx = activeSliceIndex + delta;
      if (idx >= 0 && idx < selectedStack.sliceCount) {
        const preload = new Image();
        preload.decoding = "async";
        preload.src = selectedStack.slices[idx];
      }
    }
  }, [selectedStack, activeSliceIndex]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement) && document.fullscreenElement === viewerRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Escape clears zoom first; it never closes the page.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || zoom === 1) return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      setZoom(1);
      setPan({ x: 0, y: 0 });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoom]);

  const announce = (message: string) => {
    setStatusMessage(message);
    window.setTimeout(() => setStatusMessage((current) => (current === message ? "" : current)), 2600);
  };

  const shareUrl = () => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams();
    params.set(selection.kind, selection.id);
    if (selectedStack) params.set("slice", String(activeSliceIndex + 1));
    return `${base}?${params.toString()}`;
  };

  const copyText = async (text: string, okMessage: string, failMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      announce(okMessage);
      return true;
    } catch {
      try {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.left = "-9999px";
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(area);
        if (ok) {
          announce(okMessage);
          return true;
        }
      } catch {
        /* fall through */
      }
      announce(failMessage);
      return false;
    }
  };

  const toggleBookmark = () => {
    if (!active) return;
    setBookmarks((prev) => {
      const next = new Set(prev);
      if (next.has(activeKey)) next.delete(activeKey);
      else next.add(activeKey);
      try {
        window.localStorage.setItem(BOOKMARK_KEY, JSON.stringify(Array.from(next)));
      } catch {
        /* storage unavailable; the toggle still works for this view */
      }
      return next;
    });
    track("view_changed", "reference", { change: activeIsSaved ? "unsave" : "save" });
  };

  const setSliceByUser = (next: number) => {
    if (!selectedStack) return;
    const clamped = clamp(Math.round(next), 0, selectedStack.sliceCount - 1);
    if (clamped === activeSliceIndex) return;
    setSlice(clamped);
    trackOnce("first_ref_slice", "view_changed", "reference", { change: "slice" });
  };

  const applyZoom = (next: number) => {
    const clamped = clamp(next, MIN_ZOOM, MAX_ZOOM);
    setZoom(clamped);
    if (clamped === 1) setPan({ x: 0, y: 0 });
    if (clamped !== zoom) trackOnce("first_ref_zoom", "view_changed", "reference", { change: "zoom" });
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setStatusMessage("");
  };

  const toggleFullscreen = async () => {
    const el = viewerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (el.requestFullscreen) await el.requestFullscreen();
    } catch {
      announce("Full screen is not available in this browser.");
    }
  };

  const onViewerKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      if (selectedStack) {
        event.preventDefault();
        setSliceByUser(activeSliceIndex - 1);
      }
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      if (selectedStack) {
        event.preventDefault();
        setSliceByUser(activeSliceIndex + 1);
      }
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      applyZoom(Math.round((zoom + 0.25) * 100) / 100);
    } else if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      applyZoom(Math.round((zoom - 0.25) * 100) / 100);
    } else if (event.key === "0") {
      event.preventDefault();
      resetView();
    } else if (event.key === "f" || event.key === "F") {
      event.preventDefault();
      void toggleFullscreen();
    }
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    // Never capture pointer gestures that start on an interactive control
    // (for example the Retry button in the image fallback), or its click is lost.
    const toolbarTarget = event.target as HTMLElement | null;
    if (toolbarTarget?.closest("button, a, input, label, select, summary")) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture not supported */
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || zoom <= 1) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    setPan({ x: drag.panX + dx, y: drag.panY + dy });
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.pointerId !== event.pointerId) return;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    if (zoom === 1 && selectedStack) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.abs(dx) >= 40 && Math.abs(dy) < 60) {
        setSliceByUser(activeSliceIndex + (dx < 0 ? 1 : -1));
      }
    }
  };

  const imageAlt = selectedStack
    ? `${selectedStack.title}, axial slice ${activeSliceIndex + 1} of ${selectedStack.sliceCount}. ${selectedStack.license}. Public normal-anatomy reference, not medically reviewed.`
    : active
      ? `${active.title} — ${active.subtitle}. ${(active as AnyReferenceItem).modality} reference image, ${active.license}. Public normal-anatomy reference, not medically reviewed.`
      : "Reference image";

  return (
    <div className="mx-auto max-w-[1240px] space-y-3 sm:space-y-5">
      <PageHeader
        eyebrow="Explore medical imaging · public reference gallery"
        title="Real X-rays, CT and MRI of normal anatomy"
        subtitle={
          <>
            <span className="sm:hidden">{`${REFERENCE_IMAGES.length} public images and ${REFERENCE_STACKS.length} CT stacks. Normal-anatomy examples; not medically reviewed.`}</span>
            <span className="hidden sm:inline">{`${REFERENCE_IMAGES.length} public single images (${REFERENCE_IMAGES.filter((i) => i.modality === "X-ray").length} X-rays, ${REFERENCE_IMAGES.filter((i) => i.modality === "MRI").length} MRI slices and ${REFERENCE_IMAGES.filter((i) => i.modality === "CT").length} CT slices) and ${REFERENCE_STACKS.length} scrollable CT slice stacks from Wikimedia Commons. Normal-anatomy examples, separate from the simulated model exercise. Every image shows its source and license.`}</span>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Browser: collapsible on phones, open on desktop; the image comes next. */}
        <aside className="order-1 min-w-0 lg:order-1 lg:col-span-4 xl:col-span-3" aria-label="Browse reference images">
          <Panel padded={false}>
            <details
              open={browserOpen}
              onToggle={(event) => setBrowserOpen(event.currentTarget.open)}
              className="group"
            >
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 border-b border-line px-3.5 py-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="block font-display text-[15px] font-semibold text-ink">Browse {REFERENCE_SELECTION_COUNT} selections</span>
                  <span className="block text-[11.5px] text-muted">CT stacks, X-rays and MRI slices</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {activeIsSaved && <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-teal">Saved</span>}
                  <span className="text-[11px] font-medium text-muted group-open:hidden">Open</span>
                  <span className="hidden text-[11px] font-medium text-muted group-open:inline">Hide</span>
                </span>
              </summary>

              <div className="space-y-2 border-b border-line px-3 py-3">
                <label className="relative block">
                  <span className="sr-only">Filter reference images by region, modality or title</span>
                  <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
                  <input
                    type="search"
                    value={browserSearch}
                    onChange={(event) => setBrowserSearch(event.target.value)}
                    placeholder="Filter by region, view or modality"
                    className="h-10 w-full rounded border border-line bg-surface pl-8 pr-8 text-[12.5px] text-ink placeholder:text-faint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                  />
                  {browserSearch && (
                    <button
                      type="button"
                      onClick={() => setBrowserSearch("")}
                      aria-label="Clear reference filter"
                      className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-muted hover:bg-surface2 hover:text-ink"
                    >
                      <X size={13} aria-hidden />
                    </button>
                  )}
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: "all", label: "All" },
                    { id: "CT", label: "CT" },
                    { id: "X-ray", label: "X-ray" },
                    { id: "MRI", label: "MRI" },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setModalityFilter(item.id)}
                      aria-pressed={modalityFilter === item.id}
                      className={clsx(
                        "min-h-9 rounded border px-2.5 text-[11.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                        modalityFilter === item.id ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSavedOnly((value) => !value)}
                    aria-pressed={savedOnly}
                    className={clsx(
                      "ml-auto inline-flex min-h-9 items-center gap-1 rounded border px-2.5 text-[11.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                      savedOnly ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    <Bookmark size={12} aria-hidden /> Saved{bookmarks.size > 0 ? ` (${bookmarks.size})` : ""}
                  </button>
                </div>
              </div>

              <div className="scroll-thin max-h-[min(62vh,680px)] overflow-y-auto">
                <BrowserItems
                  search={browserSearch}
                  modality={modalityFilter}
                  savedOnly={savedOnly}
                  bookmarks={bookmarks}
                  selection={selection}
                  onChoose={onChoose}
                />
              </div>
            </details>
          </Panel>
        </aside>

        {/* Viewer and details */}
        <div className="order-2 min-w-0 lg:col-span-8 xl:col-span-9">
          <div className="overflow-hidden rounded-md border border-line bg-surface">
            {active ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-line px-3 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-faint">
                      <span className="rounded border border-teal/60 bg-teal-soft px-1.5 py-0.5 text-ink">
                        {selectedStack ? "CT stack" : selectedImage?.modality}
                      </span>
                      <span>{active.region}</span>
                      <span aria-hidden>·</span>
                      <span>Public reference</span>
                      <span className="sm:hidden" aria-hidden>·</span>
                      <span className="sm:hidden">{referenceLicenseLabel(active)}</span>
                    </div>
                    <h2 className="mt-1.5 font-display text-[24px] leading-tight text-ink">{active.title}</h2>
                    <p className="mt-0.5 text-[13px] text-muted">{active.subtitle}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="hidden rounded border border-line bg-surface2/60 px-2.5 py-2 text-right text-[11px] leading-snug text-muted sm:block">
                      <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-faint">License</div>
                      <div className="font-medium text-ink">{referenceLicenseLabel(active)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={toggleBookmark}
                      aria-pressed={activeIsSaved}
                      aria-label={activeIsSaved ? "Remove saved reference" : "Save this reference"}
                      className={clsx(
                        "inline-flex min-h-10 items-center gap-1.5 rounded border px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                        activeIsSaved ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                      )}
                    >
                      {activeIsSaved ? <BookmarkCheck size={14} aria-hidden /> : <Bookmark size={14} aria-hidden />}
                      {activeIsSaved ? "Saved" : "Save"}
                    </button>
                  </div>
                </div>

                <div ref={viewerRef} className="reference-viewer scroll-mt-16 bg-[#06090c] px-3 py-3 text-white sm:px-5 sm:py-4">
                  <div className="mb-2 hidden flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10.5px] sm:flex">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono uppercase tracking-[0.08em] text-white/70">
                      <span>{selectedStack ? "Sampled axial stack" : active.subtitle}</span>
                      <span aria-hidden>·</span>
                      <span>Zoom is view-only; no windowing or measurements</span>
                    </div>
                    <span className="font-mono text-white/60">{Math.round(zoom * 100)}%</span>
                  </div>

                  <div className="relative mx-auto w-full max-w-[760px]">
                    <div
                      ref={imageWrapRef}
                      tabIndex={0}
                      role="group"
                      aria-label={`Interactive image viewer. Zoom is view-only; no windowing or measurements. Use Left and Right arrow keys for slices, plus and minus to zoom, 0 to reset, and F for full screen.`}
                      onKeyDown={onViewerKeyDown}
                      onPointerDown={onPointerDown}
                      onPointerMove={onPointerMove}
                      onPointerUp={onPointerUp}
                      onPointerCancel={onPointerUp}
                      className={clsx(
                        "relative flex min-h-[220px] touch-pan-y select-none items-center justify-center overflow-hidden rounded-sm bg-black outline-none focus-visible:ring-2 focus-visible:ring-teal sm:min-h-[320px]",
                        zoom > 1 && "cursor-grab active:cursor-grabbing",
                      )}
                      style={{ touchAction: zoom > 1 ? "none" : "pan-y" }}
                    >
                      {displaySrc && !imageError ? (
                        <img
                          key={`${activeKey}:${displaySrc}:${retryKey}`}
                          src={displaySrc}
                          width={selectedStack ? selectedStack.width : selectedImage?.width}
                          height={selectedStack ? selectedStack.height : selectedImage?.height}
                          alt={imageAlt}
                          draggable={false}
                          decoding="async"
                          fetchPriority={active ? "high" : "auto"}
                          onError={() => setImageError(true)}
                          onLoad={() => {
                            setImageError(false);
                            trackOnce(`ref-rendered-${activeKey}`, "image_rendered", "reference", {
                              modality: selectedStack ? "CT" : selectedImage?.modality ?? "image",
                              region: active.region,
                            });
                          }}
                          className="mx-auto block h-auto max-h-[64vh] w-auto max-w-full object-contain"
                          style={{
                            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                            transition: dragRef.current ? "none" : "transform 120ms ease-out",
                          }}
                        />
                      ) : (
                        <div role="alert" className="flex max-w-md flex-col items-center gap-2.5 px-5 py-10 text-center text-[12.5px] leading-relaxed text-white/80">
                          <span className="font-medium text-white">This image could not be loaded.</span>
                          <span>The file may be unavailable or your connection may have dropped. Check your connection, then retry.</span>
                          <button
                            type="button"
                            onClick={() => {
                              setImageError(false);
                              setRetryKey((k) => k + 1);
                            }}
                            className="inline-flex min-h-9 items-center rounded border border-white/30 px-3 text-[12px] font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                          >
                            Retry image
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {selectedStack ? (
                    <div className="mx-auto mt-3 flex max-w-[760px] flex-wrap items-center gap-2 sm:flex-nowrap">
                      <button
                        type="button"
                        onClick={() => setSliceByUser(activeSliceIndex - 1)}
                        disabled={activeSliceIndex <= 0}
                        aria-label="Previous slice"
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-white/25 text-white hover:bg-white/10 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                      >
                        <ChevronLeft size={16} aria-hidden />
                      </button>
                      <label className="min-w-0 flex-1">
                        <span className="sr-only">CT slice</span>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, selectedStack.sliceCount - 1)}
                          value={activeSliceIndex}
                          onChange={(event) => setSliceByUser(Number(event.target.value))}
                          aria-valuetext={`Slice ${activeSliceIndex + 1} of ${selectedStack.sliceCount}`}
                          className="h-2 w-full cursor-pointer accent-teal"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setSliceByUser(activeSliceIndex + 1)}
                        disabled={activeSliceIndex >= selectedStack.sliceCount - 1}
                        aria-label="Next slice"
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border border-white/25 text-white hover:bg-white/10 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                      >
                        <ChevronRight size={16} aria-hidden />
                      </button>
                      <span className="tnum w-full shrink-0 text-center font-mono text-[11px] text-white/80 sm:w-auto sm:text-right">
                        Slice {activeSliceIndex + 1} / {selectedStack.sliceCount} · Axial
                      </span>
                    </div>
                  ) : (
                    <p className="mx-auto mt-3 max-w-[760px] text-center text-[11px] leading-relaxed text-white/60">
                      Swipe or use the arrow keys to move through a stack. Pinch or use + and − to zoom this single image; drag to pan while zoomed.
                    </p>
                  )}

                  <div className="mx-auto mt-3 flex max-w-[760px] flex-wrap items-center gap-1.5">
                    <div className="inline-flex items-center rounded border border-white/20">
                      <button
                        type="button"
                        onClick={() => applyZoom(zoom - 0.25)}
                        disabled={zoom <= MIN_ZOOM}
                        aria-label="Zoom out"
                        title="Zoom out (−)"
                        className="inline-flex h-10 w-10 items-center justify-center text-white hover:bg-white/10 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                      >
                        <Minus size={15} aria-hidden />
                      </button>
                      <span className="tnum w-12 text-center font-mono text-[11px] text-white/80" aria-live="polite">
                        {Math.round(zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => applyZoom(zoom + 0.25)}
                        disabled={zoom >= MAX_ZOOM}
                        aria-label="Zoom in"
                        title="Zoom in (+)"
                        className="inline-flex h-10 w-10 items-center justify-center text-white hover:bg-white/10 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                      >
                        <Plus size={15} aria-hidden />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={resetView}
                      disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
                      className="inline-flex h-10 items-center gap-1.5 rounded border border-white/20 px-2.5 text-[11.5px] font-medium text-white hover:bg-white/10 disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                    >
                      <RotateCcw size={13} aria-hidden /> Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      aria-pressed={isFullscreen}
                      className="inline-flex h-10 items-center gap-1.5 rounded border border-white/20 px-2.5 text-[11.5px] font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                    >
                      {isFullscreen ? <Minimize2 size={13} aria-hidden /> : <Maximize2 size={13} aria-hidden />}
                      {isFullscreen ? "Exit full screen" : "Full screen"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyText(shareUrl(), "Link copied. It opens this image and slice.", "Could not copy the link. Copy it from the address bar.")}
                      className="inline-flex h-10 items-center gap-1.5 rounded border border-white/20 px-2.5 text-[11.5px] font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                    >
                      <Link2 size={13} aria-hidden /> Copy link
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyText(activeCitation, "Citation copied.", "Could not copy the citation. Select the text below and copy it.")}
                      className="inline-flex h-10 items-center gap-1.5 rounded border border-white/20 px-2.5 text-[11.5px] font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                    >
                      <Copy size={13} aria-hidden /> Copy citation
                    </button>
                    <span className="ml-auto font-mono text-[10px] text-white/70">Keys: ← → slices · + − zoom · 0 reset · F full screen</span>
                  </div>
                  <p className="mx-auto mt-1 max-w-[760px] text-[11px] leading-relaxed text-white/60" role="status" aria-live="polite">
                    {statusMessage && (
                      <span className="inline-flex items-center gap-1 text-white/85">
                        <Check size={12} aria-hidden /> {statusMessage}
                      </span>
                    )}
                  </p>
                </div>

                <div className="space-y-4 px-4 py-4 sm:px-5">
                  <p className="text-[13.5px] leading-relaxed text-ink">{active.description}</p>
                  <p className="font-mono text-[10.5px] uppercase leading-relaxed tracking-[0.06em] text-faint">
                    Normal-anatomy reference · not DICOM · no measurements · no model output or heatmap · not medically reviewed
                  </p>
                  <p className="rounded border border-line bg-surface2/60 px-3 py-2.5 text-[12px] leading-relaxed text-muted">
                    <span className="font-semibold text-ink">Caveat.</span> {active.note}
                  </p>

                  <dl className="grid gap-x-4 gap-y-2 text-[12px] leading-relaxed sm:grid-cols-[120px_minmax(0,1fr)]">
                    <dt className="font-semibold text-muted">Source</dt>
                    <dd className="min-w-0 text-ink/90">
                      <a
                        href={active.sourcePage}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                      >
                        Wikimedia Commons source page <ExternalLink size={11} aria-hidden />
                      </a>
                      <span className="mt-0.5 block break-words font-mono text-[11px] text-faint">{active.sourceFile}</span>
                    </dd>
                    <dt className="font-semibold text-muted">Author</dt>
                    <dd className="text-ink/90">{active.author}</dd>
                    <dt className="font-semibold text-muted">License</dt>
                    <dd className="text-ink/90">
                      <a
                        href={activeLicenseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-accent hover:underline"
                      >
                        {active.license}
                      </a>{" "}
                      ·{" "}
                      <a
                        href={licenseHref}
                        {...(licenseIsExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                        className="font-medium text-accent hover:underline"
                      >
                        {isPublicDomainLicense(active.license) ? "Public Domain Mark" : "License text"}
                      </a>
                    </dd>
                    <dt className="font-semibold text-muted">Attribution</dt>
                    <dd className="text-ink/90">{active.attribution}</dd>
                    <dt className="font-semibold text-muted">Changes</dt>
                    <dd className="text-ink/90">{active.changes}</dd>
                    {selectedStack && (
                      <>
                        <dt className="font-semibold text-muted">Sampling</dt>
                        <dd className="text-ink/90">
                          {selectedStack.sliceCount} axial slices sampled evenly from {selectedStack.sourceSlicesTotal} source slices. This is a sampled stack, not a full DICOM volume.
                        </dd>
                      </>
                    )}
                    <dt className="font-semibold text-muted">Structures</dt>
                    <dd className="text-ink/90">
                      <div className="flex flex-wrap gap-1.5">
                        {active.structures.map((id) => (
                          <Link
                            key={id}
                            href={`/anatomy?structure=${encodeURIComponent(id)}`}
                            className="inline-flex min-h-8 items-center rounded border border-line bg-surface px-2 text-[11.5px] font-medium text-ink hover:border-ink"
                          >
                            {structureLabel(id)}
                          </Link>
                        ))}
                      </div>
                      <span className="mt-1 block text-[11px] leading-snug text-muted">
                        Broad navigation links, not verified radiological annotations. Each link opens that anatomy entry.
                      </span>
                    </dd>
                    <dt className="font-semibold text-muted">Citation</dt>
                    <dd className="min-w-0 text-[11.5px] leading-relaxed text-ink/90">
                      <span data-testid="reference-citation">{activeCitation}</span>
                    </dd>
                  </dl>

                  {selectedImage?.license === "CC BY-SA 4.0" && (
                    <p className="text-[11.5px] leading-relaxed text-muted">
                      This is an unmodified copy of the source file under CC BY-SA 4.0. The copy remains under CC BY-SA 4.0; the license
                      text and attribution are shown above.
                    </p>
                  )}

                  <details className="rounded border border-line bg-surface">
                    <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-[12.5px] font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                      <span>All reference image sources and licenses</span>
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-faint">
                        {REFERENCE_IMAGES.length} images · {REFERENCE_STACKS.length} stacks
                      </span>
                    </summary>
                    <ul className="divide-y divide-line border-t border-line">
                      {REFERENCE_STACKS.map((stack) => (
                        <li key={stack.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 px-3 py-2.5 text-[12px]">
                          <div className="min-w-0">
                            <div className="font-medium text-ink">
                              {stack.title} · {stack.subtitle}
                            </div>
                            <div className="text-[11px] text-muted">
                              {stack.author} · {stack.license} · {stack.sliceCount} of {stack.sourceSlicesTotal} axial slices
                            </div>
                          </div>
                          <a
                            href={stack.sourcePage}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-8 shrink-0 items-center gap-1 font-medium text-accent hover:underline"
                          >
                            Source <ExternalLink size={11} aria-hidden />
                          </a>
                        </li>
                      ))}
                      {REFERENCE_IMAGES.map((image) => (
                        <li key={image.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 px-3 py-2.5 text-[12px]">
                          <div className="min-w-0">
                            <div className="font-medium text-ink">
                              {image.title} — {image.subtitle} ({image.modality})
                            </div>
                            <div className="text-[11px] text-muted">
                              {image.author} · {image.license} · {image.width} × {image.height} px
                            </div>
                          </div>
                          <a
                            href={image.sourcePage}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-8 shrink-0 items-center gap-1 font-medium text-accent hover:underline"
                          >
                            Source <ExternalLink size={11} aria-hidden />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </details>

                  <p className="text-[11.5px] leading-relaxed text-muted">
                    Licenses used:{" "}
                    <a href="/reference-images/licenses/CC0-1.0.txt" className="font-medium text-accent hover:underline">
                      CC0 1.0
                    </a>
                    ,{" "}
                    <a href="/reference-images/licenses/CC-BY-SA-4.0.txt" className="font-medium text-accent hover:underline">
                      CC BY-SA 4.0
                    </a>
                    ,{" "}
                    <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
                      CC BY 4.0
                    </a>{" "}
                    and{" "}
                    <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
                      CC BY-SA 3.0
                    </a>
                    . Public-domain items are the two cervical spine X-rays and the pelvis X-ray (UC San Diego Health, US medical-imaging rules, Wikimedia VRT ticket 2018030210000886) and the 1924 skull print. Images are displayed with browser scaling and view-only zoom. No patient-uploaded images are accepted anywhere on OrthoScope.
                  </p>
                </div>
              </>
            ) : (
              <div className="px-4 py-6 text-[13px] text-muted">Select a reference image or CT stack from the list.</div>
            )}
          </div>

          <div className="mt-5">
            <Callout tone="neutral" title="Normal-anatomy references, separate from the model exercise">
              <p>{REFERENCE_IMAGES_NOTE}</p>
              <p className="mt-2">
                X-rays, CT slices and MRI slices are different measurements and are never converted into each other. The two CT stacks show 40 evenly
                spaced axial slices of larger public series. Documented pathology cases are kept apart from this normal-anatomy gallery on the <Link href="/cases" className="font-medium text-accent hover:underline">Cases page</Link>. Do not use these images for diagnosis or treatment decisions.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
                <Link href="/anatomy?has_view=1" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                  See structures with viewable examples <ExternalLink size={12} aria-hidden />
                </Link>
                <Link href="/workspace" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                  Open the simulated knee MRI workspace <ExternalLink size={12} aria-hidden />
                </Link>
                <Link href="/#regions" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
                  Availability by region <ExternalLink size={12} aria-hidden />
                </Link>
              </div>
            </Callout>
          </div>
        </div>
      </div>
    </div>
  );
}
