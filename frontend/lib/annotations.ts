/**
 * Draft anatomical annotations for public reference images (OrthoScope 2.0).
 *
 * Every outline in annotations.json is a DRAFT produced for 2.0:
 *  - "manual-trace-ai-assisted": traced by OrthoScope with AI help over the real X-ray.
 *  - "computer-assisted-contour": outlines extracted from the brightest bone
 *    contours of the real X-ray by a local-contrast filter.
 *
 * None of these outlines has been medically reviewed. The viewer labels them as
 * drafts, and the annotation method is shown next to every selection. Only
 * images listed here have interactive outlines; other reference images stay
 * available without invented labels.
 */
import raw from "./annotations.json";

export type AnnotationMethod =
  | "manual-trace-ai-assisted"
  | "computer-assisted-contour"
  | "manual-landmark-unreviewed"
  | "expert-annotated"
  | string;
export type AnnotationKind = "outline" | "landmark";

export interface AnnotationStructure {
  id: string;
  name: string;
  commonName?: string;
  registryId: string;
  region?: string;
  note?: string;
  certainty: "draft" | "reviewed" | string;
  overlap: boolean;
  method: AnnotationMethod;
  kind?: AnnotationKind;
  /** Single source-image pixel coordinate for a point landmark. */
  point?: [number, number];
  labelAnchor?: [number, number];
  points: Array<[number, number]>;
}

export interface AnnotationImage {
  imageId: string;
  file: string;
  width: number;
  height: number;
  annotationMethod: AnnotationMethod;
  sourceLabel: string;
  structures: AnnotationStructure[];
}

interface AnnotationFile {
  schema: string;
  generated: string;
  reviewStatus: string;
  notice: string;
  coordinateSpace: string;
  images: Record<string, AnnotationImage>;
}

const DATA = raw as unknown as AnnotationFile;

export const ANNOTATION_SCHEMA = DATA.schema;
export const ANNOTATION_GENERATED = DATA.generated;
export const ANNOTATION_REVIEW_STATUS = DATA.reviewStatus;
export const ANNOTATION_NOTICE = DATA.notice;
export const ANNOTATED_IMAGES: AnnotationImage[] = Object.values(DATA.images);

export function annotationForImage(imageId: string): AnnotationImage | null {
  return DATA.images[imageId] ?? null;
}

export function annotationStructureById(imageId: string, structureId: string): AnnotationStructure | null {
  const image = annotationForImage(imageId);
  if (!image) return null;
  return image.structures.find((s) => s.id === structureId) ?? null;
}

export const ANNOTATED_IMAGE_IDS: string[] = ANNOTATED_IMAGES.map((image) => image.imageId);
export const ANNOTATION_STRUCTURE_COUNT = ANNOTATED_IMAGES.reduce((total, image) => total + image.structures.length, 0);
export const OUTLINE_IMAGES: AnnotationImage[] = ANNOTATED_IMAGES.filter((image) =>
  image.structures.some((s) => !isLandmark(s)),
);
export const LANDMARK_IMAGES: AnnotationImage[] = ANNOTATED_IMAGES.filter((image) =>
  image.structures.some((s) => isLandmark(s)),
);
export const OUTLINE_STRUCTURE_COUNT = OUTLINE_IMAGES.reduce(
  (total, image) => total + image.structures.filter((s) => !isLandmark(s)).length,
  0,
);
export const LANDMARK_STRUCTURE_COUNT = LANDMARK_IMAGES.reduce(
  (total, image) => total + image.structures.filter((s) => isLandmark(s)).length,
  0,
);
/** Number of distinct image-anatomy pairs with a draft outline (the honest label count). */
export const ANNOTATION_PAIR_COUNT = ANNOTATION_STRUCTURE_COUNT;
export const ANNOTATION_IMAGE_COUNT = ANNOTATED_IMAGES.length;

export function isLandmark(structure: AnnotationStructure): boolean {
  return structure.kind === "landmark" && Array.isArray(structure.point);
}

export function annotationKindLabel(structure: AnnotationStructure): string {
  if (structure.certainty === "reviewed") return isLandmark(structure) ? "Reviewed landmark point" : "Reviewed outline";
  return isLandmark(structure) ? "Draft landmark point · not medically reviewed" : "Draft outline · not medically reviewed";
}

export function annotationMethodLabel(method: AnnotationMethod): string {
  if (method === "manual-landmark-unreviewed") return "Draft point landmark";
  if (method === "expert-annotated") return "Expert annotation";
  if (method === "manual-trace-ai-assisted") return "Draft outline (traced with AI help)";
  if (method === "computer-assisted-contour") return "Draft outline (computer-assisted contour)";
  return "Draft outline";
}

/** Ray-casting point-in-polygon test in source-image pixel coordinates. */
export function pointInPolygon(x: number, y: number, points: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i][0];
    const yi = points[i][1];
    const xj = points[j][0];
    const yj = points[j][1];
    const crosses = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/** Nearest landmark within a generous touch/click radius, in source-image pixels. */
export function landmarkAtPoint(
  image: AnnotationImage,
  x: number,
  y: number,
  radius = Math.max(image.width, image.height) * 0.05,
): AnnotationStructure | null {
  let best: AnnotationStructure | null = null;
  let bestDist = radius;
  for (const s of image.structures) {
    if (!isLandmark(s) || !s.point) continue;
    const dist = Math.hypot(s.point[0] - x, s.point[1] - y);
    if (dist <= bestDist) {
      best = s;
      bestDist = dist;
    }
  }
  return best;
}

/** Return the topmost structure under a point. A nearby landmark wins; otherwise later outlines draw on top. */
export function structureAtPoint(image: AnnotationImage, x: number, y: number): AnnotationStructure | null {
  const landmark = landmarkAtPoint(image, x, y);
  if (landmark) return landmark;
  for (let i = image.structures.length - 1; i >= 0; i -= 1) {
    const s = image.structures[i];
    if (!isLandmark(s) && pointInPolygon(x, y, s.points)) return s;
  }
  return null;
}

/** Center of a structure: the marker point for landmarks, otherwise the polygon centroid. */
export function structureCenter(structure: AnnotationStructure): [number, number] {
  if (isLandmark(structure) && structure.point) return structure.point;
  let sx = 0;
  let sy = 0;
  for (const [x, y] of structure.points) {
    sx += x;
    sy += y;
  }
  const n = Math.max(1, structure.points.length);
  return [sx / n, sy / n];
}

/** Polygon path string in source-image pixels (empty for a point landmark). */
export function structurePath(structure: AnnotationStructure): string {
  if (isLandmark(structure)) return "";
  return structure.points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ") + " Z";
}
