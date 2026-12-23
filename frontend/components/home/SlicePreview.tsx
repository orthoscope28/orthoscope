"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useApi } from "@/lib/hooks";
import { decodeSlices, type DecodedVolume } from "@/lib/decode";
import { track } from "@/lib/analytics";
import type { ApiError, SlicesResponse } from "@/lib/api";
import type { CapabilitiesResponse } from "@/lib/releaseTypes";
import { planeName } from "@/lib/labels";

export interface HomePreviewState {
  caseId: string;
  plane: string;
  slice: number;
  total: number;
}

export interface HomeSlicePreviewProps {
  caps: CapabilitiesResponse | null;
  capsLoading: boolean;
  capsError: ApiError | null;
  onRetry: () => void;
  /** Reports the currently displayed case, plane and 0-based slice so primary actions start there. */
  onSliceStateChange?: (info: HomePreviewState | null) => void;
}

/**
 * Working scrub-through preview of the permitted synthetic knee series.
 * The image is a computer-generated phantom, clearly labelled; it is not a patient scan.
 */
export function HomeSlicePreview({ caps, capsLoading, capsError, onRetry, onSliceStateChange }: HomeSlicePreviewProps) {
  const sample = caps?.sample_case ?? null;
  const preferredPlane = sample?.planes_available.includes("sagittal") ? "sagittal" : (sample?.planes_available[0] ?? "sagittal");
  const tourPlane = caps?.tour?.case_id === sample?.case_id ? caps?.tour?.plane : null;
  const plane = tourPlane && sample?.planes_available.includes(tourPlane) ? tourPlane : preferredPlane;
  const slicesPath = sample ? `/api/research-cases/${encodeURIComponent(sample.case_id)}/slices?plane=${encodeURIComponent(plane)}&view=raw` : null;
  const slicesRes = useApi<SlicesResponse>(slicesPath);

  const decoded = useMemo<DecodedVolume | null>(() => {
    if (!slicesRes.data) return null;
    try {
      return decodeSlices(slicesRes.data);
    } catch {
      return null;
    }
  }, [slicesRes.data]);

  const [slice, setSlice] = useState(0);
  const initialSliceSet = useRef(false);
  useEffect(() => {
    if (!decoded) return;
    if (!initialSliceSet.current) {
      // Open on a middle slice so the first frame already shows knee structure instead of an empty end slice.
      initialSliceSet.current = true;
      setSlice(Math.floor(decoded.nSlices / 2));
    }
  }, [decoded]);

  const maxSlice = decoded ? Math.max(0, decoded.nSlices - 1) : 0;
  const safeSlice = Math.max(0, Math.min(slice, maxSlice));

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onDrawnRef = useRef<() => void>(() => {});
  const renderedKeyRef = useRef<string>("");
  const changedRef = useRef(false);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const cw = wrap.clientWidth;
    const ch = wrap.clientHeight;
    if (cw < 2 || ch < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pxW = Math.round(cw * dpr);
    const pxH = Math.round(ch * dpr);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#04070d";
    ctx.fillRect(0, 0, cw, ch);
    if (!decoded) return;
    const { width: w, height: h } = decoded;
    const s = Math.max(0, Math.min(safeSlice, decoded.nSlices - 1));
    const off = s * w * h;
    const base = document.createElement("canvas");
    base.width = w;
    base.height = h;
    const bctx = base.getContext("2d");
    if (!bctx) return;
    const img = bctx.createImageData(w, h);
    for (let i = 0; i < w * h; i += 1) {
      const v = decoded.data[off + i];
      const g = (Math.max(0, Math.min(1, v)) * 255 + 0.5) | 0;
      const j = i * 4;
      img.data[j] = g;
      img.data[j + 1] = g;
      img.data[j + 2] = g;
      img.data[j + 3] = 255;
    }
    bctx.putImageData(img, 0, 0);
    const pad = 10;
    const fit = Math.min((cw - pad * 2) / w, (ch - pad * 2) / h);
    const dw = w * fit;
    const dh = h * fit;
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(base, dx, dy, dw, dh);
    ctx.strokeStyle = "rgba(148,163,184,0.28)";
    ctx.lineWidth = 1;
    ctx.strokeRect(dx + 0.5, dy + 0.5, Math.max(0, dw - 1), Math.max(0, dh - 1));
    onDrawnRef.current();
  }, [decoded, safeSlice]);

  onDrawnRef.current = () => {
    if (!decoded || !slicesRes.data || !sample) return;
    const key = `${sample.case_id}|${plane}|${decoded.nSlices}`;
    if (renderedKeyRef.current === key) return;
    renderedKeyRef.current = key;
    track("image_rendered", "overview", { surface_detail: "home_preview", plane, slice: safeSlice + 1 });
  };

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [draw]);

  const setSliceByUser = (next: number) => {
    if (!decoded) return;
    setSlice(Math.max(0, Math.min(next, maxSlice)));
    if (!changedRef.current) {
      changedRef.current = true;
      track("view_changed", "overview", { change: "slice" });
    }
  };

  const explorations = caps?.explorations;

  useEffect(() => {
    if (!onSliceStateChange) return;
    if (!sample || !decoded) {
      onSliceStateChange(null);
      return;
    }
    onSliceStateChange({ caseId: sample.case_id, plane, slice: safeSlice, total: decoded.nSlices });
  }, [onSliceStateChange, sample, decoded, plane, safeSlice]);

  return (
    <div className="min-w-0">
      <div className="overflow-hidden rounded-md border border-line-strong bg-canvas text-canvas-ink">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-white/10 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] sm:px-4">
          <span className="text-[#6cc4b6]">Simulated scan · education only</span>
          <span className="text-canvas-ink/65">Synthetic knee MRI · not a patient scan</span>
        </div>

        <div
          ref={wrapRef}
          role="img"
          aria-label={
            decoded
              ? `Simulated knee MRI preview, ${planeName(plane)} plane, slice ${safeSlice + 1} of ${decoded.nSlices}. Computer-generated phantom, not a patient scan.`
              : "Simulated knee MRI preview. No image is loaded."
          }
          className="relative h-[208px] w-full sm:h-[272px]"
        >
          <canvas ref={canvasRef} className="block h-full w-full" aria-hidden />
          {!decoded && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-[12px] text-canvas-ink/70">
              {capsError ? (
                <>
                  <span>The demo preview could not be loaded.</span>
                  <button type="button" onClick={onRetry} className="rounded border border-white/20 px-2.5 py-1 text-[11.5px] font-medium text-canvas-ink hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6cc4b6]">
                    Retry
                  </button>
                </>
              ) : capsLoading || (sample && (slicesRes.loading || (!slicesRes.error && !decoded))) ? (
                <span>Loading a simulated slice…</span>
              ) : slicesRes.error ? (
                <>
                  <span>The simulated series could not be loaded.</span>
                  <button type="button" onClick={slicesRes.reload} className="rounded border border-white/20 px-2.5 py-1 text-[11.5px] font-medium text-canvas-ink hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6cc4b6]">
                    Retry
                  </button>
                </>
              ) : (
                <span>No synthetic demo series is loaded on this server. The lessons still work as text.</span>
              )}
            </div>
          )}
          {decoded && (
            <>
              <span className="pointer-events-none absolute left-3 top-3 h-3 w-3 border-l border-t border-canvas-ink/40" aria-hidden />
              <span className="pointer-events-none absolute right-3 top-3 h-3 w-3 border-r border-t border-canvas-ink/40" aria-hidden />
              <span className="pointer-events-none absolute bottom-3 left-3 h-3 w-3 border-b border-l border-canvas-ink/40" aria-hidden />
              <span className="pointer-events-none absolute bottom-3 right-3 h-3 w-3 border-b border-r border-canvas-ink/40" aria-hidden />
            </>
          )}
        </div>

        <div className="border-t border-white/10 px-4 py-3">
          {decoded ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSliceByUser(safeSlice - 1)}
                disabled={safeSlice <= 0}
                aria-label="Previous slice"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-white/15 text-canvas-ink hover:bg-white/10 disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6cc4b6]"
              >
                <ChevronLeft size={15} aria-hidden />
              </button>
              <label htmlFor="home-preview-slice" className="sr-only">
                Slice
              </label>
              <input
                id="home-preview-slice"
                type="range"
                min={0}
                max={maxSlice}
                step={1}
                value={safeSlice}
                onChange={(e) => setSliceByUser(Number(e.target.value))}
                disabled={maxSlice === 0}
                aria-valuetext={`Slice ${safeSlice + 1} of ${decoded.nSlices}`}
                className="h-1.5 min-w-0 flex-1 cursor-pointer"
                style={{ accentColor: "#6cc4b6" }}
              />
              <button
                type="button"
                onClick={() => setSliceByUser(safeSlice + 1)}
                disabled={safeSlice >= maxSlice}
                aria-label="Next slice"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-white/15 text-canvas-ink hover:bg-white/10 disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6cc4b6]"
              >
                <ChevronRight size={15} aria-hidden />
              </button>
              <span className="tnum w-[86px] shrink-0 text-right font-mono text-[11px] text-canvas-ink/80" aria-live="polite">
                Slice {safeSlice + 1} / {decoded.nSlices}
              </span>
            </div>
          ) : (
            <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-canvas-ink/40">Slice control unavailable</div>
          )}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-canvas-ink/65">
            <span>
              Synthetic MRNet-format fixture · {planeName(plane)} plane{sample ? ` · exam ${sample.exam_id}` : ""}
            </span>
            {explorations?.sample_scan_hint && <span className="text-canvas-ink/75">{explorations.sample_scan_hint}</span>}
          </div>
        </div>
      </div>

      {/* The primary actions live in the hero next to this preview. */}
      <p className="mt-2.5 max-w-md text-[11px] leading-relaxed text-muted">
        Synthetic fixture · research and education only; not for diagnosis. This preview shows the stored slices before a model reads them.
        {explorations?.sample_scan_hint ? ` ${explorations.sample_scan_hint}` : ""}
      </p>
    </div>
  );
}
