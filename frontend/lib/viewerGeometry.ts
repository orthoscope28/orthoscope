/**
 * Shared display geometry for MRI slices and their overlay maps.
 *
 * The base image and the heatmap are drawn into the same fit rectangle with
 * the same zoom and pan. A verified overlay covers the exact model-input image
 * pixels; when both are mapped through `fitRect`, an asymmetric landmark at the
 * same normalized position stays aligned under zoom, pan, resize and differing
 * source resolutions (for example 64 px original -> 80 px preview).
 */
export interface FitRect {
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number;
  fit: number;
}

export interface Point {
  x: number;
  y: number;
}

export function clampNumber(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** Fit an image of `imageWidth x imageHeight` inside the container, then apply zoom and pan in CSS pixels. */
export function fitRect(
  containerWidth: number,
  containerHeight: number,
  imageWidth: number,
  imageHeight: number,
  zoom: number,
  pan: Point,
): FitRect {
  const cw = Math.max(0, containerWidth);
  const ch = Math.max(0, containerHeight);
  const iw = Math.max(1, imageWidth);
  const ih = Math.max(1, imageHeight);
  const fit = Math.min(cw / iw, ch / ih);
  const z = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const scale = fit * z;
  const width = iw * scale;
  const height = ih * scale;
  const px = Number.isFinite(pan.x) ? pan.x : 0;
  const py = Number.isFinite(pan.y) ? pan.y : 0;
  return {
    x: (cw - width) / 2 + px,
    y: (ch - height) / 2 + py,
    width,
    height,
    scale,
    fit,
  };
}

/** Map a pixel coordinate inside an image to canvas CSS coordinates using the fit rectangle. */
export function imagePixelToCanvas(imageX: number, imageY: number, imageWidth: number, imageHeight: number, rect: FitRect): Point {
  const w = Math.max(1, imageWidth);
  const h = Math.max(1, imageHeight);
  return {
    x: rect.x + (imageX / w) * rect.width,
    y: rect.y + (imageY / h) * rect.height,
  };
}

/** Map a normalized image position (u, v in [0, 1]) to canvas CSS coordinates. */
export function normalizedToCanvas(u: number, v: number, rect: FitRect): Point {
  return {
    x: rect.x + u * rect.width,
    y: rect.y + v * rect.height,
  };
}

/**
 * True when a heatmap layer can be composited pixel-for-pixel on the displayed
 * volume. Different shapes, slice counts or resolutions must fail closed.
 */
export function overlayMatchesVolume(
  volume: { nSlices: number; height: number; width: number } | null | undefined,
  overlay: { nSlices: number; height: number; width: number } | null | undefined,
): boolean {
  if (!volume || !overlay) return false;
  if (![volume.nSlices, volume.height, volume.width, overlay.nSlices, overlay.height, overlay.width].every((n) => Number.isInteger(n) && n > 0)) {
    return false;
  }
  return volume.nSlices === overlay.nSlices && volume.height === overlay.height && volume.width === overlay.width;
}
