import type { OverlayResponse, SlicesResponse } from "@/lib/api";

export interface DecodedVolume {
  nSlices: number;
  height: number;
  width: number;
  /** Normalised intensities in [0, 1], slice-major layout (S * H * W). */
  data: Float32Array;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Decode a slices payload: uint16 little-endian base64 -> float intensities in [0,1].
 * intensity = data_min + (u16 / 65535) * (data_max - data_min)
 */
export function decodeSlices(resp: SlicesResponse): DecodedVolume {
  const [s, h, w] = resp.shape;
  const bytes = base64ToBytes(resp.data);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const total = s * h * w;
  const out = new Float32Array(total);
  const lo = Number(resp.scale?.data_min ?? 0);
  const hiRaw = Number(resp.scale?.data_max ?? 1);
  const hi = hiRaw > lo ? hiRaw : lo + 1;
  const span = hi - lo;
  for (let i = 0; i < total; i += 1) {
    const v = view.getUint16(i * 2, true);
    const val = lo + (v / 65535) * span;
    out[i] = val < 0 ? 0 : val > 1 ? 1 : val;
  }
  return { nSlices: s, height: h, width: w, data: out };
}

export interface DecodedOverlay {
  nSlices: number;
  height: number;
  width: number;
  /** uint8 heat intensities 0..255, slice-major layout (S * H * W). */
  data: Uint8Array;
}

export function decodeOverlay(resp: OverlayResponse): DecodedOverlay {
  const [s, h, w] = resp.shape;
  const bytes = base64ToBytes(resp.heatmaps);
  const total = s * h * w;
  const out = new Uint8Array(total);
  out.set(bytes.subarray(0, Math.min(total, bytes.length)));
  return { nSlices: s, height: h, width: w, data: out };
}

/** Jet-like colormap LUT (256 RGBA entries) used for Grad-CAM overlays. */
export const JET_LUT: Uint8ClampedArray = (() => {
  const lut = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i += 1) {
    const v = i / 255;
    const r = Math.round(255 * Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 3))));
    const g = Math.round(255 * Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 2))));
    const b = Math.round(255 * Math.max(0, Math.min(1, 1.5 - Math.abs(4 * v - 1))));
    lut[i * 4] = r;
    lut[i * 4 + 1] = g;
    lut[i * 4 + 2] = b;
    lut[i * 4 + 3] = 255;
  }
  return lut;
})();

/** Map a 0..1 intensity through brightness (add) and contrast (multiplier). */
export function applyWindow(value: number, brightness: number, contrast: number, invert: boolean): number {
  let v = value * contrast + brightness;
  if (v < 0) v = 0;
  else if (v > 1) v = 1;
  if (invert) v = 1 - v;
  return v;
}
