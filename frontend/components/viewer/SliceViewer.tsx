"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { FlipHorizontal2, Maximize2, Minus, Plus, RotateCcw, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { MriCanvas, type OverlayLayer } from "@/components/viewer/MriCanvas";
import type { ApiError, SlicesResponse } from "@/lib/api";
import { fmtNum } from "@/lib/format";
import { planeName } from "@/lib/labels";
import { decodeSlices, type DecodedVolume } from "@/lib/decode";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 6;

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
  compact?: boolean;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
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
  compact = false,
}: SliceViewerProps) {
  const [slice, setSlice] = useState(0);
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(100);
  const [invert, setInvert] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stageRef = useRef<HTMLElement>(null);
  const titleId = `${viewerId}-title`;

  const decoded = useMemo<{ volume: DecodedVolume | null; decodeError: string | null }>(() => {
    if (!slices) return { volume: null, decodeError: null };
    try {
      return { volume: decodeSlices(slices), decodeError: null };
    } catch {
      return { volume: null, decodeError: "The slice payload could not be decoded." };
    }
  }, [slices]);
  const volume = decoded.volume;

  // Reset navigation when the loaded series changes (case / plane / view / overlay size)
  useEffect(() => {
    setSlice(0);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [slices]);

  // Track fullscreen state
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

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    onInteract?.("reset_view");
  }, [onInteract]);

  const resetImage = useCallback(() => {
    setBrightness(0);
    setContrast(100);
    setInvert(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSlice(0);
    onInteract?.("reset_image");
  }, [onInteract]);

  const maxSlice = volume ? Math.max(0, volume.nSlices - 1) : 0;
  const safeSlice = clamp(slice, 0, maxSlice);
  const setSliceSafe = useCallback(
    (next: number) => {
      setSlice(clamp(next, 0, maxSlice));
      onInteract?.("slice");
    },
    [maxSlice, onInteract],
  );

  const onCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!volume) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      setSliceSafe(safeSlice - 1);
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      setSliceSafe(safeSlice + 1);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      setZoom((z) => clamp(z * 1.15, MIN_ZOOM, MAX_ZOOM));
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      setZoom((z) => clamp(z / 1.15, MIN_ZOOM, MAX_ZOOM));
    } else if (e.key === "0") {
      e.preventDefault();
      resetView();
    }
  };

  const planeTabs = planes.map((p) => ({
    id: p,
    label: planeName(p),
    disabled: !planeAvailability[p],
    title: planeAvailability[p] ? `Show ${planeName(p)} series` : `${planeName(p)} plane is missing for this exam`,
  }));

  const nSlices = slices?.n_slices ?? 0;

  return (
    <section ref={stageRef} aria-labelledby={titleId} className="viewer-stage flex flex-col rounded-xl border border-line bg-surface card-shadow">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 id={titleId} className="text-[13px] font-semibold text-ink">
            {heading}
          </h3>
          {slices && (
            <span className="truncate text-[11px] text-muted">
              {slices.view === "preprocessed" ? "Preprocessed" : "Raw"} · {slices.shape[2]}×{slices.shape[1]} px · {fmtNum(slices.intensity.max - slices.intensity.min, 2)} intensity range
            </span>
          )}
        </div>
        <SegmentedTabs tabs={planeTabs} value={plane} onChange={(p) => onPlaneChange(p)} ariaLabel={`${heading}: anatomical plane`} size="sm" />
      </header>

      <div className="relative flex-1 p-3">
        {loading && (
          <div className={clsx("flex flex-col items-center justify-center gap-3 rounded-lg border border-line bg-[#04070d]", compact ? "h-[340px]" : "h-[420px] lg:h-[500px]")}>
            <LoadingBlock label="Loading MRI slices" rows={2} className="w-48 [&>div]:!bg-slate-700" />
            <span className="text-xs text-slate-400">Loading slices…</span>
          </div>
        )}
        {!loading && error && <ErrorPanel error={error} onRetry={onRetry} title="Slices could not be loaded" className="min-h-[200px]" />}
        {!loading && !error && !slices && (
          <div className={clsx("flex items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface2 px-6 text-center text-[13px] text-muted", compact ? "h-[340px]" : "h-[420px] lg:h-[500px]")}>
            Select a research case to start viewing its MRI series.
          </div>
        )}
        {!loading && !error && slices && decoded.decodeError && <ErrorPanel error={new Error(decoded.decodeError)} onRetry={onRetry} title="Decode error" />}
        {!loading && !error && slices && !decoded.decodeError && (
          <>
            <MriCanvas
              volume={volume}
              slice={safeSlice}
              brightness={brightness}
              contrast={contrast}
              invert={invert}
              zoom={zoom}
              pan={pan}
              overlay={overlay ?? null}
              onZoomChange={(z) => {
                setZoom(z);
                onInteract?.("zoom");
              }}
              onPanChange={setPan}
              onKeyDown={onCanvasKeyDown}
              ariaLabel={`${heading}: ${planeName(slices.plane)} MRI series, slice ${safeSlice + 1} of ${nSlices}. Use Left and Right arrow keys to change slice, plus and minus to zoom, drag to pan.`}
              className={compact ? "h-[340px]" : "h-[420px] lg:h-[500px]"}
            />
            {overlay?.overlay && (
              <div className="mt-2 flex items-center justify-end gap-2 text-[10.5px] text-muted">
                <span>Low</span>
                <span
                  className="h-2 w-28 rounded-full border border-line"
                  style={{ background: "linear-gradient(90deg, #000080, #0000ff, #00ffff, #00ff00, #ffff00, #ff0000, #800000)" }}
                  aria-hidden
                />
                <span>High model influence</span>
              </div>
            )}
          </>
        )}
      </div>

      {slices && !error && (
        <div className="space-y-3 border-t border-line px-3.5 py-3">
          {/* Slice navigation */}
          <div className="flex items-center gap-3">
            <label htmlFor={`${viewerId}-slice`} className="w-12 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-faint">
              Slice
            </label>
            <input
              id={`${viewerId}-slice`}
              type="range"
              min={0}
              max={maxSlice}
              step={1}
              value={safeSlice}
              onChange={(e) => setSliceSafe(Number(e.target.value))}
              disabled={maxSlice === 0}
              aria-valuetext={`Slice ${safeSlice + 1} of ${nSlices}`}
              className="h-1.5 flex-1"
            />
            <span className="tnum w-24 shrink-0 text-right font-mono text-xs text-ink" aria-live="polite">
              {nSlices > 0 ? `${safeSlice + 1} / ${nSlices}` : "0 / 0"}
            </span>
          </div>
          {overlayStatus && <div className="text-[11px] leading-snug text-muted">{overlayStatus}</div>}

          {/* Window / level controls */}
          <div className="grid gap-x-5 gap-y-2.5 sm:grid-cols-2">
            <div className="flex items-center gap-2.5">
              <label htmlFor={`${viewerId}-brightness`} className="w-16 shrink-0 text-[11px] font-semibold text-muted">
                Brightness
              </label>
              <input
                id={`${viewerId}-brightness`}
                type="range"
                min={-100}
                max={100}
                step={2}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="h-1.5 flex-1"
              />
              <span className="tnum w-10 shrink-0 text-right font-mono text-[11px] text-muted">{brightness > 0 ? `+${brightness}` : brightness}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <label htmlFor={`${viewerId}-contrast`} className="w-16 shrink-0 text-[11px] font-semibold text-muted">
                Contrast
              </label>
              <input
                id={`${viewerId}-contrast`}
                type="range"
                min={50}
                max={200}
                step={5}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="h-1.5 flex-1"
              />
              <span className="tnum w-10 shrink-0 text-right font-mono text-[11px] text-muted">{contrast}%</span>
            </div>
          </div>

          {/* Action row */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface2 px-2.5 py-1.5 text-xs font-medium text-ink">
              <input type="checkbox" checked={invert} onChange={(e) => { setInvert(e.target.checked); onInteract?.("invert"); }} className="h-3.5 w-3.5" />
              <FlipHorizontal2 size={13} className="text-muted" aria-hidden />
              Inverted grayscale
            </label>
            <div className="inline-flex items-center rounded-lg border border-line bg-surface2">
              <button type="button" onClick={() => setZoom((z) => clamp(z / 1.15, MIN_ZOOM, MAX_ZOOM))} aria-label="Zoom out" title="Zoom out (−)" className="inline-flex h-8 w-8 items-center justify-center rounded-l-lg text-muted hover:bg-surface3 hover:text-ink">
                <Minus size={14} aria-hidden />
              </button>
              <span className="tnum w-12 text-center font-mono text-[11px] text-muted" aria-live="polite">
                {Math.round(zoom * 100)}%
              </span>
              <button type="button" onClick={() => setZoom((z) => clamp(z * 1.15, MIN_ZOOM, MAX_ZOOM))} aria-label="Zoom in" title="Zoom in (+)" className="inline-flex h-8 w-8 items-center justify-center rounded-r-lg text-muted hover:bg-surface3 hover:text-ink">
                <Plus size={14} aria-hidden />
              </button>
            </div>
            <Button size="sm" variant="secondary" onClick={resetView} title="Reset zoom and pan (0)">
              <RotateCcw size={13} aria-hidden /> Reset view
            </Button>
            <Button size="sm" variant="secondary" onClick={resetImage} title="Reset brightness, contrast, invert, zoom, pan and slice">
              Reset image
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void toggleFullscreen()} aria-pressed={isFullscreen} className="ml-auto">
              {isFullscreen ? <Minimize2 size={13} aria-hidden /> : <Maximize2 size={13} aria-hidden />}
              {isFullscreen ? "Exit full screen" : "Full screen"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
