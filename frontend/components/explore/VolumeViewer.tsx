"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Eye, EyeOff, Info, RotateCcw, Search, ZoomIn } from "lucide-react";
import { clsx } from "clsx";
import { licenseTextHref } from "@/lib/referenceImages";
import { track, trackOnce } from "@/lib/analytics";
import {
  formatMm,
  volumeById,
  type VolumeDef,
  type VolumeStructure,
} from "@/lib/volumes";
import { Volume3D } from "@/components/explore/Volume3D";

type PlaneId = "axial" | "coronal" | "sagittal";
type OverlayMode = "fill" | "outline" | "off";
type Layout = "triple" | PlaneId;

const PLANES: Array<{ id: PlaneId; label: string; axis: 0 | 1 | 2; axisName: string }> = [
  { id: "axial", label: "Axial", axis: 2, axisName: "z (inferior to superior)" },
  { id: "coronal", label: "Coronal", axis: 1, axisName: "y (posterior to anterior)" },
  { id: "sagittal", label: "Sagittal", axis: 0, axisName: "x (right to left)" },
];

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

function planeSize(vol: VolumeDef, plane: PlaneId): [number, number] {
  const [dx, dy, dz] = vol.dims;
  if (plane === "axial") return [dx, dy];
  if (plane === "coronal") return [dx, dz];
  return [dy, dz];
}

/**
 * Flat index of a voxel in the binary files. Arrays are stored in C order with
 * shape (x, y, z): z varies fastest, then y, then x. (Verified against the
 * source volumes: (x, y, z) indexing shows the expected anatomy in all planes.)
 */
function voxelIndex(vol: VolumeDef, x: number, y: number, z: number): number {
  const [, dy, dz] = vol.dims;
  return (x * dy + y) * dz + z;
}

/**
 * Map a voxel position to the (column, row) of the displayed slice.
 *
 * Data axes are RAS: x increases toward the patient's right, y toward the
 * front (anterior) and z toward the head (superior). Axial and coronal slices
 * are shown in the radiological convention, so the patient's right side
 * (high x) is drawn on the viewer's left: column = dx - 1 - x. The sagittal
 * view is drawn with anterior on the left and superior at the top.
 */
function pixelOf(vol: VolumeDef, plane: PlaneId, pos: [number, number, number]): [number, number] {
  const [dx, dy, dz] = vol.dims;
  if (plane === "axial") return [dx - 1 - pos[0], dy - 1 - pos[1]];
  if (plane === "coronal") return [dx - 1 - pos[0], dz - 1 - pos[2]];
  return [dy - 1 - pos[1], dz - 1 - pos[2]];
}

/** Inverse of pixelOf for the fixed axis value. */
function voxelOf(vol: VolumeDef, plane: PlaneId, col: number, row: number, pos: [number, number, number]): [number, number, number] {
  const [dx, dy, dz] = vol.dims;
  if (plane === "axial") return [dx - 1 - col, dy - 1 - row, pos[2]];
  if (plane === "coronal") return [dx - 1 - col, pos[1], dz - 1 - row];
  return [pos[0], dy - 1 - col, dz - 1 - row];
}

function clampInt(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(value)));
}

interface PlaneProps {
  vol: VolumeDef;
  plane: PlaneId;
  img: Int16Array;
  lab: Uint8Array | null;
  colors: Uint8Array;
  pos: [number, number, number];
  win: { width: number; level: number };
  overlayMode: OverlayMode;
  opacity: number;
  focusId: number | null;
  hoverId: number | null;
  big?: boolean;
  onPos: (next: [number, number, number]) => void;
  onHover: (id: number | null) => void;
  onPick: (id: number) => void;
}

function PlaneCanvas({ vol, plane, img, lab, colors, pos, win, overlayMode, opacity, focusId, hoverId, big, onPos, onHover, onPick }: PlaneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [w, h] = planeSize(vol, plane);
  const [dx, dy, dz] = vol.dims;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const data = ctx.createImageData(w, h);
    const out = data.data;
    const width = Math.max(1, win.width);
    const lo = win.level - width / 2;
    const focus = focusId ?? hoverId;
    const [cx, cy] = pixelOf(vol, plane, pos);
    const fixed = plane === "axial" ? pos[2] : plane === "coronal" ? pos[1] : pos[0];
    const labelAt = (col: number, row: number): number => {
      if (!lab || col < 0 || row < 0 || col >= w || row >= h) return 0;
      let x: number;
      let y: number;
      let z: number;
      if (plane === "axial") {
        x = dx - 1 - col;
        y = dy - 1 - row;
        z = fixed;
      } else if (plane === "coronal") {
        x = dx - 1 - col;
        z = dz - 1 - row;
        y = fixed;
      } else {
        y = dy - 1 - col;
        z = dz - 1 - row;
        x = fixed;
      }
      return lab[voxelIndex(vol, x, y, z)];
    };
    let p = 0;
    for (let row = 0; row < h; row += 1) {
      for (let col = 0; col < w; col += 1) {
        let x: number;
        let y: number;
        let z: number;
        if (plane === "axial") {
          x = dx - 1 - col;
          y = dy - 1 - row;
          z = fixed;
        } else if (plane === "coronal") {
          x = dx - 1 - col;
          z = dz - 1 - row;
          y = fixed;
        } else {
          y = dy - 1 - col;
          z = dz - 1 - row;
          x = fixed;
        }
        const idx = voxelIndex(vol, x, y, z);
        let g = (img[idx] - lo) / width;
        if (g < 0) g = 0;
        else if (g > 1) g = 1;
        let r = g * 255;
        let gr = g * 255;
        let b = g * 255;
        if (lab && overlayMode !== "off") {
          const l = lab[idx];
          if (l > 0) {
            const edge = overlayMode === "outline" ? labelAt(col + 1, row) !== l || labelAt(col, row + 1) !== l : true;
            if (edge) {
              const baseAlpha = focus ? (l === focus ? opacity : opacity * 0.22) : opacity * 0.6;
              const alpha = Math.min(1, Math.max(0, baseAlpha));
              const c = l * 3;
              r = r * (1 - alpha) + colors[c] * alpha;
              gr = gr * (1 - alpha) + colors[c + 1] * alpha;
              b = b * (1 - alpha) + colors[c + 2] * alpha;
            }
          }
        }
        const isCross = (col === cx && row % 6 < 3) || (row === cy && col % 6 < 3);
        if (isCross) {
          r = r * 0.15 + 94 * 0.85;
          gr = gr * 0.15 + 234 * 0.85;
          b = b * 0.15 + 212 * 0.85;
        }
        out[p] = r;
        out[p + 1] = gr;
        out[p + 2] = b;
        out[p + 3] = 255;
        p += 4;
      }
    }
    ctx.putImageData(data, 0, 0);
  }, [vol, plane, img, lab, colors, pos, win, overlayMode, opacity, focusId, hoverId, w, h, dx, dy, dz]);

  const locator = (clientX: number, clientY: number): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    // The bitmap is drawn with object-fit: contain, so the visible image sits
    // centred inside the element box. Map pointer coordinates through that
    // contained rectangle (scale = px per voxel), not through the full box.
    const scale = Math.min(rect.width / w, rect.height / h);
    const shownW = w * scale;
    const shownH = h * scale;
    const offX = rect.left + (rect.width - shownW) / 2;
    const offY = rect.top + (rect.height - shownH) / 2;
    const col = Math.floor((clientX - offX) / scale);
    const row = Math.floor((clientY - offY) / scale);
    if (col < 0 || row < 0 || col >= w || row >= h) return null;
    return [col, row];
  };

  const labelAtClient = (clientX: number, clientY: number): [number, number, number] | null => {
    const loc = locator(clientX, clientY);
    if (!loc) return null;
    const [vx, vy, vz] = voxelOf(vol, plane, loc[0], loc[1], pos);
    return [clampInt(vx, 0, dx - 1), clampInt(vy, 0, dy - 1), clampInt(vz, 0, dz - 1)];
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const vox = labelAtClient(e.clientX, e.clientY);
    if (!vox || !lab) {
      onHover(null);
      return;
    }
    const id = lab[voxelIndex(vol, vox[0], vox[1], vox[2])];
    onHover(id > 0 ? id : null);
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const vox = labelAtClient(e.clientX, e.clientY);
    if (!vox) return;
    const id = lab ? lab[voxelIndex(vol, vox[0], vox[1], vox[2])] : 0;
    // Move the crosshair in every plane; the other two panes follow the same voxel.
    onPos([vox[0], vox[1], vox[2]]);
    onPick(id > 0 ? id : 0);
  };

  const handleKey = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const step = e.shiftKey ? 5 : 1;
    const next: [number, number, number] = [pos[0], pos[1], pos[2]];
    let used = true;
    if (plane === "axial") {
      if (e.key === "ArrowLeft") next[0] += step;
      else if (e.key === "ArrowRight") next[0] -= step;
      else if (e.key === "ArrowUp") next[1] += step;
      else if (e.key === "ArrowDown") next[1] -= step;
      else if (e.key === "PageUp" || e.key === "]") next[2] += step;
      else if (e.key === "PageDown" || e.key === "[") next[2] -= step;
      else used = false;
    } else if (plane === "coronal") {
      if (e.key === "ArrowLeft") next[0] += step;
      else if (e.key === "ArrowRight") next[0] -= step;
      else if (e.key === "ArrowUp") next[2] += step;
      else if (e.key === "ArrowDown") next[2] -= step;
      else if (e.key === "PageUp" || e.key === "]") next[1] += step;
      else if (e.key === "PageDown" || e.key === "[") next[1] -= step;
      else used = false;
    } else {
      if (e.key === "ArrowLeft") next[1] += step;
      else if (e.key === "ArrowRight") next[1] -= step;
      else if (e.key === "ArrowUp") next[2] += step;
      else if (e.key === "ArrowDown") next[2] -= step;
      else if (e.key === "PageUp" || e.key === "]") next[0] += step;
      else if (e.key === "PageDown" || e.key === "[") next[0] -= step;
      else used = false;
    }
    if (!used) return;
    e.preventDefault();
    onPos([clampInt(next[0], 0, dx - 1), clampInt(next[1], 0, dy - 1), clampInt(next[2], 0, dz - 1)]);
  };

  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-white/10 bg-[#070a0d] text-white">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7dd3c7]">{PLANES.find((p) => p.id === plane)?.label} plane</span>
        <span className="font-mono text-[10px] tabular-nums text-white/60">
          {pos[PLANES.find((p) => p.id === plane)!.axis] + 1} / {vol.dims[PLANES.find((p) => p.id === plane)!.axis]}
        </span>
      </div>
      <div className="relative flex items-center justify-center bg-[#05080a] p-3" style={{ height: big ? "min(72vh, 640px)" : "clamp(220px, 34vw, 340px)" }}>
        <div className="pointer-events-none absolute inset-3 z-10 font-mono text-[10px] font-semibold leading-none text-white/70">
          {plane === "axial" ? (
            <>
              <span className="absolute left-1/2 top-0 -translate-x-1/2">A</span>
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2">P</span>
              <span className="absolute left-0 top-1/2 -translate-y-1/2">R</span>
              <span className="absolute right-0 top-1/2 -translate-y-1/2">L</span>
            </>
          ) : plane === "coronal" ? (
            <>
              <span className="absolute left-1/2 top-0 -translate-x-1/2">S</span>
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2">I</span>
              <span className="absolute left-0 top-1/2 -translate-y-1/2">R</span>
              <span className="absolute right-0 top-1/2 -translate-y-1/2">L</span>
            </>
          ) : (
            <>
              <span className="absolute left-1/2 top-0 -translate-x-1/2">S</span>
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2">I</span>
              <span className="absolute left-0 top-1/2 -translate-y-1/2">A</span>
              <span className="absolute right-0 top-1/2 -translate-y-1/2">P</span>
            </>
          )}
        </div>
        <canvas
          ref={canvasRef}
          width={w}
          height={h}
          tabIndex={0}
          role="img"
          aria-label={`${vol.shortTitle}, ${plane} plane, slice ${pos[PLANES.find((p) => p.id === plane)!.axis] + 1} of ${vol.dims[PLANES.find((p) => p.id === plane)!.axis]}. Click to move the crosshair and select a labelled structure. Arrow keys move the crosshair, PageUp and PageDown move the slice, Shift moves faster.`}
          className="block h-full w-full cursor-crosshair touch-manipulation rounded-sm bg-black object-contain focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]"
          onClick={handleClick}
          onPointerMove={handleMove}
          onPointerLeave={() => onHover(null)}
          onKeyDown={handleKey}
        />
      </div>
    </div>
  );
}

interface VolumeViewerProps {
  volumeId: string;
  initialStructureId?: string | null;
  onStructureChange?: (id: string | null) => void;
}

export function VolumeViewer({ volumeId, initialStructureId, onStructureChange }: VolumeViewerProps) {
  const vol = volumeById(volumeId);
  const [img, setImg] = useState<Int16Array | null>(null);
  const [lab, setLab] = useState<Uint8Array | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [pos, setPos] = useState<[number, number, number]>(() => (vol ? [Math.floor(vol.dims[0] / 2), Math.floor(vol.dims[1] / 2), Math.floor(vol.dims[2] * 0.55)] : [0, 0, 0]));
  const [win, setWin] = useState(() => (vol ? { ...vol.window.default } : { width: 400, level: 40 }));
  const [presetId, setPresetId] = useState("default");
  const [overlayMode, setOverlayMode] = useState<OverlayMode>("fill");
  const [opacity, setOpacity] = useState(0.5);
  const [showLabels, setShowLabels] = useState(true);
  const [layout, setLayout] = useState<Layout>("triple");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoverId, setHoverId] = useState<number | null>(null);
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState<"planes" | "3d">("planes");
  const [centroids, setCentroids] = useState<Record<number, [number, number, number]>>({});
  const [loadNonce, setLoadNonce] = useState(0);

  // Reset per volume.
  useEffect(() => {
    if (!vol) return;
    setPos([Math.floor(vol.dims[0] / 2), Math.floor(vol.dims[1] / 2), Math.floor(vol.dims[2] * 0.55)]);
    setWin({ ...vol.window.default });
    setPresetId(vol.window.presets[0]?.id ?? "default");
    setSelectedId(initialStructureId && vol.structures.some((s) => String(s.id) === initialStructureId) ? Number(initialStructureId) : null);
    setHoverId(null);
    // The spine MRI has only 15 slices left-right, so its axial and coronal
    // reformats are thin slabs; open on the sagittal view that carries the anatomy.
    setLayout(vol.id === "mri-spine" ? "sagittal" : "triple");
    setTab("planes");
    setFilter("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volumeId]);

  useEffect(() => {
    if (!vol) return;
    let cancelled = false;
    setStatus("loading");
    const imagePromise = fetch(vol.image).then((r) => {
      if (!r.ok) throw new Error(`image ${r.status}`);
      return r.arrayBuffer();
    });
    const labelsPromise = fetch(vol.labels).then((r) => {
      if (!r.ok) throw new Error(`labels ${r.status}`);
      return r.arrayBuffer();
    });
    Promise.all([imagePromise, labelsPromise])
      .then(([imageBuf, labelBuf]) => {
        if (cancelled) return;
        const dims = vol.dims;
        const nextImg = new Int16Array(imageBuf);
        const nextLab = new Uint8Array(labelBuf);
        if (nextImg.length !== dims[0] * dims[1] * dims[2] || nextLab.length !== dims[0] * dims[1] * dims[2]) throw new Error("volume size mismatch");
        setImg(nextImg);
        setLab(nextLab);
        setStatus("ready");
        trackOnce(`volume-opened-${vol.id}`, "image_rendered", "explore", { image: vol.id });
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [vol, loadNonce]);

  // Centroids for "jump to structure" (computed once per loaded label map).
  useEffect(() => {
    if (!vol || !lab) return;
    const [dx, dy, dz] = vol.dims;
    const counts = new Float64Array(256);
    const sx = new Float64Array(256);
    const sy = new Float64Array(256);
    const sz = new Float64Array(256);
    for (let z = 0; z < dz; z += 1) {
      for (let y = 0; y < dy; y += 1) {
        for (let x = 0; x < dx; x += 1) {
          const l = lab[voxelIndex(vol, x, y, z)];
          if (l > 0) {
            counts[l] += 1;
            sx[l] += x;
            sy[l] += y;
            sz[l] += z;
          }
        }
      }
    }
    // A centroid can fall outside a curved or hollow structure (for example the
    // liver around the portal vessels). For "jump to structure", snap to the
    // labelled voxel nearest to the centroid so the crosshair always lands on
    // the selected label.
    const out: Record<number, [number, number, number]> = {};
    const best = new Float64Array(256);
    best.fill(Number.POSITIVE_INFINITY);
    for (let z = 0; z < dz; z += 1) {
      for (let y = 0; y < dy; y += 1) {
        for (let x = 0; x < dx; x += 1) {
          const l = lab[voxelIndex(vol, x, y, z)];
          if (l > 0 && counts[l] > 0) {
            const ddx = x - sx[l] / counts[l];
            const ddy = y - sy[l] / counts[l];
            const ddz = z - sz[l] / counts[l];
            const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
            if (d2 < best[l]) {
              best[l] = d2;
              out[l] = [x, y, z];
            }
          }
        }
      }
    }
    setCentroids(out);
    // First look: if the starting crosshair is not on a labelled voxel, move it
    // to the nearest labelled structure (or to the requested structure), so the
    // opening view shows real labelled anatomy instead of an empty readout.
    setPos((cur) => {
      if (lab[voxelIndex(vol, cur[0], cur[1], cur[2])] > 0) return cur;
      const requested = initialStructureId ? out[Number(initialStructureId)] : undefined;
      if (requested) return requested;
      let bestPos = cur;
      let bestD = Number.POSITIVE_INFINITY;
      for (const key of Object.keys(out)) {
        const p = out[Number(key)];
        const ddx = p[0] - cur[0];
        const ddy = p[1] - cur[1];
        const ddz = p[2] - cur[2];
        const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
        if (d2 < bestD) {
          bestD = d2;
          bestPos = p;
        }
      }
      return bestPos;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vol, lab]);

  const colors = useMemo(() => {
    const arr = new Uint8Array(256 * 3);
    vol?.structures.forEach((s) => {
      const [r, g, b] = hexToRgb(s.color);
      arr[s.id * 3] = r;
      arr[s.id * 3 + 1] = g;
      arr[s.id * 3 + 2] = b;
    });
    return arr;
  }, [vol]);

  const structureById = useCallback((id: number | null): VolumeStructure | undefined => (id && vol ? vol.structures.find((s) => s.id === id) : undefined), [vol]);

  const applyStructure = useCallback(
    (id: number | null, input: "pointer" | "list" | "clear" = "clear") => {
      setSelectedId(id);
      onStructureChange?.(id ? String(id) : null);
      const st = id && vol ? vol.structures.find((item) => item.id === id) : undefined;
      if (id && vol && st) {
        trackOnce("first-structure-identified", "first_structure_identified", "explore", { image: vol.id, structure: String(id), method: "dataset-segmentation" });
        track("structure_selected", "explore", { image: vol.id, structure: String(id), registry: st.key, method: "dataset-segmentation", input });
      }
    },
    [onStructureChange, vol],
  );

  const onPick = useCallback(
    (id: number) => {
      if (id === 0) {
        applyStructure(null, "clear");
        return;
      }
      const next = id === selectedId ? null : id;
      applyStructure(next, "pointer");
    },
    [applyStructure, selectedId],
  );

  const jumpTo = useCallback(
    (id: number) => {
      const c = centroids[id];
      if (c) setPos(c);
      applyStructure(id, "list");
    },
    [applyStructure, centroids],
  );

  const adjustWin = (width: number, level: number) => {
    if (!vol) return;
    setWin({ width: clampInt(width, 20, 4000), level: clampInt(level, vol.valueRange[0], vol.valueRange[1]) });
    setPresetId("");
  };

  const moveCrosshair = useCallback(
    (axis: 0 | 1 | 2, value: number) => {
      if (!vol) return;
      const next: [number, number, number] = [pos[0], pos[1], pos[2]];
      next[axis] = clampInt(value, 0, vol.dims[axis] - 1);
      setPos(next);
    },
    [pos, vol],
  );

  const resetAll = () => {
    if (!vol) return;
    setPos([Math.floor(vol.dims[0] / 2), Math.floor(vol.dims[1] / 2), Math.floor(vol.dims[2] * 0.55)]);
    setWin({ ...vol.window.default });
    setPresetId(vol.window.presets[0]?.id ?? "default");
    setOverlayMode("fill");
    setOpacity(0.5);
    setShowLabels(true);
    setLayout(vol.id === "mri-spine" ? "sagittal" : "triple");
    applyStructure(null);
  };

  if (!vol) return null;

  const hoverStructure = structureById(hoverId);
  const selected = structureById(selectedId);
  const voxelVolumeCm3 = (vol.spacingMm[0] * vol.spacingMm[1] * vol.spacingMm[2]) / 1000;
  const groups = Array.from(new Set(vol.structures.map((s) => s.group)));
  const needle = filter.trim().toLowerCase();
  const visiblePlanes = layout === "triple" ? PLANES.map((p) => p.id) : [layout];
  const focusAtCrosshair = lab && status === "ready" ? structureById(lab[voxelIndex(vol, pos[0], pos[1], pos[2])] || null) : undefined;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="min-w-0">
        <div className="overflow-hidden rounded-lg border border-line bg-[#070a0d] text-white">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-white/10 px-3 py-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7dd3c7]">
              {vol.modality} volume · real geometry · {vol.dims[0]}×{vol.dims[1]}×{vol.dims[2]} voxels · {vol.spacingMm[0].toFixed(2)}×{vol.spacingMm[1].toFixed(2)}×{vol.spacingMm[2].toFixed(2)} mm
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/55">Dataset labels · not medically reviewed · {vol.license}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
            <div className="flex gap-1" role="tablist" aria-label="Volume view">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "planes"}
                onClick={() => setTab("planes")}
                className={clsx("inline-flex min-h-9 items-center rounded border px-2.5 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]", tab === "planes" ? "border-[#5eead4]/60 bg-[#5eead4]/15 text-white" : "border-white/15 text-white/70 hover:bg-white/10")}
              >
                2D planes
              </button>
              {vol.meshes ? (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "3d"}
                  onClick={() => setTab("3d")}
                  className={clsx("inline-flex min-h-9 items-center rounded border px-2.5 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]", tab === "3d" ? "border-[#5eead4]/60 bg-[#5eead4]/15 text-white" : "border-white/15 text-white/70 hover:bg-white/10")}
                >
                  3D surfaces
                </button>
              ) : null}
            </div>
            {tab === "planes" ? (
              <div className="flex flex-wrap gap-1" role="group" aria-label="Plane layout">
                {(["triple", "axial", "coronal", "sagittal"] as Layout[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={layout === item}
                    onClick={() => setLayout(item)}
                    className={clsx("inline-flex min-h-9 items-center gap-1 rounded border px-2 text-[11.5px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eead4]", layout === item ? "border-white/40 bg-white/15 text-white" : "border-white/15 text-white/70 hover:bg-white/10")}
                  >
                    {item === "triple" ? <ZoomIn size={12} aria-hidden /> : null}
                    {item === "triple" ? "All three" : item[0].toUpperCase() + item.slice(1)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {tab === "3d" && vol.meshes ? (
            <Volume3D vol={vol} focusId={selectedId} onFocus={(id) => applyStructure(id)} />
          ) : status === "loading" ? (
            <div className="flex h-[320px] items-center justify-center px-6 text-center text-[13px] text-white/75">Loading the volume ({vol.shortTitle})…</div>
          ) : status === "error" || !img || !lab ? (
            <div className="flex h-[320px] flex-col items-center justify-center gap-3 px-6 text-center text-[13px] text-white/75">
              <span>The volume could not be loaded. Check your connection and try again.</span>
              <button type="button" onClick={() => setLoadNonce((n) => n + 1)} className="inline-flex min-h-9 items-center gap-1.5 rounded border border-white/25 px-3 text-[12px] font-medium hover:bg-white/10">
                <RotateCcw size={12} aria-hidden /> Try again
              </button>
            </div>
          ) : (
            <>
              <div className={clsx("grid gap-2 p-2", layout === "triple" ? "md:grid-cols-3" : "grid-cols-1")}>
                {visiblePlanes.map((planeId) => (
                  <PlaneCanvas
                    key={planeId}
                    vol={vol}
                    plane={planeId}
                    img={img}
                    lab={showLabels ? lab : null}
                    colors={colors}
                    pos={pos}
                    win={win}
                    overlayMode={overlayMode}
                    opacity={opacity}
                    focusId={selectedId}
                    hoverId={hoverId}
                    big={layout !== "triple"}
                    onPos={setPos}
                    onHover={setHoverId}
                    onPick={onPick}
                  />
                ))}
              </div>

              {vol.dims[0] <= 20 ? (
                <p className="border-t border-white/10 bg-[#0a0f0e] px-3 py-2 text-[11px] leading-relaxed text-white/65">
                  This {vol.modality} series has only {vol.dims[0]} slices across the left-right axis ({vol.spacingMm[0].toFixed(1)} mm apart), so the axial and coronal reformats are thin slabs. The sagittal plane shows the full anatomy; the other planes still follow the same crosshair.
                </p>
              ) : null}

              {/* Slice sliders: real voxel position and millimetres from the volume edge */}
              <div className="grid gap-2 border-t border-white/10 bg-[#0a0f0e] px-3 py-2.5 sm:grid-cols-3">
                {PLANES.map((p) => (
                  <label key={p.id} className="block min-w-0">
                    <span className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-white/65">
                      <span>{p.label} · {p.axisName.split(" ")[0]}</span>
                      <span className="tabular-nums">{formatMm(pos[p.axis] * vol.spacingMm[p.axis])}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={vol.dims[p.axis] - 1}
                      value={pos[p.axis]}
                      onChange={(e) => moveCrosshair(p.axis, Number(e.target.value))}
                      aria-label={`${p.label} slice position`}
                      aria-valuetext={`Slice ${pos[p.axis] + 1} of ${vol.dims[p.axis]}, ${formatMm(pos[p.axis] * vol.spacingMm[p.axis])} from the start`}
                      className="mt-1 h-2 w-full cursor-pointer accent-[#5eead4]"
                    />
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
          <span className="font-medium text-muted">{vol.author}</span> · {vol.license} ·{" "}
          <a href={vol.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-accent">dataset source</a> ·{" "}
          <a href={licenseTextHref(vol.licenseUrl)} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-accent">licence</a> · {vol.changes}{" "}
          {tab === "3d" ? "Surface models: marching cubes on the label masks, simplified, not medically reviewed." : vol.review}
        </p>
      </div>

      <aside className="space-y-3">
        <div className="rounded-lg border border-line bg-surface p-4">
          <div className="eyebrow">Volumetric imaging</div>
          <h3 className="mt-1.5 font-display text-[20px] font-semibold leading-snug text-ink">{vol.title}</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">{vol.description}</p>
          <p className="mt-2 flex items-start gap-1.5 rounded-md border border-warn/30 bg-warn-soft/60 px-2.5 py-2 text-[11.5px] leading-relaxed text-ink/85">
            <Info size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden />
            <span>{vol.structures.length} structures are labelled by the dataset&apos;s automatic segmentation. OrthoScope has not had these labels reviewed by a clinician. They are for learning only.</span>
          </p>
        </div>

        {/* Hover / selection readout */}
        <div aria-live="polite" className="rounded-lg border border-line bg-surface p-3">
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-faint">At the crosshair</div>
          <p className="mt-1 text-[13px] font-medium text-ink">
            {focusAtCrosshair ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: focusAtCrosshair.color }} aria-hidden />
                {focusAtCrosshair.name}
              </span>
            ) : (
              <span className="font-normal text-muted">No labelled structure</span>
            )}
          </p>
          {hoverStructure && hoverStructure.id !== selectedId ? (
            <p className="mt-0.5 text-[12px] text-muted">Hover: {hoverStructure.name}</p>
          ) : null}
          {selected ? (
            <div className="mt-2.5 border-t border-line pt-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: selected.color }} aria-hidden />
                    {selected.name}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-faint">{selected.group} · locked selection</div>
                </div>
                <button type="button" onClick={() => applyStructure(null)} className="min-h-8 rounded border border-line px-2 text-[11.5px] font-medium text-muted hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                  Clear
                </button>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                Estimated volume: <span className="font-medium text-ink">{Math.round(selected.voxels * voxelVolumeCm3).toLocaleString("en-US")} cm³</span> ({selected.voxels.toLocaleString("en-US")} labelled voxels).
              </p>
              <Link href="/anatomy" className="mt-1 inline-flex min-h-8 items-center gap-1 text-[12px] font-medium text-accent hover:underline">
                Open Anatomy Explorer <ArrowUpRight size={11} aria-hidden />
              </Link>
            </div>
          ) : (
            <p className="mt-1 text-[11.5px] leading-relaxed text-faint">Click a labelled area on any plane, or pick a structure from the list, to lock it and dim the other labels.</p>
          )}
        </div>

        {/* Overlay + window controls */}
        <details className="rounded-lg border border-line bg-surface px-4 py-3" open>
          <summary className="flex min-h-9 cursor-pointer items-center justify-between text-[13px] font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
            <span>Labels and window</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-faint">W {win.width} · L {win.level}</span>
          </summary>
          <div className="mt-2 space-y-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-faint">Label overlay</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Label overlay style">
                {(["fill", "outline", "off"] as OverlayMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={overlayMode === mode}
                    onClick={() => {
                      setOverlayMode(mode);
                      setShowLabels(mode !== "off");
                    }}
                    className={clsx("inline-flex min-h-9 items-center rounded-md border px-2.5 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal", overlayMode === mode ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface2 text-muted hover:border-line-strong hover:text-ink")}
                  >
                    {mode === "fill" ? "Fill" : mode === "outline" ? "Outline" : "Off"}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowLabels((v) => !v)}
                  aria-pressed={!showLabels}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line bg-surface2 px-2.5 text-[12px] font-medium text-muted hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                >
                  {showLabels ? <Eye size={13} aria-hidden /> : <EyeOff size={13} aria-hidden />}
                  {showLabels ? "Hide labels" : "Show labels"}
                </button>
              </div>
              <label className="mt-2 block">
                <span className="flex items-center justify-between text-[11.5px] text-muted">
                  <span>Annotation opacity</span>
                  <span className="font-mono text-[11px] text-faint">{Math.round(opacity * 100)}%</span>
                </span>
                <input type="range" min={0.1} max={0.9} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} aria-label="Annotation opacity" className="mt-1 h-2 w-full cursor-pointer accent-teal" />
              </label>
            </div>

            <div className="border-t border-line pt-3">
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-faint">Window and level</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Window presets">
                {vol.window.presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={presetId === preset.id}
                    onClick={() => {
                      setWin({ width: preset.width, level: preset.level });
                      setPresetId(preset.id);
                    }}
                    className={clsx("inline-flex min-h-9 items-center rounded-md border px-2.5 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal", presetId === preset.id ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface2 text-muted hover:border-line-strong hover:text-ink")}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <label className="mt-2 block">
                <span className="flex items-center justify-between text-[11.5px] text-muted">
                  <span>Window width</span>
                  <span className="font-mono text-[11px] text-faint">{win.width}</span>
                </span>
                <input
                  type="range"
                  min={20}
                  max={vol.modality === "CT" ? 2500 : 1600}
                  step={10}
                  value={Math.min(win.width, vol.modality === "CT" ? 2500 : 1600)}
                  onChange={(e) => adjustWin(Number(e.target.value), win.level)}
                  aria-label="Window width"
                  className="mt-1 h-2 w-full cursor-pointer accent-teal"
                />
              </label>
              <label className="mt-1.5 block">
                <span className="flex items-center justify-between text-[11.5px] text-muted">
                  <span>Window level</span>
                  <span className="font-mono text-[11px] text-faint">{win.level}</span>
                </span>
                <input
                  type="range"
                  min={vol.valueRange[0]}
                  max={vol.valueRange[1]}
                  step={5}
                  value={win.level}
                  onChange={(e) => adjustWin(win.width, Number(e.target.value))}
                  aria-label="Window level"
                  className="mt-1 h-2 w-full cursor-pointer accent-teal"
                />
              </label>
              <p className="mt-1.5 text-[11px] leading-relaxed text-faint">
                {vol.modality === "CT" ? "CT values are Hounsfield units (HU). The window sets the range of HU shown from black to white." : "MRI signal units are not standardised. The window sets the range of signal shown from black to white."}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              <button type="button" onClick={resetAll} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                <RotateCcw size={12} aria-hidden /> Reset view
              </button>
            </div>
          </div>
        </details>

        {/* Structure list */}
        <div className="rounded-lg border border-line bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="eyebrow">Labelled structures ({vol.structures.length})</div>
          </div>
          <label className="mt-2 flex items-center gap-2 rounded-md border border-line bg-surface2 px-2.5">
            <Search size={13} className="shrink-0 text-faint" aria-hidden />
            <span className="sr-only">Filter structures</span>
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter, for example liver or rib"
              className="min-h-9 w-full bg-transparent text-[12.5px] text-ink outline-none placeholder:text-faint"
            />
          </label>
          <div className="scroll-thin mt-2 max-h-[300px] space-y-3 overflow-y-auto pr-1">
            {groups.map((group) => {
              const items = vol.structures.filter((s) => s.group === group && (!needle || s.name.toLowerCase().includes(needle)));
              if (items.length === 0) return null;
              return (
                <div key={group}>
                  <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-faint">
                    {group} · {items.length}
                  </div>
                  <ul className="mt-1 grid gap-0.5">
                    {items.map((s) => {
                      const active = s.id === selectedId;
                      return (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => jumpTo(s.id)}
                            onMouseEnter={() => setHoverId(s.id)}
                            onMouseLeave={() => setHoverId(null)}
                            aria-pressed={active}
                            className={clsx(
                              "flex min-h-8 w-full items-center gap-2 rounded px-1.5 text-left text-[12.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                              active ? "bg-ink text-bg" : "text-muted hover:bg-surface2 hover:text-ink",
                            )}
                          >
                            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden />
                            <span className="min-w-0 flex-1 truncate">{s.name}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            {needle && vol.structures.filter((s) => s.name.toLowerCase().includes(needle)).length === 0 ? (
              <p className="py-2 text-[12px] text-muted">No labelled structure matches &ldquo;{filter}&rdquo; in this volume.</p>
            ) : null}
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-faint">
            Click a name to jump the crosshair to its centroid and lock it. Keyboard: Tab to a plane, then arrow keys move the crosshair; PageUp and PageDown move the slice.
          </p>
        </div>
      </aside>
    </div>
  );
}
