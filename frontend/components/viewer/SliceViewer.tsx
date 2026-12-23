"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { ChevronLeft, ChevronRight, FlipHorizontal2, Maximize2, Minus, Plus, RotateCcw, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { MriCanvas, type OverlayLayer } from "@/components/viewer/MriCanvas";
import type { ApiError, SlicesResponse } from "@/lib/api";
import { fmtNum } from "@/lib/format";
import { planeName } from "@/lib/labels";
import { decodeSlices, type DecodedVolume } from "@/lib/decode";
import { modelSliceLabel } from "@/lib/alignment";
import { overlayMatchesVolume } from "@/lib/viewerGeometry";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 6;

export interface PaintedFrame {
  caseId: string;
  slice: number;
  plane: string;
  view: string;
  modelId?: string;
  version?: string;
  explainId?: string | null;
  overlay: boolean;
}

export interface SliceViewerProps {
  viewerId: string;
  heading: string;
  slices: SlicesResponse | null;
  loading: boolean;
  error: ApiError | null;
  onRetry?: () => void;
  planes: string[];
  plane: string;
  onPlaneChange: (plane: string) => void;
  planeAvailability: Record<string, boolean>;
  overlay?: OverlayLayer | null;
  overlayStatus?: React.ReactNode;
  onInteract?: (action: string) => void;
  /** Called after the canvas draws a frame for the current series. */
  onDrawn?: () => void;
  /** Called after the canvas paints, with the frame identity used for guided steps. */
  onFramePainted?: (frame: PaintedFrame) => void;
  /** User-initiated slice change (slider, arrows or keyboard). Never called by programmatic resets. */
  onUserSliceChange?: (slice: number) => void;
  /** Initial slice when a series or guided reset key changes. */
  initialSlice?: number;
  /** Change to reset slice/zoom/pan even when the same series stays loaded (for example restart). */
  resetKey?: string;
  compact?: boolean;
  showHeader?: boolean;
  /** Guided mode: only the current step's scan controls stay active. */
  controlsDisabled?: boolean;
  /** Guided mode: only these plane tabs stay active; null/undefined means all available planes. */
  allowedPlanes?: string[] | null;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

interface NavState {
  key: string;
  slice: number;
  zoom: number;
  pan: { x: number; y: number };
  brightness: number;
  contrast: number;
  invert: boolean;
}

function defaultsFor(key: string, initialSlice: number): NavState {
  return { key, slice: Math.max(0, Math.floor(initialSlice) || 0), zoom: 1, pan: { x: 0, y: 0 }, brightness: 0, contrast: 100, invert: false };
}

export function SliceViewer({
  viewerId,
  heading,
  slices,
  loading,
  error,
  onRetry,
  planes,
  plane,
  onPlaneChange,
  planeAvailability,
  overlay,
  overlayStatus,
  onInteract,
  onDrawn,
  onFramePainted,
  onUserSliceChange,
  initialSlice = 0,
  resetKey = "",
  compact = false,
  showHeader = true,
  controlsDisabled = false,
  allowedPlanes = null,
}: SliceViewerProps) {
  const stageRef = useRef<HTMLElement>(null);
  const titleId = `${viewerId}-title`;
  const seriesKey = slices
    ? `${slices.case_id}|${slices.plane}|${slices.view}|${slices.model_id ?? ""}|${slices.version ?? ""}|${slices.explain_id ?? ""}|${slices.shape.join("x")}|${resetKey}`
    : `none|${resetKey}`;
  const [nav, setNav] = useState<NavState>(() => defaultsFor(seriesKey, initialSlice));
  const activeNav = nav.key === seriesKey ? nav : defaultsFor(seriesKey, initialSlice);

  // Keep state in sync after a series/reset change so interactions start from the new baseline.
  useEffect(() => {
    setNav((prev) => (prev.key === seriesKey ? prev : defaultsFor(seriesKey, initialSlice)));
  }, [seriesKey, initialSlice]);

  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement) && document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (el.requestFullscreen) await el.requestFullscreen();
    } catch {
      /* fullscreen may be blocked by the browser */
    }
  }, []);

  const decoded = useMemo<{ volume: DecodedVolume | null; decodeError: string | null }>(() => {
    if (!slices) return { volume: null, decodeError: null };
    try {
      return { volume: decodeSlices(slices), decodeError: null };
    } catch {
      return { volume: null, decodeError: "The slice payload could not be decoded." };
    }
  }, [slices]);
  const volume = decoded.volume;
  const maxSlice = volume ? Math.max(0, volume.nSlices - 1) : 0;
  const safeSlice = clamp(activeNav.slice, 0, maxSlice);
  const zoom = activeNav.zoom;
  const pan = activeNav.pan;
  const brightness = activeNav.brightness;
  const contrast = activeNav.contrast;
  const invert = activeNav.invert;

  const verifiedOverlay = useMemo(() => {
    if (!overlay || !overlay.overlay || !overlayMatchesVolume(volume, overlay.overlay)) return null;
    return overlay;
  }, [overlay, volume]);

  const updateNav = useCallback(
    (patch: Partial<Omit<NavState, "key">>) => {
      setNav((prev) => {
        const base = prev.key === seriesKey ? prev : defaultsFor(seriesKey, initialSlice);
        return { ...base, ...patch };
      });
    },
    [seriesKey, initialSlice],
  );

  const frameRef = useRef<PaintedFrame>({ caseId: slices?.case_id ?? "", slice: 0, plane, view: slices?.view ?? "raw", overlay: false });
  frameRef.current = {
    caseId: slices?.case_id ?? "",
    slice: safeSlice,
    plane,
    view: slices?.view ?? "raw",
    modelId: slices?.model_id,
    version: slices?.version,
    explainId: slices?.explain_id ?? null,
    overlay: Boolean(verifiedOverlay),
  };
  const onDrawnRef = useRef(onDrawn);
  onDrawnRef.current = onDrawn;
  const onFramePaintedRef = useRef(onFramePainted);
  onFramePaintedRef.current = onFramePainted;
  const handleCanvasDrawn = useCallback(() => {
    onDrawnRef.current?.();
    onFramePaintedRef.current?.(frameRef.current);
  }, []);

  const changeSliceByUser = useCallback(
    (next: number) => {
      if (!volume || maxSlice === 0) return;
      const target = clamp(Math.round(next), 0, maxSlice);
      if (target === safeSlice) return;
      updateNav({ slice: target });
      onUserSliceChange?.(target);
      onInteract?.("slice");
    },
    [volume, maxSlice, safeSlice, updateNav, onUserSliceChange, onInteract],
  );

  const resetView = useCallback(() => {
    updateNav({ zoom: 1, pan: { x: 0, y: 0 } });
    onInteract?.("reset_view");
  }, [updateNav, onInteract]);

  const resetImage = useCallback(() => {
    updateNav({ zoom: 1, pan: { x: 0, y: 0 }, brightness: 0, contrast: 100, invert: false, slice: 0 });
    onInteract?.("reset_image");
  }, [updateNav, onInteract]);

  const onCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!volume || controlsDisabled) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      changeSliceByUser(safeSlice - 1);
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      changeSliceByUser(safeSlice + 1);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      updateNav({ zoom: clamp(zoom * 1.15, MIN_ZOOM, MAX_ZOOM) });
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      updateNav({ zoom: clamp(zoom / 1.15, MIN_ZOOM, MAX_ZOOM) });
    } else if (e.key === "0") {
      e.preventDefault();
      resetView();
    }
  };

  const planeTabs = planes.map((p) => ({
    id: p,
    label: planeName(p),
    tourId: `plane-${p}`,
    disabled: !planeAvailability[p] || (allowedPlanes !== null && !allowedPlanes.includes(p)),
    title: !planeAvailability[p] ? `${planeName(p)} plane is missing for this exam` : `Show ${planeName(p)} series`,
  }));

  const nSlices = slices?.n_slices ?? 0;
  const isModelView = slices?.view === "model";
  const retained = slices?.retained_indices ?? slices?.model_input?.retained_indices ?? null;
  const sourceSlices = slices?.source_slices ?? null;
  const modelCaption = isModelView && retained ? modelSliceLabel(retained, sourceSlices, safeSlice) : null;
  const sliceReadout = !slices
    ? ""
    : isModelView
      ? `${modelCaption}`
      : slices.view === "preprocessed"
        ? `Processed preview · slice ${safeSlice + 1} of ${nSlices}`
        : `Original · slice ${safeSlice + 1} of ${nSlices}`;
  const dimensionLine = !slices
    ? ""
    : isModelView
      ? `Original ${sourceSlices ?? "?"} × ${slices.shape[2]} × ${slices.shape[1]} → model ${slices.shape[0]} × ${slices.shape[1]} × ${slices.shape[2]}`
      : `${slices.shape[0]} × ${slices.shape[1]} × ${slices.shape[2]} · ${slices.shape[2]}×${slices.shape[1]} px`;
  const heightClass = compact ? "h-[210px] sm:h-[250px] lg:h-[290px]" : "h-[248px] sm:h-[320px] lg:h-[420px]";
  const ariaValueText = modelCaption ?? `Slice ${safeSlice + 1} of ${nSlices}`;

  return (
    <section ref={stageRef} aria-labelledby={titleId} className="viewer-stage min-w-0 rounded-md border border-line bg-surface">
      <h2 id={titleId} className="sr-only">
        {heading}
      </h2>
      {showHeader && (
        <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-line px-2.5 py-1.5 sm:px-3.5 sm:py-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <SegmentedTabs tabs={planeTabs} value={plane} onChange={onPlaneChange} ariaLabel={`${heading}: anatomical plane`} size="sm" />
            {slices && <span className="hidden truncate font-mono text-[10.5px] text-faint min-[420px]:inline">{dimensionLine}</span>}
          </div>
        </header>
      )}

      <div className="p-2 sm:p-3">
        {loading && (
          <div className={clsx("flex flex-col items-center justify-center gap-2 rounded-lg bg-[#04070d]", heightClass)}>
            <LoadingBlock label="Loading MRI slices" rows={2} className="w-44 [&>div]:!bg-slate-700" />
          </div>
        )}
        {!loading && error && <ErrorPanel error={error} onRetry={onRetry} title="Slices could not be loaded" className="min-h-[160px]" />}
        {!loading && !error && !slices && (
          <div className={clsx("flex items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface2 px-5 text-center text-[13px] text-muted", heightClass)}>
            Select a case to load its MRI series.
          </div>
        )}
        {!loading && !error && slices && decoded.decodeError && <ErrorPanel error={new Error(decoded.decodeError)} onRetry={onRetry} title="Decode error" />}
        {!loading && !error && slices && !decoded.decodeError && (
          <>
            <div className="relative">
              <MriCanvas
                volume={volume}
                slice={safeSlice}
                brightness={brightness}
                contrast={contrast}
                invert={invert}
                zoom={zoom}
                pan={pan}
                overlay={verifiedOverlay}
                onZoomChange={(z) => {
                  if (controlsDisabled) return;
                  updateNav({ zoom: z });
                  onInteract?.("zoom");
                }}
                onPanChange={(next) => {
                  if (controlsDisabled) return;
                  updateNav({ pan: next });
                }}
                onKeyDown={onCanvasKeyDown}
                onDrawn={handleCanvasDrawn}
                ariaLabel={`${heading}: ${planeName(slices.plane)} MRI series, ${ariaValueText}. Use Left and Right arrow keys to change slice, plus and minus to zoom, drag to pan.`}
                className={heightClass}
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <p className="min-w-0 text-[11.5px] leading-snug text-muted" aria-live="polite" data-tour="slice-caption">
                <span className="font-medium text-ink">{sliceReadout || "—"}</span>
                {slices && (
                  <span className="ml-1.5 hidden font-mono text-[10px] text-faint sm:inline">
                    {slices.view === "raw" ? "raw stored slices" : slices.view === "preprocessed" ? "generic preview" : "exact model stack"}
                  </span>
                )}
              </p>
              {verifiedOverlay && (
                <div className="flex shrink-0 items-center gap-1.5 text-[10px] text-muted">
                  <span>Low</span>
                  <span
                    className="h-2 w-20 rounded-full border border-line"
                    style={{ background: "linear-gradient(90deg, #000080, #0000ff, #00ffff, #00ff00, #ffff00, #ff0000, #800000)" }}
                    aria-hidden
                  />
                  <span>High model influence</span>
                </div>
              )}
            </div>
            {overlayStatus && <div className="mt-1 text-[11px] leading-snug text-muted">{overlayStatus}</div>}

            {/* Slice control stays directly under the image. Arrows work without dragging. */}
            <div className="mt-2.5 flex items-center gap-1.5 sm:gap-2.5" data-tour="slice-controls">
              <button
                type="button"
                onClick={() => changeSliceByUser(safeSlice - 1)}
                disabled={controlsDisabled || maxSlice === 0 || safeSlice <= 0}
                aria-label="Previous slice"
                data-tour="slice-prev"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:pointer-events-none disabled:opacity-35"
              >
                <ChevronLeft size={16} aria-hidden />
              </button>
              <label htmlFor={`${viewerId}-slice`} className="sr-only">
                Slice
              </label>
              <input
                id={`${viewerId}-slice`}
                type="range"
                min={0}
                max={maxSlice}
                step={1}
                value={safeSlice}
                onChange={(e) => changeSliceByUser(Number(e.target.value))}
                disabled={controlsDisabled || maxSlice === 0}
                aria-valuetext={ariaValueText}
                data-tour="slice-slider"
                className="h-1.5 min-w-0 flex-1 cursor-pointer"
                style={{ accentColor: "var(--teal)" }}
              />
              <button
                type="button"
                onClick={() => changeSliceByUser(safeSlice + 1)}
                disabled={controlsDisabled || maxSlice === 0 || safeSlice >= maxSlice}
                aria-label="Next slice"
                data-tour="slice-next"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:pointer-events-none disabled:opacity-35"
              >
                <ChevronRight size={16} aria-hidden />
              </button>
              <span className="tnum w-[74px] shrink-0 text-right font-mono text-[11px] text-ink" aria-hidden>
                {nSlices > 0 ? `${safeSlice + 1} / ${nSlices}` : "0 / 0"}
              </span>
            </div>

            {!controlsDisabled && (
            <details className="group mt-2.5 rounded border border-line bg-surface2/50 px-2.5 py-1.5 text-[11.5px]">
              <summary className="cursor-pointer select-none list-none font-medium text-muted hover:text-ink">
                <span className="inline-flex items-center gap-1.5">
                  Display, zoom and window controls
                  <span className="font-mono text-[10px] text-faint group-open:hidden">show</span>
                  <span className="hidden font-mono text-[10px] text-faint group-open:inline">hide</span>
                </span>
              </summary>
              <div className="mt-2 space-y-2 border-t border-line pt-2">
                <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <label htmlFor={`${viewerId}-brightness`} className="w-16 shrink-0 text-[11px] font-medium text-muted">
                      Brightness
                    </label>
                    <input
                      id={`${viewerId}-brightness`}
                      type="range"
                      min={-100}
                      max={100}
                      step={2}
                      value={brightness}
                      onChange={(e) => updateNav({ brightness: Number(e.target.value) })}
                      className="h-1.5 min-w-0 flex-1"
                    />
                    <span className="tnum w-9 shrink-0 text-right font-mono text-[10.5px] text-muted">{brightness > 0 ? `+${brightness}` : brightness}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor={`${viewerId}-contrast`} className="w-16 shrink-0 text-[11px] font-medium text-muted">
                      Contrast
                    </label>
                    <input
                      id={`${viewerId}-contrast`}
                      type="range"
                      min={50}
                      max={200}
                      step={5}
                      value={contrast}
                      onChange={(e) => updateNav({ contrast: Number(e.target.value) })}
                      className="h-1.5 min-w-0 flex-1"
                    />
                    <span className="tnum w-9 shrink-0 text-right font-mono text-[10.5px] text-muted">{contrast}%</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-line bg-surface px-2 py-1 text-[11.5px] font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={invert}
                      onChange={(e) => {
                        updateNav({ invert: e.target.checked });
                        onInteract?.("invert");
                      }}
                      className="h-3.5 w-3.5"
                    />
                    <FlipHorizontal2 size={12} className="text-muted" aria-hidden />
                    Invert
                  </label>
                  <div className="inline-flex items-center rounded border border-line bg-surface">
                    <button
                      type="button"
                      onClick={() => updateNav({ zoom: clamp(zoom / 1.15, MIN_ZOOM, MAX_ZOOM) })}
                      aria-label="Zoom out"
                      title="Zoom out (−)"
                      className="inline-flex h-7 w-7 items-center justify-center text-muted hover:bg-surface2 hover:text-ink"
                    >
                      <Minus size={13} aria-hidden />
                    </button>
                    <span className="tnum w-10 text-center font-mono text-[10.5px] text-muted" aria-live="polite">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => updateNav({ zoom: clamp(zoom * 1.15, MIN_ZOOM, MAX_ZOOM) })}
                      aria-label="Zoom in"
                      title="Zoom in (+)"
                      className="inline-flex h-7 w-7 items-center justify-center text-muted hover:bg-surface2 hover:text-ink"
                    >
                      <Plus size={13} aria-hidden />
                    </button>
                  </div>
                  <Button size="sm" variant="secondary" onClick={resetView} title="Reset zoom and pan (0)" className="h-7 px-2 text-[11.5px]">
                    <RotateCcw size={12} aria-hidden /> Reset view
                  </Button>
                  <Button size="sm" variant="secondary" onClick={resetImage} title="Reset display and slice" className="h-7 px-2 text-[11.5px]">
                    Reset image
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void toggleFullscreen()} aria-pressed={isFullscreen} className="ml-auto h-7 px-2 text-[11.5px]">
                    {isFullscreen ? <Minimize2 size={12} aria-hidden /> : <Maximize2 size={12} aria-hidden />}
                    {isFullscreen ? "Exit full screen" : "Full screen"}
                  </Button>
                </div>
                {slices?.preprocessing && isModelView && (
                  <p className="font-mono text-[10px] leading-relaxed text-faint">
                    Evaluation transform: {String(slices.preprocessing.intensity)} {Array.isArray(slices.preprocessing.percentile) ? `p${slices.preprocessing.percentile.join("–p")}` : ""} · at most{" "}
                    {String(slices.preprocessing.max_slices)} slices · {fmtNum(Number(slices.preprocessing.applied_input_size ?? slices.preprocessing.input_size ?? 0), 0)} px · augmentation off
                  </p>
                )}
              </div>
            </details>
            )}
          </>
        )}
      </div>
    </section>
  );
}
