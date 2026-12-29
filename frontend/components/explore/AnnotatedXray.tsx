"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { clsx } from "clsx";
import {
  ArrowUpRight,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Hand,
  Maximize2,
  Minimize2,
  RotateCcw,
  ScanSearch,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  ANNOTATION_NOTICE,
  annotationForImage,
  annotationKindLabel,
  annotationMethodLabel,
  isLandmark,
  structureAtPoint,
  structureCenter,
  structurePath,
  type AnnotationStructure,
} from "@/lib/annotations";
import { educationFor, ANATOMY_EDUCATION_DISCLAIMER } from "@/lib/anatomyEducation";
import { referenceImageById } from "@/lib/referenceImages";
import { exploreRegionForImage } from "@/lib/explore";
import { track, trackOnce, type AnalyticsSurface } from "@/lib/analytics";

const ACCENT = "#5eead4";
const ACCENT_SOFT = "#99f6e4";

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export interface AnnotatedXrayProps {
  imageId: string;
  surface?: AnalyticsSurface;
  /** hero: compact homepage demo; full: Explore page; pane: Compare pane; quiz: highlight only. */
  variant?: "hero" | "full" | "pane" | "quiz";
  heightClass?: string;
  initialStructureId?: string | null;
  /** Quiz mode: highlight this structure and nothing else. */
  quizStructureId?: string | null;
  interactive?: boolean;
  /** Show the side information panel (default true except hero/pane/quiz). */
  showPanel?: boolean;
  /** Show structure chips (default true for full/hero). */
  showChips?: boolean;
  /** Show the control toolbar. */
  showToolbar?: boolean;
  /** Quiet mode for quiz: no analytics events for selection. */
  trackEvents?: boolean;
  /** Hide the built-in header strip when the host pane supplies its own caption. */
  showHeader?: boolean;
  /** Hide the built-in credit line when the host pane supplies its own credit line. */
  showCredit?: boolean;
  onStructureChange?: (structure: AnnotationStructure | null) => void;
}

interface FitBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface LoupeState {
  x: number;
  y: number;
  ox: number;
  oy: number;
  w: number;
  h: number;
}

function fitImage(cw: number, ch: number, ar: number): FitBox {
  if (cw <= 0 || ch <= 0) return { left: 0, top: 0, width: 0, height: 0 };
  if (cw / ch > ar) {
    const h = ch;
    const w = h * ar;
    return { left: (cw - w) / 2, top: 0, width: w, height: h };
  }
  const w = cw;
  const h = w / ar;
  return { left: 0, top: (ch - h) / 2, width: w, height: h };
}

function humanizeRegistry(id: string): string {
  const s = id.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ------------------------------------------------------------ Info content */

export function StructureDetails({ structure, imageId }: { structure: AnnotationStructure; imageId: string }) {
  const education = educationFor(structure.registryId);
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="inline-flex items-center rounded-sm border border-warn/40 bg-warn-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-warn">
          {annotationKindLabel(structure)}
        </span>
        {structure.overlap ? (
          <span className="inline-flex items-center rounded-sm border border-line bg-surface2 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
            Overlapping outline
          </span>
        ) : null}
      </div>

      <h3 className="mt-2.5 font-display text-[22px] font-semibold leading-tight text-ink">{structure.name}</h3>
      {(structure.commonName || structure.region) ? (
        <p className="mt-1 text-[12.5px] text-muted">
          {[structure.commonName, structure.region].filter(Boolean).join(" · ")}
        </p>
      ) : null}

      {structure.note ? <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink/90">{structure.note}</p> : null}

      <details className="group mt-3 border-t border-line pt-2.5" open>
        <summary className="flex min-h-8 cursor-pointer items-center text-[12px] font-semibold text-ink">
          More about this structure
        </summary>
        <dl className="mt-1.5 space-y-2.5 text-[12.5px] leading-relaxed">
          {education?.location ? (
            <div>
              <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">Location</dt>
              <dd className="mt-0.5 text-muted">{education.location}</dd>
            </div>
          ) : null}
          {education?.function ? (
            <div>
              <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">Function</dt>
              <dd className="mt-0.5 text-muted">{education.function}</dd>
            </div>
          ) : null}
          {education?.biomechanics ? (
            <div>
              <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">Why it matters</dt>
              <dd className="mt-0.5 text-muted">{education.biomechanics}</dd>
            </div>
          ) : null}
          {education?.articulations?.length ? (
            <div>
              <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">Neighbouring structures</dt>
              <dd className="mt-0.5 text-muted">{education.articulations.map(humanizeRegistry).join(", ")}</dd>
            </div>
          ) : null}
          {education?.references?.length ? (
            <div>
              <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-faint">References</dt>
              <dd className="mt-1 space-y-1">
                {education.references.map((ref) => (
                  <div key={ref.label} className="text-[11.5px] leading-snug text-muted">
                    {ref.url ? (
                      <a href={ref.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 hover:text-accent hover:underline">
                        <span>{ref.label}</span>
                        <ExternalLink size={10} className="mt-0.5 shrink-0" aria-hidden />
                      </a>
                    ) : (
                      ref.label
                    )}
                  </div>
                ))}
              </dd>
            </div>
          ) : null}
        </dl>
      </details>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2.5 text-[11.5px]">
        <Link href="/learn" className="inline-flex min-h-8 items-center gap-1 font-medium text-accent hover:underline">
          Lessons <ArrowUpRight size={11} aria-hidden />
        </Link>
        <Link href="/anatomy" className="inline-flex min-h-8 items-center gap-1 font-medium text-muted hover:text-accent hover:underline">
          Anatomy Explorer <ArrowUpRight size={11} aria-hidden />
        </Link>
        <Link href="/compare" className="inline-flex min-h-8 items-center gap-1 font-medium text-muted hover:text-accent hover:underline">
          Compare views <ArrowUpRight size={11} aria-hidden />
        </Link>
        <Link
          href={`/feedback?from=explore&image=${encodeURIComponent(imageId)}&structure=${encodeURIComponent(structure.id)}`}
          className="inline-flex min-h-8 items-center gap-1 font-medium text-muted hover:text-accent hover:underline"
        >
          Report this annotation
        </Link>
      </div>

      <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
        {annotationMethodLabel(structure.method)} on <code className="font-mono">{imageId}</code>. {ANNOTATION_NOTICE}{" "}
        {ANATOMY_EDUCATION_DISCLAIMER}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------- Main viewer */

export function AnnotatedXray({
  imageId,
  surface = "explore",
  variant = "full",
  heightClass,
  initialStructureId = null,
  quizStructureId = null,
  interactive,
  showPanel,
  showChips,
  showToolbar,
  trackEvents = true,
  showHeader = true,
  showCredit = true,
  onStructureChange,
}: AnnotatedXrayProps) {
  const annotation = annotationForImage(imageId);
  const reference = referenceImageById(imageId);
  const isQuiz = variant === "quiz";
  const canInteract = interactive ?? !isQuiz;
  const panelOn = showPanel ?? variant === "full";
  const chipsOn = showChips ?? (variant === "full" || variant === "hero");
  const toolbarOn = showToolbar ?? !isQuiz;

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialStructureId);
  const [labelsOn, setLabelsOn] = useState(false);
  const [hideAll, setHideAll] = useState(false);
  const [opacity, setOpacity] = useState(0.26);
  const [magnifier, setMagnifier] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [fullscreen, setFullscreen] = useState(false);
  const [fitBox, setFitBox] = useState<FitBox>({ left: 0, top: 0, width: 0, height: 0 });
  const [loupe, setLoupe] = useState<LoupeState | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<string | null>(initialStructureId);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragRef = useRef<{ id: number; startX: number; startY: number; panX: number; panY: number; moved: boolean } | null>(null);
  const pinchRef = useRef<{ dist: number; zoom: number; panX: number; panY: number; midX: number; midY: number } | null>(null);
  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  zoomRef.current = zoom;
  panRef.current = pan;

  const structures = annotation?.structures ?? [];
  const activeId = hoveredId ?? selectedId;
  const active = activeId ? structures.find((s) => s.id === activeId) ?? null : null;

  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);

  const prevImageRef = useRef(imageId);
  useEffect(() => {
    if (prevImageRef.current === imageId) return;
    // A different image was loaded: clear locks and view state.
    prevImageRef.current = imageId;
    setSelectedId(initialStructureId);
    selectedRef.current = initialStructureId;
    setHoveredId(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setLabelsOn(false);
    setHideAll(false);
    setImageFailed(false);
  }, [imageId, initialStructureId]);

  // External linked selection (for example Compare panes): sync the lock without
  // resetting zoom, pan or an existing local selection.
  useEffect(() => {
    if (initialStructureId === selectedRef.current) return;
    selectedRef.current = initialStructureId;
    setSelectedId(initialStructureId);
    setHoveredId(null);
  }, [initialStructureId]);

  // Contain-fit the image inside its dark stage, so the SVG overlay matches it exactly.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || !annotation) return;
    const update = () => {
      const cw = wrap.clientWidth;
      const ch = wrap.clientHeight;
      setFitBox(fitImage(cw, ch, annotation.width / annotation.height));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [annotation]);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(shellRef.current && document.fullscreenElement === shellRef.current));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const notify = useCallback(
    (structure: AnnotationStructure | null) => {
      onStructureChange?.(structure);
    },
    [onStructureChange],
  );

  const selectStructure = useCallback(
    (structure: AnnotationStructure | null, reason: "pointer" | "keyboard" | "chip") => {
      if (!canInteract) return;
      const nextId = structure ? structure.id : null;
      if (nextId && selectedRef.current === nextId) {
        // Click/press the locked structure again to deselect.
        selectedRef.current = null;
        setSelectedId(null);
        notify(null);
        return;
      }
      selectedRef.current = nextId;
      setSelectedId(nextId);
      setHoveredId(null);
      notify(structure);
      if (trackEvents && annotation && structure) {
        const region = exploreRegionForImage(imageId)?.id;
        trackOnce(
          "first-structure-identified",
          "first_structure_identified",
          surface,
          { image: imageId, structure: structure.id, method: annotation.annotationMethod },
          region ? { region } : undefined,
        );
        track(
          "structure_selected",
          surface,
          {
            image: imageId,
            structure: structure.id,
            registry: structure.registryId,
            method: annotation.annotationMethod,
            input: reason,
          },
          region ? { region } : undefined,
        );
      }
    },
    [annotation, canInteract, imageId, notify, surface, trackEvents],
  );

  const eventToImage = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const stage = stageRef.current;
      if (!stage || !annotation) return null;
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const x = ((clientX - rect.left) / rect.width) * annotation.width;
      const y = ((clientY - rect.top) / rect.height) * annotation.height;
      if (x < 0 || y < 0 || x > annotation.width || y > annotation.height) return null;
      return { x, y };
    },
    [annotation],
  );

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const changeZoom = useCallback((next: number) => {
    const z = clamp(Number(next.toFixed(2)), 1, 5);
    setZoom(z);
    if (z === 1) setPan({ x: 0, y: 0 });
  }, []);

  /* -- wheel zoom (non-passive listener so the page does not scroll while zooming) -- */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !canInteract) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      changeZoom(zoomRef.current * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    };
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [canInteract, changeZoom, annotation]);

  /* --------------------------------------------------------------- pointers */
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract || !annotation) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const map = pointersRef.current;
    map.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (map.size === 2) {
      const pts = Array.from(map.values());
      pinchRef.current = {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1,
        zoom: zoomRef.current,
        panX: panRef.current.x,
        panY: panRef.current.y,
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
      };
      dragRef.current = null;
    } else if (map.size === 1) {
      dragRef.current = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        panX: panRef.current.x,
        panY: panRef.current.y,
        moved: false,
      };
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract || !annotation) return;
    const map = pointersRef.current;
    const tracked = map.get(e.pointerId);
    if (tracked) {
      tracked.x = e.clientX;
      tracked.y = e.clientY;
    }
    if (map.size === 2 && pinchRef.current) {
      const pts = Array.from(map.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const p = pinchRef.current;
      const nextZoom = clamp((p.zoom * dist) / p.dist, 1, 5);
      setZoom(Number(nextZoom.toFixed(2)));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      setPan({ x: p.panX + (midX - p.midX), y: p.panY + (midY - p.midY) });
      return;
    }
    const drag = dragRef.current;
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
      if (drag.moved && zoomRef.current > 1) setPan({ x: drag.panX + dx, y: drag.panY + dy });
      setLoupe(null);
      return;
    }
    // Plain hover (mouse) or pointer travel without buttons.
    if (e.pointerType === "mouse") {
      const pt = eventToImage(e.clientX, e.clientY);
      const next = pt ? structureAtPoint(annotation, pt.x, pt.y) : null;
      setHoveredId(next ? next.id : (selectedRef.current ?? null));
    }
    if (magnifier) {
      const stage = stageRef.current;
      if (stage) {
        const rect = stage.getBoundingClientRect();
        const ox = e.clientX - rect.left;
        const oy = e.clientY - rect.top;
        if (ox >= 0 && oy >= 0 && ox <= rect.width && oy <= rect.height) {
          setLoupe({ x: e.clientX, y: e.clientY, ox, oy, w: rect.width, h: rect.height });
        } else {
          setLoupe(null);
        }
      }
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>, canceled = false) => {
    const map = pointersRef.current;
    map.delete(e.pointerId);
    if (map.size < 2) pinchRef.current = null;
    const drag = dragRef.current;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const moved = drag.moved || Math.hypot(dx, dy) > 6;
    dragRef.current = null;
    if (canceled || moved || !canInteract || !annotation) return;
    const pt = eventToImage(e.clientX, e.clientY);
    const hit = pt ? structureAtPoint(annotation, pt.x, pt.y) : null;
    selectStructure(hit, "pointer");
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => finishPointer(e, false);
  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => finishPointer(e, true);

  const onPointerLeave = () => {
    if (!dragRef.current) {
      setHoveredId(selectedRef.current ?? null);
      setLoupe(null);
    }
  };

  /* --------------------------------------------------------------- keyboard */
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!canInteract || !annotation) return;
    const list = structures;
    if (list.length === 0) return;
    const currentId = hoveredId ?? selectedId;
    const idx = list.findIndex((s) => s.id === currentId);
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const next = list[(idx + 1 + list.length) % list.length];
      setHoveredId(next.id);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const prev = list[(idx - 1 + list.length) % list.length];
      setHoveredId(prev.id);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const target = list.find((s) => s.id === currentId) ?? list[0];
      selectStructure(target, "keyboard");
    } else if (e.key === "Escape") {
      e.preventDefault();
      selectedRef.current = null;
      setSelectedId(null);
      setHoveredId(null);
      notify(null);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      changeZoom(zoomRef.current * 1.2);
    } else if (e.key === "-") {
      e.preventDefault();
      changeZoom(zoomRef.current / 1.2);
    } else if (e.key === "0") {
      e.preventDefault();
      resetView();
    }
  };

  const toggleFullscreen = async () => {
    const shell = shellRef.current;
    if (!shell) return;
    try {
      if (document.fullscreenElement === shell) await document.exitFullscreen();
      else await shell.requestFullscreen();
    } catch {
      /* fullscreen unavailable: ignore */
    }
  };

  if (!annotation || !reference) {
    return (
      <div className="rounded-lg border border-line bg-surface2 p-4 text-[12.5px] text-muted">
        This image does not have guided labels yet.{" "}
        <Link href="/explore" className="font-medium text-accent hover:underline">
          Open Explore
        </Link>
      </div>
    );
  }

  const stageHeight = heightClass ?? (variant === "full" ? "h-[360px] sm:h-[520px] xl:h-[600px]" : "h-[300px] sm:h-[380px]");
  const showChrome = canInteract && variant !== "quiz";
  // Size labels in source units so they stay about 13 px on screen at the fitted size,
  // including narrow mobile stages; they scale with the image when the user zooms.
  const fitScale = fitBox.width > 0 ? fitBox.width / annotation.width : 1;
  const labelFont = Math.max(22, Math.round(13 / Math.max(fitScale, 0.18)));
  const wrapForLabel = fitBox.width || annotation.width;
  const displayFillOpacity = hideAll ? 0 : clamp(opacity, 0.08, 0.7);

  const renderStructure = (s: AnnotationStructure, forceActive = false, forceHidden = false) => {
    const isActive = forceActive || activeId === s.id;
    const isSelected = selectedId === s.id;
    const strokeWidth = isSelected ? 2.6 : 1.8;
    if (isLandmark(s) && s.point) {
      const [px, py] = s.point;
      const r = Math.max(6, labelFont * 0.34);
      const halo = isActive ? clamp(displayFillOpacity + 0.4, 0.4, 0.9) : 0;
      return (
        <g key={s.id} pointerEvents="none" opacity={forceHidden ? 0 : 1}>
          {isActive ? (
            <circle cx={px} cy={py} r={r * 2.15} fill={ACCENT} fillOpacity={halo} stroke={ACCENT} strokeOpacity={0.85} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
          ) : null}
          <circle
            cx={px}
            cy={py}
            r={isActive ? r * 1.25 : r}
            fill={isActive ? ACCENT : "#07110f"}
            fillOpacity={isActive ? 0.92 : 0.88}
            stroke={isActive ? "#f2fbf9" : ACCENT}
            strokeWidth={isSelected ? 3 : 2}
            strokeOpacity={0.95}
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={px} cy={py} r={Math.max(1.8, r * 0.28)} fill={isActive ? "#f2fbf9" : ACCENT} />
        </g>
      );
    }
    // Draft outlines stay faintly visible so hover and touch targets are discoverable;
    // the active structure gets the stronger stroke and adjustable fill. Quiz mode
    // keeps unselected outlines hidden so the answer is not revealed.
    const baseVisible = !isActive && !forceHidden && !isQuiz;
    return (
      <path
        key={s.id}
        d={structurePath(s)}
        fill={isActive && !forceHidden ? ACCENT : baseVisible ? ACCENT : "none"}
        fillOpacity={isActive && !forceHidden ? displayFillOpacity : baseVisible ? 0.035 : 0}
        stroke={isActive && !forceHidden ? (isSelected ? ACCENT : ACCENT_SOFT) : baseVisible ? ACCENT : "none"}
        strokeWidth={strokeWidth}
        strokeOpacity={isActive ? 0.95 : baseVisible ? 0.62 : 0}
        strokeLinejoin="round"
        strokeDasharray={s.overlap ? "7 5" : undefined}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
    );
  };

  const labelStructure = active && !hideAll ? active : null;
  let labelBox: { x: number; y: number; w: number; h: number; text: string; cx: number; cy: number } | null = null;
  if (labelStructure) {
    const [cx, cy] = structureCenter(labelStructure);
    const text = labelStructure.name;
    const fs = labelFont;
    const w = text.length * fs * 0.56 + fs * 0.9;
    const h = fs * 1.55;
    const dx = Math.max(110, annotation.width * 0.16);
    const rawAnchor: [number, number] = isLandmark(labelStructure)
      ? [cx + (cx < annotation.width / 2 ? dx : -dx), cy - Math.max(58, annotation.height * 0.07)]
      : (labelStructure.labelAnchor ?? [cx, cy]);
    const x = clamp(rawAnchor[0], w / 2 + 6, annotation.width - w / 2 - 6);
    const y = clamp(rawAnchor[1], h / 2 + 6, annotation.height - h / 2 - 6);
    labelBox = { x, y, w, h, text, cx, cy };
  }

  // "Labels on" shows a label for every structure. Greedy placement moves a
  // label up or down (with a short leader line) or leaves it out when the image
  // is dense, so labels never pile on top of each other. Every structure still
  // has a chip, the information list and the active label.
  const pinnedLabels: Array<{ id: string; x: number; y: number; w: number; h: number; ax: number; ay: number; fs: number; text: string }> = [];
  if (labelsOn && !hideAll && !isQuiz) {
    const fs = Math.max(18, Math.round(labelFont * (structures.length > 8 ? 0.88 : 0.94)));
    const h = fs * 1.8;
    const placed: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    if (labelBox) {
      placed.push({
        x1: labelBox.x - labelBox.w / 2 - 6,
        y1: labelBox.y - labelBox.h / 2 - 4,
        x2: labelBox.x + labelBox.w / 2 + 6,
        y2: labelBox.y + labelBox.h / 2 + 4,
      });
    }
    const centerOf = (st: AnnotationStructure): [number, number] => {
      if (isLandmark(st) && st.point) return st.point;
      return st.labelAnchor ?? structureCenter(st);
    };
    const ordered = structures
      .filter((st) => st.id !== activeId)
      .slice()
      .sort((a, b) => centerOf(a)[1] - centerOf(b)[1] || centerOf(a)[0] - centerOf(b)[0]);
    for (const st of ordered) {
      const [ax, ay] = centerOf(st);
      const w = st.name.length * fs * 0.56 + fs * 0.9;
      const landmark = isLandmark(st);
      const cx = landmark ? ax + (ax < annotation.width / 2 ? Math.max(90, annotation.width * 0.14) : -Math.max(90, annotation.width * 0.14)) : ax;
      const cy = ay;
      if (w > annotation.width - 16) continue;
      const x = clamp(cx, w / 2 + 6, annotation.width - w / 2 - 6);
      const baseY = clamp(cy, h / 2 + 4, annotation.height - h / 2 - 4);
      const step = h + 3;
      let found = false;
      for (let attempt = 0; attempt < 12 && !found; attempt += 1) {
        const offset = attempt === 0 ? 0 : (attempt % 2 === 1 ? -1 : 1) * Math.ceil(attempt / 2) * step;
        const candY = baseY + offset;
        if (candY - h / 2 < 2 || candY + h / 2 > annotation.height - 2) continue;
        const box = { x1: x - w / 2 - 5, y1: candY - h / 2 - 3, x2: x + w / 2 + 5, y2: candY + h / 2 + 3 };
        if (placed.some((q) => !(box.x2 < q.x1 || box.x1 > q.x2 || box.y2 < q.y1 || box.y1 > q.y2))) continue;
        placed.push(box);
        pinnedLabels.push({ id: st.id, x, y: candY, w, h, ax, ay, fs, text: st.name });
        found = true;
      }
    }
  }

  return (
    <div className={clsx("min-w-0", variant === "full" || panelOn ? "grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start" : "")}>
      <div className="min-w-0">
        <div
          ref={shellRef}
          className={clsx(
            "annotated-viewer overflow-hidden rounded-lg border border-line bg-[#070a0d] text-white",
            fullscreen && "flex h-screen w-screen flex-col rounded-none border-0 p-3",
          )}
        >
          {/* Image header strip */}
          {showHeader ? (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-white/10 px-3 py-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#7dd3c7]">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#5eead4]" aria-hidden />
                {reference.modality} · {reference.region} · {reference.subtitle}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/55">
                Public reference · normal anatomy · {reference.license}
              </span>
            </div>
          ) : null}

          {/* Stage */}
          <div
            ref={wrapRef}
            className={clsx("annotated-stage-wrap relative w-full select-none overflow-hidden bg-[#05080a]", stageHeight, fullscreen && "min-h-0 flex-1")}
            style={{ touchAction: zoom > 1 ? "none" : "pan-y" }}
          >
            {imageFailed ? (
              <div role="alert" className="flex h-full items-center justify-center px-6 text-center text-[12.5px] leading-relaxed text-white/75">
                <div>
                  <p className="font-medium text-white">This image could not be loaded.</p>
                  <p className="mt-1">Check your connection and try again.</p>
                </div>
              </div>
            ) : null}
            <div
              ref={stageRef}
              role={showChrome ? "group" : "img"}
              aria-label={`${reference.title} ${reference.subtitle}. ${structures.length} draft annotations. Use arrow keys to move between structures, Enter to select, Escape to clear.`}
              tabIndex={showChrome ? 0 : undefined}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              onPointerLeave={onPointerLeave}
              onKeyDown={onKeyDown}
              className={clsx(
                "absolute origin-center",
                showChrome && "cursor-crosshair focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#5eead4]",
              )}
              style={{
                left: fitBox.left,
                top: fitBox.top,
                width: fitBox.width,
                height: fitBox.height,
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transition: dragRef.current ? "none" : "transform 120ms ease-out",
              }}
            >
              <img
                src={reference.file}
                width={reference.width}
                height={reference.height}
                alt={`${reference.title} — ${reference.subtitle}. ${reference.modality} public reference image. ${reference.description}`}
                draggable={false}
                decoding="async"
                fetchPriority={variant === "hero" ? "high" : "auto"}
                onLoad={() => {
                  if (trackEvents) trackOnce("first-annotated-image-rendered", "first_image_rendered", surface, { image: imageId });
                }}
                onError={() => setImageFailed(true)}
                className="pointer-events-none absolute inset-0 h-full w-full"
              />
              <svg
                viewBox={`0 0 ${annotation.width} ${annotation.height}`}
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                aria-hidden
              >
                {structures.map((s) => renderStructure(s, isQuiz && quizStructureId === s.id, hideAll && !isQuiz))}
                {labelsOn && !hideAll && !isQuiz
                  ? pinnedLabels.map((l) => (
                      <g key={`lbl-${l.id}`} pointerEvents="none">
                        {Math.abs(l.ay - l.y) > l.h * 0.6 ? (
                          <line x1={l.ax} y1={l.ay} x2={l.x} y2={l.y} stroke="#5eead4" strokeOpacity={0.5} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                        ) : null}
                        <rect x={l.x - l.w / 2} y={l.y - l.h / 2} width={l.w} height={l.h} rx={l.fs * 0.4} fill="#08100f" fillOpacity={0.86} stroke="#5eead4" strokeOpacity={0.45} strokeWidth={1} />
                        <text x={l.x} y={l.y + l.fs * 0.34} textAnchor="middle" fontSize={l.fs} fill="#e6f4f1" fontFamily="ui-sans-serif, system-ui, sans-serif">
                          {l.text}
                        </text>
                      </g>
                    ))
                  : null}
                {labelBox ? (
                  <g pointerEvents="none">
                    <line x1={labelBox.cx} y1={labelBox.cy} x2={labelBox.x} y2={labelBox.y} stroke={ACCENT} strokeWidth={1.4} strokeOpacity={0.85} vectorEffect="non-scaling-stroke" />
                    <circle cx={labelBox.cx} cy={labelBox.cy} r={labelFont * 0.14} fill={ACCENT} />
                    <rect x={labelBox.x - labelBox.w / 2} y={labelBox.y - labelBox.h / 2} width={labelBox.w} height={labelBox.h} rx={labelFont * 0.32} fill="#07100f" fillOpacity={0.93} stroke={ACCENT} strokeWidth={1.3} vectorEffect="non-scaling-stroke" />
                    <text x={labelBox.x} y={labelBox.y + labelFont * 0.34} textAnchor="middle" fontSize={labelFont} fontWeight={600} fill="#f2fbf9" fontFamily="ui-sans-serif, system-ui, sans-serif">
                      {labelBox.text}
                    </text>
                  </g>
                ) : null}
              </svg>
            </div>

            {selectedId && !isQuiz ? (
              <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
                <span className="rounded-full border border-[#5eead4]/40 bg-black/70 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#99f6e4]">
                  {(structures.find((s) => s.id === selectedId) ?? active) && isLandmark(structures.find((s) => s.id === selectedId) ?? active!) ? "Locked · draft landmark" : "Locked · draft outline"}
                </span>
              </div>
            ) : null}

            {hideAll && showChrome ? (
              <div className="pointer-events-none absolute inset-0 flex items-start justify-center pt-3">
                <span className="rounded-full border border-white/15 bg-black/70 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-white/80">
                  Annotations hidden
                </span>
              </div>
            ) : null}
          </div>

          {/* Hint strip: below the scan so it never covers the anatomy */}
          {showChrome && !selectedId && variant === "full" ? (
            <div className="flex items-center justify-center gap-1.5 border-t border-white/10 bg-[#0a0f0e] px-3 py-2 text-[11.5px] text-white/75">
              <Hand size={12} aria-hidden className="shrink-0 text-[#5eead4]" />
              <span className="hidden sm:inline">Hover a marker or bone to identify it. Click to lock, Esc to clear.</span>
              <span className="sm:hidden">Tap a marker or bone to identify it.</span>
            </div>
          ) : null}

          {/* Toolbar */}
          {toolbarOn ? (
            <div className="border-t border-white/10 bg-[#0a0f0e] px-2.5 py-2">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
                <div className="flex items-center gap-0.5">
                  <button type="button" onClick={() => changeZoom(zoom / 1.25)} disabled={zoom <= 1} aria-label="Zoom out" title="Zoom out" className="inline-flex h-9 w-9 items-center justify-center rounded text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5eead4]">
                    <ZoomOut size={15} aria-hidden />
                  </button>
                  <span className="tnum w-11 text-center font-mono text-[11px] text-white/70" aria-live="polite">{Math.round(zoom * 100)}%</span>
                  <button type="button" onClick={() => changeZoom(zoom * 1.25)} disabled={zoom >= 5} aria-label="Zoom in" title="Zoom in" className="inline-flex h-9 w-9 items-center justify-center rounded text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5eead4]">
                    <ZoomIn size={15} aria-hidden />
                  </button>
                  <button type="button" onClick={resetView} aria-label="Reset view" title="Reset view" className="inline-flex h-9 items-center gap-1 rounded px-2 text-[11.5px] text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5eead4]">
                    <RotateCcw size={13} aria-hidden /> <span className="hidden sm:inline">Reset</span>
                  </button>
                </div>

                <span className="mx-0.5 hidden h-5 w-px bg-white/10 sm:inline-block" aria-hidden />

                <div className="flex items-center gap-0.5">
                  <button type="button" onClick={() => setLabelsOn((v) => !v)} aria-pressed={labelsOn} title={labelsOn ? "Hide all labels" : "Show all labels"} className={clsx("inline-flex h-9 items-center gap-1 rounded px-2 text-[11.5px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5eead4]", labelsOn ? "bg-[#5eead4]/20 text-[#99f6e4]" : "text-white/80 hover:bg-white/10 hover:text-white")}>
                    {labelsOn ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />} <span className="hidden sm:inline">Labels</span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setHideAll(true);
                    }}
                    onPointerUp={() => setHideAll(false)}
                    onPointerCancel={() => setHideAll(false)}
                    onPointerLeave={() => setHideAll(false)}
                    onKeyDown={(e) => {
                      if (e.key === " " || e.key === "Enter") setHideAll(true);
                    }}
                    onKeyUp={() => setHideAll(false)}
                    onBlur={() => setHideAll(false)}
                    title="Press and hold to hide annotations"
                    className="inline-flex h-9 items-center gap-1 rounded px-2 text-[11.5px] text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5eead4]"
                  >
                    <EyeOff size={14} aria-hidden /> <span className="hidden md:inline">Hold to hide</span>
                  </button>
                  <button type="button" onClick={() => setMagnifier((v) => !v)} aria-pressed={magnifier} title="Magnifier for small structures" className={clsx("inline-flex h-9 items-center gap-1 rounded px-2 text-[11.5px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5eead4]", magnifier ? "bg-[#5eead4]/20 text-[#99f6e4]" : "text-white/80 hover:bg-white/10 hover:text-white")}>
                    <ScanSearch size={14} aria-hidden /> <span className="hidden md:inline">Magnifier</span>
                  </button>
                  <button type="button" onClick={() => void toggleFullscreen()} aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"} title={fullscreen ? "Exit fullscreen" : "Fullscreen"} className="inline-flex h-9 w-9 items-center justify-center rounded text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5eead4]">
                    {fullscreen ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}
                  </button>
                </div>

                <label className="ml-auto flex items-center gap-2 pl-1 text-[11px] text-white/65">
                  <span className="hidden font-mono text-[10px] uppercase tracking-[0.08em] sm:inline">Outline</span>
                  <input
                    type="range"
                    min={10}
                    max={60}
                    step={2}
                    value={Math.round(opacity * 100)}
                    onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                    aria-label="Highlight opacity"
                    className="h-6 w-20 cursor-pointer accent-[#5eead4]"
                  />
                </label>
              </div>
            </div>
          ) : null}
        </div>

        {/* Credit line */}
        {showCredit ? (
          <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
            <span className="font-medium text-muted">{reference.author}</span> · {reference.license} ·{" "}
            <a href={reference.sourcePage} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-accent">
              source
            </a>{" "}
            · {reference.changes} Annotations are unreviewed; not a diagnosis.
          </p>
        ) : null}

        {/* Structure chips */}
        {chipsOn && canInteract ? (
          <div className="mt-3" role="group" aria-label="Choose a structure to identify">
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">
                Structures on this image ({structures.length})
              </span>
              {selectedId ? (
                <button
                  type="button"
                  onClick={() => {
                    selectedRef.current = null;
                    setSelectedId(null);
                    setHoveredId(null);
                    notify(null);
                  }}
                  className="inline-flex min-h-8 items-center text-[11.5px] font-medium text-accent hover:underline"
                >
                  Clear selection
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {structures.map((s) => {
                const activeChip = selectedId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectStructure(s, "chip")}
                    onMouseEnter={() => {
                      if (!selectedId) setHoveredId(s.id);
                    }}
                    onMouseLeave={() => {
                      if (!selectedId) setHoveredId(null);
                    }}
                    onFocus={() => setHoveredId(s.id)}
                    onBlur={() => setHoveredId(selectedRef.current ?? null)}
                    aria-pressed={activeChip}
                    className={clsx(
                      "inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                      activeChip
                        ? "border-teal bg-teal-soft text-ink"
                        : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {activeChip ? <Check size={12} aria-hidden className="text-teal" /> : null}
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Side panel */}
      {panelOn ? (
        <aside className="annotated-info min-w-0 rounded-lg border border-line bg-surface p-4 lg:sticky lg:top-[76px]" aria-label="Structure information">
          {active ? (
            <StructureDetails structure={active} imageId={imageId} />
          ) : (
            <div>
              <div className="eyebrow">Identify a structure</div>
              <h3 className="mt-1.5 font-display text-[20px] font-semibold leading-snug text-ink">Hover or tap a marker or outlined bone.</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                Move the pointer over the scan. Hover to identify, click to lock a structure, click it again or press Escape to clear. On a touch screen, tap a marker or outlined bone. Use the buttons below the scan for keyboard access.
              </p>
              <ul className="mt-4 space-y-1.5 border-t border-line pt-3">
                {structures.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => selectStructure(s, "chip")}
                      onMouseEnter={() => {
                        if (!selectedId) setHoveredId(s.id);
                      }}
                      onMouseLeave={() => {
                        if (!selectedId) setHoveredId(null);
                      }}
                      className="flex min-h-9 w-full items-center justify-between gap-2 rounded px-2 text-left text-[12.5px] text-muted hover:bg-surface2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal"
                    >
                      <span className="font-medium text-ink">{s.name}</span>
                      <span className="text-[11px] text-faint">{s.commonName ?? ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-line pt-3 text-[10.5px] leading-relaxed text-faint">
                {structures.length} draft annotations on this image (outlines or point landmarks). {ANNOTATION_NOTICE}
              </p>
            </div>
          )}
        </aside>
      ) : null}

      {/* Magnifier loupe */}
      {magnifier && loupe && !hideAll && canInteract ? (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[70] rounded-full border-2 border-[#5eead4] bg-[#05080a] shadow-xl"
          style={{
            width: 132,
            height: 132,
            left: typeof window !== "undefined" ? Math.min(window.innerWidth - 148, loupe.x + 18) : loupe.x + 18,
            top: typeof window !== "undefined" ? clamp(loupe.y - 150, 8, Math.max(8, window.innerHeight - 148)) : loupe.y,
            backgroundImage: `url(${reference.file})`,
            backgroundRepeat: "no-repeat",
            backgroundSize: `${loupe.w * 2.4}px ${loupe.h * 2.4}px`,
            backgroundPosition: `${-loupe.ox * 2.4 + 66}px ${-loupe.oy * 2.4 + 66}px`,
          }}
        />
      ) : null}
    </div>
  );
}
