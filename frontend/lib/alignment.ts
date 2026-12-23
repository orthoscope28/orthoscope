import type { AlignmentManifest, OverlayResponse, SlicesResponse } from "@/lib/api";

export interface PairCheck {
  ok: boolean;
  reason: string;
}

/**
 * Client-side fail-closed check for a model input stack and an overlay map.
 * The server has already verified the manifest; the browser repeats the
 * structural checks so stale, mixed or reshaped responses are never drawn.
 */
type StackLike = Pick<SlicesResponse, "case_id" | "plane" | "shape" | "view"> & {
  model_id?: string;
  version?: string;
  explain_id?: string | null;
  retained_indices?: number[];
  model_input?: SlicesResponse["model_input"];
};

export function verifyPair(
  stack: StackLike | null | undefined,
  overlay: OverlayResponse | null | undefined,
  expected?: { caseId?: string | null; plane?: string | null; explainId?: string | null; modelId?: string | null; version?: string | null },
): PairCheck {
  if (!stack) return { ok: false, reason: "The image stack has not loaded yet." };
  if (!overlay) return { ok: false, reason: "The heatmap has not loaded yet." };
  if (overlay.verified !== true) return { ok: false, reason: "The stored map is not verified for this image." };
  const manifest: AlignmentManifest | null | undefined = overlay.alignment ?? null;
  if (!manifest) return { ok: false, reason: "The alignment manifest is missing." };
  if (manifest.schema !== "orthoscope-explanation-alignment/1" || manifest.manifest_version !== 1) {
    return { ok: false, reason: "The alignment manifest version is not supported." };
  }
  if (expected?.caseId && (manifest.case_key !== expected.caseId || overlay.case_id !== expected.caseId)) {
    return { ok: false, reason: "The map belongs to a different examination." };
  }
  if (expected?.plane && (manifest.plane !== expected.plane || overlay.plane !== expected.plane)) {
    return { ok: false, reason: "The map belongs to a different plane." };
  }
  if (expected?.explainId && (manifest.map_id !== expected.explainId || overlay.explain_id !== expected.explainId)) {
    return { ok: false, reason: "The map response does not match the selected explanation." };
  }
  if (expected?.modelId && (manifest.model_id !== expected.modelId || overlay.model_id !== expected.modelId)) {
    return { ok: false, reason: "The map belongs to a different model." };
  }
  if (expected?.version && (manifest.model_version !== expected.version || overlay.version !== expected.version)) {
    return { ok: false, reason: "The map belongs to a different model version." };
  }
  if (stack.view !== "model") return { ok: false, reason: "Switch to Model input to see the exact image the model received." };
  if (stack.case_id !== manifest.case_key || stack.plane !== manifest.plane) {
    return { ok: false, reason: "The model input belongs to a different examination or plane." };
  }
  if (stack.model_id && stack.model_id !== manifest.model_id) return { ok: false, reason: "The model input belongs to a different model." };
  if (stack.version && stack.version !== manifest.model_version) return { ok: false, reason: "The model input belongs to a different model version." };
  const retained = stack.retained_indices ?? stack.model_input?.retained_indices;
  if (!Array.isArray(retained) || retained.join(",") !== manifest.original_retained_indices.join(",")) {
    return { ok: false, reason: "The model input retained different source slices than the map manifest." };
  }
  const stackManifest = stack.model_input?.manifest;
  if (stackManifest) {
    if (stackManifest.source_digest !== manifest.source_digest) return { ok: false, reason: "The model input source digest differs from the map manifest." };
    if (stackManifest.transform_digest !== manifest.transform_digest) return { ok: false, reason: "The model input transform differs from the map manifest." };
    if (stackManifest.run_id !== manifest.run_id) return { ok: false, reason: "The model input run differs from the map manifest." };
  }
  if (overlay.input_url && stack.explain_id && stack.explain_id !== manifest.map_id) {
    return { ok: false, reason: "The model input was generated for a different explanation." };
  }
  if (stack.shape.length !== 3 || manifest.input_shape.length !== 3) return { ok: false, reason: "The model input shape metadata is incomplete." };
  if (stack.shape.some((v, i) => v !== manifest.input_shape[i]) || overlay.shape.some((v, i) => v !== manifest.input_shape[i])) {
    return { ok: false, reason: "The model input and map shapes do not match." };
  }
  if (!manifest.map_shape || manifest.map_shape.some((v, i) => v !== overlay.shape[i])) {
    return { ok: false, reason: "The overlay map shape is not the verified shape." };
  }
  if (!manifest.map_sha256) return { ok: false, reason: "The overlay map digest is missing." };
  return { ok: true, reason: "Image, transform and map are verified together." };
}

export function modelSliceLabel(retainedIndices: number[] | null | undefined, sourceSlices: number | null | undefined, modelIndex: number): string {
  const retained = retainedIndices ?? [];
  const total = retained.length;
  if (total === 0) return "Model slice index unavailable";
  const modelNumber = Math.min(Math.max(1, modelIndex + 1), total);
  const original = retained[Math.min(Math.max(0, modelIndex), total - 1)];
  if (typeof original !== "number" || !sourceSlices) return `Model slice ${modelNumber} of ${total}`;
  return `Model slice ${modelNumber} of ${total} · original slice ${original + 1} of ${sourceSlices}`;
}

/** Deterministic even slice sampler matching the backend's select_slice_indices. */
export function selectSliceIndices(nSlices: number, maxSlices?: number | null): number[] {
  const n = Math.trunc(nSlices);
  if (!Number.isFinite(n) || n <= 0) return [];
  const k = Math.trunc(Number(maxSlices) || 0);
  if (k <= 0 || n <= k) return Array.from({ length: n }, (_, i) => i);
  if (k === 1) return [0];
  const out: number[] = [];
  for (let i = 0; i < k; i++) {
    const value = (i * (n - 1)) / (k - 1);
    const floor = Math.floor(value);
    const frac = value - floor;
    // NumPy rounds halves to even; match it so browser mapping equals the exporter's indices.
    const rounded = Math.abs(frac - 0.5) < 1e-9 ? (floor % 2 === 0 ? floor : floor + 1) : frac > 0.5 ? floor + 1 : floor;
    if (out.length === 0 || out[out.length - 1] !== rounded) out.push(rounded);
  }
  return out;
}

/** Index of the retained source slice closest to a source position. */
export function nearestRetainedIndex(retainedIndices: number[] | null | undefined, sourceSlice: number): number {
  const retained = retainedIndices ?? [];
  if (retained.length === 0) return 0;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < retained.length; i++) {
    const dist = Math.abs(retained[i] - sourceSlice);
    if (dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  }
  return best;
}

/** Original raw slice retained at a sampled stack position, or null when the source size is unknown. */
export function sourceSliceForSampledIndex(rawSlices: number, maxSlices: number | null | undefined, sampledIndex: number): number | null {
  if (!Number.isFinite(rawSlices) || rawSlices <= 0) return null;
  const indices = selectSliceIndices(rawSlices, maxSlices);
  if (indices.length === 0) return null;
  const idx = Math.min(Math.max(0, Math.trunc(sampledIndex)), indices.length - 1);
  return indices[idx] ?? null;
}

/** Sampled stack position closest to an original raw slice. */
export function sampledIndexForSource(rawSlices: number, maxSlices: number | null | undefined, sourceSlice: number): number | null {
  if (!Number.isFinite(rawSlices) || rawSlices <= 0) return null;
  const indices = selectSliceIndices(rawSlices, maxSlices);
  if (indices.length === 0) return null;
  return nearestRetainedIndex(indices, sourceSlice);
}
