"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { ImageOff } from "lucide-react";
import type { DecodedOverlay, DecodedVolume } from "@/lib/decode";
import { JET_LUT, applyWindow } from "@/lib/decode";
import { fitRect, overlayMatchesVolume } from "@/lib/viewerGeometry";

export interface OverlayLayer {
  overlay: DecodedOverlay;
  opacity: number; // 0..1
}

export interface MriCanvasProps {
  volume: DecodedVolume | null;
  slice: number;
  /** Window/level: brightness −100..100 (adds −0.5..0.5), contrast 50..200 (%). */
  brightness: number;
  contrast: number;
  invert: boolean;
  zoom: number;
  pan: { x: number; y: number };
  overlay?: OverlayLayer | null;
  onZoomChange?: (zoom: number) => void;
  onPanChange?: (pan: { x: number; y: number }) => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLDivElement>) => void;
  /** Called after the canvas has drawn a slice for a non-null volume. */
  onDrawn?: () => void;
  ariaLabel: string;
  placeholder?: React.ReactNode;
  className?: string;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 6;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Canvas MRI slice renderer.
 * Grayscale window/level + invert are computed per pixel into an offscreen
 * canvas, then composited to the visible canvas with zoom/pan. An optional
 * Grad-CAM heatmap layer (jet LUT) is drawn on top with the chosen opacity.
 */
export function MriCanvas({
  volume,
  slice,
  brightness,
  contrast,
  invert,
  zoom,
  pan,
  overlay,
  onZoomChange,
  onPanChange,
  onKeyDown,
  onDrawn,
  ariaLabel,
  placeholder,
  className,
}: MriCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const overRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const zoomCbRef = useRef(onZoomChange);
  zoomCbRef.current = onZoomChange;
  const onDrawnRef = useRef(onDrawn);
  onDrawnRef.current = onDrawn;
  const [dragging, setDragging] = useState(false);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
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
    if (!volume) return;

    const { width: w, height: h, nSlices } = volume;
    const s = clamp(Math.floor(slice), 0, Math.max(0, nSlices - 1));

    // 1. Grayscale slice with brightness/contrast/invert
    let base = baseRef.current;
    if (!base) {
      base = document.createElement("canvas");
      baseRef.current = base;
    }
    if (base.width !== w || base.height !== h) {
      base.width = w;
      base.height = h;
    }
    const bctx = base.getContext("2d");
    if (!bctx) return;
    const img = bctx.createImageData(w, h);
    const off = s * w * h;
    const add = (brightness / 100) * 0.5;
    const mult = contrast / 100;
    const out = img.data;
    for (let i = 0; i < w * h; i += 1) {
      const v = applyWindow(volume.data[off + i], add, mult, invert);
      const g = (v * 255 + 0.5) | 0;
      const j = i * 4;
      out[j] = g;
      out[j + 1] = g;
      out[j + 2] = g;
      out[j + 3] = 255;
    }
    bctx.putImageData(img, 0, 0);

    // 2. Optional heatmap overlay layer (jet LUT, transparent where heat = 0)
    // Fail closed: an overlay of a different shape or slice count is never drawn on this image.
    let over: HTMLCanvasElement | null = null;
    if (overlay && overlay.overlay && overlayMatchesVolume(volume, overlay.overlay)) {
      const ov = overlay.overlay;
      let oc = overRef.current;
      if (!oc) {
        oc = document.createElement("canvas");
        overRef.current = oc;
      }
      if (oc.width !== ov.width || oc.height !== ov.height) {
        oc.width = ov.width;
        oc.height = ov.height;
      }
      const octx = oc.getContext("2d");
      if (octx) {
        const oimg = octx.createImageData(ov.width, ov.height);
        const ooff = s * ov.width * ov.height;
        const od = oimg.data;
        for (let i = 0; i < ov.width * ov.height; i += 1) {
          const heat = ov.data[ooff + i];
          const j = i * 4;
          if (heat < 6) {
            od[j + 3] = 0;
            continue;
          }
          od[j] = JET_LUT[heat * 4];
          od[j + 1] = JET_LUT[heat * 4 + 1];
          od[j + 2] = JET_LUT[heat * 4 + 2];
          od[j + 3] = Math.min(255, 120 + heat);
        }
        octx.putImageData(oimg, 0, 0);
        over = oc;
      }
    }

    // 3. Composite with zoom/pan through the shared fit rectangle (same geometry as the overlay).
    const rect = fitRect(cw, ch, w, h, zoom, pan);
    const { x: dx, y: dy, width: dw, height: dh } = rect;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(base, dx, dy, dw, dh);
    if (over && overlay) {
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = clamp(overlay.opacity, 0, 1);
      ctx.drawImage(over, dx, dy, dw, dh);
      ctx.globalAlpha = prevAlpha;
    }
    // Subtle frame around the image area for orientation
    ctx.strokeStyle = "rgba(148,163,184,0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(dx + 0.5, dy + 0.5, Math.max(0, dw - 1), Math.max(0, dh - 1));
    onDrawnRef.current?.();
  }, [volume, slice, brightness, contrast, invert, zoom, pan, overlay]);

  // Redraw whenever inputs change
  useEffect(() => {
    draw();
  }, [draw]);

  // Redraw on container resize
  useEffect(() => {
    const el = containerRef.current;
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

  // Wheel zoom (non-passive so the page does not scroll while zooming)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!volume) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const next = clamp(zoomRef.current * factor, MIN_ZOOM, MAX_ZOOM);
      zoomCbRef.current?.(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [volume]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!volume || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    setDragging(true);
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    onPanChange?.({ x: d.panX + (e.clientX - d.x), y: d.panY + (e.clientY - d.y) });
  };
  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* pointer capture already released */
    }
  };

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => onZoomChange?.(1)}
      className={clsx(
        "viewer-canvas-wrap relative select-none overflow-hidden rounded-lg border border-line bg-[#04070d] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        volume ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-default",
        className,
      )}
      style={{ touchAction: "none" }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden />
      {!volume && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-xs text-slate-400">
          <ImageOff size={22} aria-hidden />
          {placeholder ?? "No slices loaded."}
        </div>
      )}
    </div>
  );
}

