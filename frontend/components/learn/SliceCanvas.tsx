"use client";

import { useCallback, useEffect, useRef } from "react";
import { clsx } from "clsx";
import { ImageOff } from "lucide-react";
import type { DecodedOverlay, DecodedVolume } from "@/lib/decode";
import { JET_LUT } from "@/lib/decode";
import { fitRect, overlayMatchesVolume } from "@/lib/viewerGeometry";

export interface SliceCanvasProps {
  volume: DecodedVolume | null;
  slice: number;
  overlay?: DecodedOverlay | null;
  overlayOn?: boolean;
  overlayOpacity?: number;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  /** Called after every completed paint (used for first-image and verified-overlay events). */
  onDrawn?: () => void;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Read-only slice renderer for lessons: grayscale phantom slice, optional
 * Grad-CAM heatmap layer (jet colours, transparent where heat = 0), always
 * fitted inside a square dark stage. Interaction lives in separate buttons,
 * range and number inputs so keyboard and assistive-technology users have
 * non-drag alternatives.
 */
export function SliceCanvas({ volume, slice, overlay, overlayOn, overlayOpacity = 0.62, ariaLabel, placeholder, className, onDrawn }: SliceCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const overRef = useRef<HTMLCanvasElement | null>(null);
  const onDrawnRef = useRef(onDrawn);
  onDrawnRef.current = onDrawn;

  const draw = useCallback(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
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
    if (!volume) return;

    const { width: w, height: h, nSlices } = volume;
    const s = clamp(Math.floor(slice), 0, Math.max(0, nSlices - 1));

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
    const out = img.data;
    for (let i = 0; i < w * h; i += 1) {
      const raw = volume.data[off + i];
      const v = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      const g = (v * 255 + 0.5) | 0;
      const j = i * 4;
      out[j] = g;
      out[j + 1] = g;
      out[j + 2] = g;
      out[j + 3] = 255;
    }
    bctx.putImageData(img, 0, 0);

    // Fail closed: an overlay with a different shape/slice count is never drawn on this image.
    let over: HTMLCanvasElement | null = null;
    if (overlayOn && overlay && overlayMatchesVolume(volume, overlay)) {
      const ov = overlay;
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

    const rect = fitRect(cw, ch, w, h, 1, { x: 0, y: 0 });
    const { x: dx, y: dy, width: dw, height: dh } = rect;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(base, dx, dy, dw, dh);
    if (over && overlayOn) {
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = clamp(overlayOpacity, 0, 1);
      ctx.drawImage(over, dx, dy, dw, dh);
      ctx.globalAlpha = prev;
    }
    ctx.strokeStyle = "rgba(148,163,184,0.3)";
    ctx.lineWidth = 1;
    ctx.strokeRect(dx + 0.5, dy + 0.5, Math.max(0, dw - 1), Math.max(0, dh - 1));
    onDrawnRef.current?.();
  }, [volume, slice, overlay, overlayOn, overlayOpacity]);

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

  return (
    <div ref={wrapRef} className={clsx("relative aspect-square w-full overflow-hidden rounded-md border border-line bg-[#04070d]", className)}>
      <canvas ref={canvasRef} role="img" aria-label={ariaLabel} className="block h-full w-full" />
      {!volume && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 px-5 text-center text-xs text-canvas-ink/70">
          <ImageOff size={20} aria-hidden />
          {placeholder ?? "No slice loaded."}
        </div>
      )}
    </div>
  );
}

/**
 * Original schematic used only when no stored model explanation exists on this
 * server. It is explicitly labelled as a concept drawing, not a scan or model output.
 */
export function ConceptualOverlay() {
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-md border border-line bg-[#04070d]">
      <svg
        viewBox="0 0 200 200"
        role="img"
        aria-label="Conceptual schematic: a grey simulated phantom outline with an orange blob that represents a simulated model-sensitivity region. Not a patient image and not real model output."
        className="block h-full w-full"
      >
        <defs>
          <radialGradient id="learn-conceptual-blob" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffe066" stopOpacity="0.85" />
            <stop offset="45%" stopColor="#ff8c1a" stopOpacity="0.62" />
            <stop offset="100%" stopColor="#ff3b30" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="200" height="200" fill="#04070d" />
        {[40, 80, 120, 160].map((p) => (
          <g key={p} stroke="#d9e3df" strokeOpacity="0.08">
            <line x1={p} y1="10" x2={p} y2="190" />
            <line x1="10" y1={p} x2="190" y2={p} />
          </g>
        ))}
        <ellipse cx="100" cy="104" rx="62" ry="44" fill="#c9d2ce" fillOpacity="0.72" />
        <ellipse cx="100" cy="104" rx="50" ry="33" fill="#98a39e" fillOpacity="0.65" />
        <ellipse cx="86" cy="102" rx="17" ry="12" fill="#e7ece9" fillOpacity="0.55" />
        <ellipse cx="118" cy="108" rx="20" ry="13" fill="#77817c" fillOpacity="0.8" />
        <circle cx="132" cy="82" r="34" fill="url(#learn-conceptual-blob)" />
        <ellipse cx="132" cy="82" rx="34" ry="34" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="3 4" />
        <rect x="10" y="10" width="180" height="20" rx="3" fill="#04070d" fillOpacity="0.6" />
        <text x="18" y="24" fill="#d9e3df" fillOpacity="0.85" fontFamily="ui-monospace, monospace" fontSize="8.5" letterSpacing="0.6">
          CONCEPTUAL · simulated sensitivity blob
        </text>
        <text x="100" y="184" textAnchor="middle" fill="#d9e3df" fillOpacity="0.7" fontFamily="ui-monospace, monospace" fontSize="8">
          schematic — not a scan, not model output
        </text>
      </svg>
    </div>
  );
}
