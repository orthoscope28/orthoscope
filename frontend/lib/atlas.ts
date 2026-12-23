/**
 * Read-only Slice atlas data layer.
 *
 * Separate from the synthetic knee explanation pipeline. The atlas manifest and
 * display packs live under `/atlas-data/` (served by the private full-app route
 * handler, or staged as static files only for an owner-preview build). Every pack
 * is verified with SHA-256 before it is decompressed. No AI, measurements or
 * patient labels are involved.
 */

export type AtlasKind = "ct" | "mesh";
export type AtlasAxis = 0 | 1 | 2;
export type AtlasCursor = [number, number, number];
export type AtlasShape = [number, number, number];

export interface AtlasReview {
  state: string;
  note: string;
}

export interface AtlasLicense {
  status: "resolved" | "unresolved" | string;
  summary: string;
  evidence_url?: string;
  evidence_files?: string[];
}

export interface AtlasEntry {
  id: string;
  title: string;
  kind: AtlasKind;
  shape: AtlasShape;
  cursor: AtlasCursor;
  axis: AtlasAxis;
  tip: string;
  structures: string[];
  source_url: string;
  source_file: string;
  source_sha256: string;
  pack_file: string;
  pack_bytes: number;
  pack_sha256: string;
  attribution: string;
  attribution_url: string;
  citation?: string;
  changes?: string;
  mapping_note?: string;
  review: AtlasReview;
  license: AtlasLicense;
  public_display?: string;
  preview_allowed?: boolean;
}

export interface AtlasManifest {
  schema: string;
  version: number;
  updated?: string;
  title?: string;
  scope?: string;
  notice?: string;
  counts_note?: string;
  processing?: { ct?: string; mesh?: string };
  license_files?: string[];
  counts?: { ct_volumes: number; bone_models: number };
  entries: AtlasEntry[];
}

export class AtlasError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "AtlasError";
    this.code = code;
  }
}

export const ATLAS_DATA_BASE = "/atlas-data";
export const ATLAS_MANIFEST_URL = `${ATLAS_DATA_BASE}/manifest.json`;

/** CT plane labels for axes 0, 1, 2. */
export const CT_PLANE_LABELS = ["Sagittal", "Coronal", "Axial"] as const;
/** Model-relative labels for axes 0, 1, 2. No patient orientation is claimed. */
export const MODEL_PLANE_LABELS = ["End", "Side", "Top"] as const;

export const MESH_COLORS: ReadonlyArray<readonly [number, number, number]> = [
  [136, 204, 201],
  [232, 202, 148],
  [168, 180, 222],
  [209, 163, 149],
  [179, 209, 161],
];

export function planeAxes(axis: AtlasAxis): [number, number] {
  return axis === 2 ? [0, 1] : axis === 1 ? [0, 2] : [1, 2];
}

export function planeLabelsFor(kind: AtlasKind): readonly [string, string, string] {
  return kind === "ct" ? CT_PLANE_LABELS : MODEL_PLANE_LABELS;
}

/** Short text used on the Anatomy Explorer and counts: "CT slices" or "Bone model". */
export function atlasKindText(kind: AtlasKind): string {
  return kind === "ct" ? "CT slices" : "Bone model";
}

/** Type line above the viewport. Models always read exactly "Bone model · cross-sections". */
export function atlasViewerKindLine(kind: AtlasKind): string {
  return kind === "ct" ? "CT · 3D volume" : "Bone model · cross-sections";
}

export function atlasMainCaption(kind: AtlasKind, axis: AtlasAxis): string {
  const labels = planeLabelsFor(kind);
  return kind === "ct" ? `CT / ${labels[axis]}` : `Bone model / ${labels[axis]}`;
}

export function voxelStep(shape: AtlasShape): [number, number, number] {
  return [shape[1] * shape[2], shape[2], 1];
}

export function maxIndexFor(shape: AtlasShape, axis: AtlasAxis): number {
  return Math.max(0, shape[axis] - 1);
}

export function clampSliceIndex(shape: AtlasShape, axis: AtlasAxis, value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(Math.round(value), maxIndexFor(shape, axis)));
}

/** One shared XYZ cursor: clamp only the changed axis. */
export function moveCursor(cursor: AtlasCursor, shape: AtlasShape, axis: AtlasAxis, value: number): AtlasCursor {
  const next: AtlasCursor = [cursor[0], cursor[1], cursor[2]];
  next[axis] = clampSliceIndex(shape, axis, value);
  return next;
}

export interface AtlasSliceLayout {
  u: number;
  v: number;
  W: number;
  H: number;
  x0: number;
  y0: number;
  scale: number;
  dpr: number;
}

/** Convert a pointer position inside the main canvas to the voxel it points at. */
export function screenToVoxel(px: number, py: number, layout: AtlasSliceLayout): { u: number; v: number } | null {
  if (!Number.isFinite(px) || !Number.isFinite(py) || layout.scale <= 0) return null;
  const x = Math.floor((px - layout.x0) / layout.scale);
  const y = Math.floor((py - layout.y0) / layout.scale);
  if (x < 0 || x >= layout.W || y < 0 || y >= layout.H) return null;
  return { u: x, v: layout.H - 1 - y };
}

export interface OrientationLetter {
  text: string;
  position: "left" | "right" | "top" | "bottom";
}

/**
 * Orientation letters shown on the CT main view only, following the stored RAS
 * array: left is drawn on the left in coronal and axial views.
 */
export function orientationLetters(kind: AtlasKind, axis: AtlasAxis): OrientationLetter[] {
  if (kind !== "ct") return [];
  if (axis === 0) {
    return [
      { text: "P", position: "left" },
      { text: "A", position: "right" },
      { text: "S", position: "top" },
      { text: "I", position: "bottom" },
    ];
  }
  if (axis === 1) {
    return [
      { text: "L", position: "left" },
      { text: "R", position: "right" },
      { text: "S", position: "top" },
      { text: "I", position: "bottom" },
    ];
  }
  return [
    { text: "L", position: "left" },
    { text: "R", position: "right" },
    { text: "A", position: "top" },
    { text: "P", position: "bottom" },
  ];
}

/** Voxel index for one pixel of a plane slice in the shared C-order array. */
export function planePixelIndex(
  shape: AtlasShape,
  cursor: AtlasCursor,
  axis: AtlasAxis,
  x: number,
  yUp: number,
): number {
  const [u, v] = planeAxes(axis);
  const step = voxelStep(shape);
  // yUp counts from the bottom so the vertical display axis is inverted.
  return cursor[axis] * step[axis] + x * step[u] + yUp * step[v];
}

/** True when the current plane slice contains any non-background value. */
export function sliceHasSignal(data: Uint8Array, shape: AtlasShape, cursor: AtlasCursor, axis: AtlasAxis): boolean {
  const [u, v] = planeAxes(axis);
  const step = voxelStep(shape);
  const base = cursor[axis] * step[axis];
  const su = step[u];
  const sv = step[v];
  for (let y = 0; y < shape[v]; y += 1) {
    const row = base + y * sv;
    for (let x = 0; x < shape[u]; x += 1) {
      if (data[row + x * su]) return true;
    }
  }
  return false;
}

/** Readable case name for synthetic knee examples instead of a long experiment id. */
export function readableKneeCaseName(examId?: string | null, split?: string | null): string {
  const exam = (examId || "").trim();
  const suffix = exam ? `Case ${exam}` : "Knee example";
  return split ? `${suffix} · ${split} split` : suffix;
}

function isSafeEntry(raw: unknown): raw is AtlasEntry {
  if (!raw || typeof raw !== "object") return false;
  const e = raw as Partial<AtlasEntry>;
  const okShape = Array.isArray(e.shape) && e.shape.length === 3 && e.shape.every((n) => typeof n === "number" && n > 0);
  const okCursor = Array.isArray(e.cursor) && e.cursor.length === 3 && e.cursor.every((n) => typeof n === "number" && n >= 0);
  return (
    typeof e.id === "string" &&
    typeof e.title === "string" &&
    (e.kind === "ct" || e.kind === "mesh") &&
    okShape &&
    okCursor &&
    (e.axis === 0 || e.axis === 1 || e.axis === 2) &&
    typeof e.pack_sha256 === "string" &&
    e.pack_sha256.length === 64 &&
    typeof e.pack_bytes === "number" &&
    typeof e.pack_file === "string" &&
    e.pack_file.startsWith("packs/") &&
    typeof e.source_sha256 === "string" &&
    Array.isArray(e.structures)
  );
}

/** Only entries explicitly marked preview_allowed are shown. Unknown is hidden. */
export function filterPreviewEntries(manifest: AtlasManifest): AtlasEntry[] {
  return (manifest.entries || []).filter((e) => e.preview_allowed === true && isSafeEntry(e));
}

export async function fetchAtlasManifest(signal?: AbortSignal): Promise<{ manifest: AtlasManifest; entries: AtlasEntry[] }> {
  let res: Response;
  try {
    res = await fetch(ATLAS_MANIFEST_URL, { signal });
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") throw err;
    throw new AtlasError("manifest_unavailable", "The atlas preview could not be loaded. Check your connection and try again.");
  }
  if (!res.ok) {
    throw new AtlasError("manifest_unavailable", "The Slice atlas preview is not included in this build.");
  }
  let manifest: AtlasManifest;
  try {
    manifest = (await res.json()) as AtlasManifest;
  } catch {
    throw new AtlasError("manifest_invalid", "The atlas manifest is not valid JSON.");
  }
  if (!manifest || manifest.schema !== "orthoscope-atlas-manifest/1" || manifest.version !== 1) {
    throw new AtlasError("manifest_invalid", "The atlas manifest has an unsupported format.");
  }
  const entries = filterPreviewEntries(manifest);
  if (entries.length === 0) {
    throw new AtlasError("manifest_empty", "No atlas examples are enabled for this preview.");
  }
  return { manifest, entries };
}

// Decoded volumes are cached in memory per page session, so moving the slider or
// switching planes never downloads a pack again.
const volumeCache = new Map<string, Uint8Array>();

export function cachedAtlasVolume(id: string): Uint8Array | null {
  return volumeCache.get(id) ?? null;
}

export function clearAtlasVolumeCache(): void {
  volumeCache.clear();
}

export function atlasPackUrl(entry: Pick<AtlasEntry, "pack_file">): string {
  return `${ATLAS_DATA_BASE}/${entry.pack_file}`;
}

function hexDigest(buffer: ArrayBuffer): Promise<string> {
  return crypto.subtle.digest("SHA-256", buffer).then((digest) =>
    Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join(""),
  );
}

export function atlasErrorMessage(err: unknown): string {
  if (err instanceof AtlasError) return err.message;
  if ((err as { name?: string })?.name === "AbortError") return "";
  return "The example could not be opened. Try again.";
}

/**
 * Fetch one pack, verify its SHA-256, decompress it and check its exact length.
 * Never skips verification. A failed or aborted load is not cached.
 */
export async function loadAtlasVolume(entry: AtlasEntry, signal?: AbortSignal): Promise<Uint8Array> {
  const cached = volumeCache.get(entry.id);
  if (cached) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    return cached;
  }
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new AtlasError("verify_unavailable", "File verification needs a secure page (HTTPS or localhost). The example was not opened.");
  }
  let res: Response;
  try {
    res = await fetch(atlasPackUrl(entry), { signal, cache: "no-store" });
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") throw err;
    throw new AtlasError("pack_unavailable", "The example file could not be loaded. Check your connection and try again.");
  }
  if (res.status === 404) {
    throw new AtlasError("pack_missing", "The example file is missing on the server. It was not opened.");
  }
  if (!res.ok) {
    throw new AtlasError("pack_unavailable", `The example file could not be loaded (HTTP ${res.status}). Try again.`);
  }
  let packed: ArrayBuffer;
  try {
    packed = await res.arrayBuffer();
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") throw err;
    throw new AtlasError("pack_unavailable", "The example file could not be loaded. Try again.");
  }
  if (packed.byteLength !== entry.pack_bytes) {
    throw new AtlasError("pack_corrupt", "File verification failed. The example was not opened.");
  }
  const digest = await hexDigest(packed);
  if (digest !== entry.pack_sha256) {
    throw new AtlasError("pack_corrupt", "File verification failed. The example was not opened.");
  }
  if (typeof DecompressionStream === "undefined") {
    throw new AtlasError("decode_unavailable", "This browser cannot decompress the example file. Use a current browser.");
  }
  let volume: Uint8Array;
  try {
    const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));
    volume = new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    throw new AtlasError("pack_corrupt", "The example file could not be decompressed. The example was not opened.");
  }
  const expected = entry.shape[0] * entry.shape[1] * entry.shape[2];
  if (volume.length !== expected) {
    throw new AtlasError("pack_corrupt", "The example data is incomplete. The example was not opened.");
  }
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  volumeCache.set(entry.id, volume);
  return volume;
}
