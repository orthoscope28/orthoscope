/**
 * Canvas rendering for the Slice atlas. Ported from the supplied viewer template.
 *
 * CT: 8-bit grayscale display only. No HU values or measurements are drawn.
 * Models: categorical component colors. No orientation letters are drawn.
 * The active slice is drawn at native resolution into an offscreen canvas and
 * then fitted with aspect ratio preserved. All three views share one XYZ cursor.
 */
import {
  MESH_COLORS,
  orientationLetters,
  planeAxes,
  voxelStep,
  type AtlasAxis,
  type AtlasCursor,
  type AtlasKind,
  type AtlasShape,
  type AtlasSliceLayout,
} from "@/lib/atlas";

export interface AtlasDrawInput {
  canvas: HTMLCanvasElement;
  data: Uint8Array;
  kind: AtlasKind;
  shape: AtlasShape;
  cursor: AtlasCursor;
  axis: AtlasAxis;
  large: boolean;
  guides: boolean;
}

export interface AtlasDrawResult {
  visible: boolean;
  layout: AtlasSliceLayout | null;
}

let scratch: HTMLCanvasElement | null = null;

function getScratch(): HTMLCanvasElement {
  if (!scratch) scratch = document.createElement("canvas");
  return scratch;
}

/** Clear a canvas so no stale image remains (for example while a new pack loads). */
export function clearAtlasCanvas(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  canvas.width = 1;
  canvas.height = 1;
}

export function drawAtlasSlice(input: AtlasDrawInput): AtlasDrawResult {
  const { canvas, data, kind, shape, cursor, axis, large, guides } = input;
  const [u, v] = planeAxes(axis);
  const W = shape[u];
  const H = shape[v];
  const step = voxelStep(shape);
  const base = cursor[axis] * step[axis];

  const off = getScratch();
  off.width = W;
  off.height = H;
  const octx = off.getContext("2d");
  if (!octx) return { visible: false, layout: null };
  const pix = octx.createImageData(W, H);
  let visible = false;
  if (kind === "ct") {
    for (let y = 0; y < H; y += 1) {
      const row = base + (H - 1 - y) * step[v];
      for (let x = 0; x < W; x += 1) {
        const t = data[row + x * step[u]];
        if (!t) continue;
        visible = true;
        const k = (y * W + x) * 4;
        pix.data[k] = t;
        pix.data[k + 1] = t;
        pix.data[k + 2] = t;
        pix.data[k + 3] = 255;
      }
    }
  } else {
    for (let y = 0; y < H; y += 1) {
      const row = base + (H - 1 - y) * step[v];
      for (let x = 0; x < W; x += 1) {
        const t = data[row + x * step[u]];
        if (!t) continue;
        visible = true;
        const rgb = MESH_COLORS[(t - 1) % MESH_COLORS.length];
        const k = (y * W + x) * 4;
        pix.data[k] = rgb[0];
        pix.data[k + 1] = rgb[1];
        pix.data[k + 2] = rgb[2];
        pix.data[k + 3] = 255;
      }
    }
  }
  octx.putImageData(pix, 0, 0);

  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w < 1 || h < 1) return { visible, layout: null };
  const dpr = Math.min(2, typeof devicePixelRatio === "number" && devicePixelRatio > 0 ? devicePixelRatio : 1);
  const cw = Math.round(w * dpr);
  const ch = Math.round(h * dpr);
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return { visible, layout: null };
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#050b0e";
  ctx.fillRect(0, 0, w, h);

  const pad = large ? 24 : 10;
  const bottomPad = large ? pad : pad + 8;
  const scale = Math.max(0.01, Math.min((w - pad * 2) / W, (h - pad - bottomPad) / H));
  const drawW = W * scale;
  const drawH = H * scale;
  const x0 = (w - drawW) / 2;
  const y0 = large ? (h - drawH) / 2 : (h - drawH) / 2 - 2;
  ctx.imageSmoothingEnabled = scale < 1;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(off, x0, y0, drawW, drawH);

  // Quiet frame around the slice.
  ctx.strokeStyle = "rgba(148, 190, 184, 0.22)";
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.max(0, Math.round(drawW) - 1), Math.max(0, Math.round(drawH) - 1));

  if (guides) {
    const gx = x0 + (cursor[u] + 0.5) * scale;
    const gy = y0 + (H - cursor[v] - 0.5) * scale;
    ctx.save();
    ctx.strokeStyle = "rgba(121, 229, 205, 0.68)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(gx) + 0.5, y0);
    ctx.lineTo(Math.round(gx) + 0.5, y0 + drawH);
    ctx.moveTo(x0, Math.round(gy) + 0.5);
    ctx.lineTo(x0 + drawW, Math.round(gy) + 0.5);
    ctx.stroke();
    ctx.restore();
  }

  if (large) {
    for (const letter of orientationLetters(kind, axis)) {
      ctx.fillStyle = "#a9ccca";
      ctx.font = '600 12px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (letter.position === "left") ctx.fillText(letter.text, 12, h / 2);
      else if (letter.position === "right") ctx.fillText(letter.text, w - 12, h / 2);
      else if (letter.position === "top") ctx.fillText(letter.text, w / 2, 13);
      else ctx.fillText(letter.text, w / 2, h - 12);
    }
  }

  return {
    visible,
    layout: { u, v, W, H, x0, y0, scale, dpr },
  };
}

/** Draw only one slice at its native aspect for small previews (Home). */
export function drawAtlasPreview(
  canvas: HTMLCanvasElement,
  data: Uint8Array,
  entry: { kind: AtlasKind; shape: AtlasShape; cursor: AtlasCursor; axis: AtlasAxis },
): boolean {
  const result = drawAtlasSlice({
    canvas,
    data,
    kind: entry.kind,
    shape: entry.shape,
    cursor: entry.cursor,
    axis: entry.axis,
    large: true,
    guides: false,
  });
  return result.visible;
}
