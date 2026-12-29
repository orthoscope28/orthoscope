/**
 * Single source of truth for public content counts (OrthoScope 2.0).
 *
 * Every page that shows a count imports it from here. Counts are derived from
 * the shipped data files, never typed by hand.
 *
 * Counting rules (kept honest on the About page and in docs/release-2.0.md):
 *  - "Reference images" are single normal-anatomy images. Sampled CT stacks
 *    and volumes are counted separately and are never counted as images.
 *  - "Draft outlines" are individual unreviewed outline instances on X-rays.
 *  - "Volume labels" are structure labels in one volume. A structure labeled
 *    in two volumes counts twice as a label instance, once as a concept.
 *  - "Unique labeled structures" collapses left/right pairs and groups
 *    (ribs, vertebrae by spine region, lung lobes) into one anatomical concept.
 *  - "Externally reviewed annotations" and "reviewed cases" are zero: no
 *    clinician has reviewed any label or case for this release.
 */
import {
  ANNOTATED_IMAGES,
  LANDMARK_IMAGES,
  LANDMARK_STRUCTURE_COUNT,
  OUTLINE_IMAGES,
  OUTLINE_STRUCTURE_COUNT,
} from "./annotations";
import { CASES, CASE_IMAGE_COUNT } from "./cases";
import { COMPARE_PRESETS, EXPLORE_REGIONS } from "./explore";
import { LESSON_CATALOG } from "./lessons.data";
import { REFERENCE_IMAGES, REFERENCE_STACKS } from "./referenceImages";
import {
  CT_VOLUME_COUNT,
  MRI_VOLUME_COUNT,
  VOLUME_COUNT,
  VOLUME_LABEL_COUNT,
  VOLUME_MESH_COUNT,
  VOLUMES,
} from "./volumes";

/** Collapse a volume label key to an anatomical concept id used for de-duplication. */
export function volumeConceptKey(key: string): string {
  const base = key.replace(/_(left|right)$/, "");
  if (base.startsWith("rib_")) return "ribs";
  if (base.startsWith("vertebrae_")) {
    // Official TotalSegmentator keys: vertebrae_S1, vertebrae_L1..L5, T1..T12, C1..C7.
    const code = base.slice("vertebrae_".length);
    if (code.startsWith("S")) return "sacrum";
    if (code.startsWith("L")) return "lumbar_spine";
    if (code.startsWith("T")) return "thoracic_spine";
    if (code.startsWith("C")) return "cervical_spine";
    return "vertebrae";
  }
  if (base === "hip") return "pelvis";
  if (base === "clavicula") return "clavicle";
  if (base === "kidney_cyst") return "kidney_cyst";
  if (base.startsWith("gluteus")) return "gluteal_muscles";
  if (base.startsWith("autochthon")) return "deep_back_muscles";
  if (base.startsWith("lung_") && base.endsWith("lobe")) return "lung_lobes";
  if (base === "lung") return "lungs";
  return base;
}

const outlineConcepts = new Set(ANNOTATED_IMAGES.flatMap((image) => image.structures.map((s) => volumeConceptKey(s.registryId))));
const volumeConcepts = new Set(VOLUMES.flatMap((volume) => volume.structures.map((s) => volumeConceptKey(s.key))));

export const COUNTS = {
  referenceImages: REFERENCE_IMAGES.length,
  xrayImages: REFERENCE_IMAGES.filter((i) => i.modality === "X-ray").length,
  mriImages: REFERENCE_IMAGES.filter((i) => i.modality === "MRI").length,
  ctSliceImages: REFERENCE_IMAGES.filter((i) => i.modality === "CT").length,
  ctStacks: REFERENCE_STACKS.length,
  stackSlices: REFERENCE_STACKS.reduce((total, stack) => total + stack.sliceCount, 0),
  regions: EXPLORE_REGIONS.length,
  labelledImages: ANNOTATED_IMAGES.length,
  outlineImages: OUTLINE_IMAGES.length,
  landmarkImages: LANDMARK_IMAGES.length,
  draftOutlines: OUTLINE_STRUCTURE_COUNT,
  landmarkPoints: LANDMARK_STRUCTURE_COUNT,
  annotationInstances: OUTLINE_STRUCTURE_COUNT + LANDMARK_STRUCTURE_COUNT,
  volumes: VOLUME_COUNT,
  ctVolumes: CT_VOLUME_COUNT,
  mriVolumes: MRI_VOLUME_COUNT,
  volumeLabels: VOLUME_LABEL_COUNT,
  labelledVolumes: VOLUME_COUNT,
  labelInstances: OUTLINE_STRUCTURE_COUNT + LANDMARK_STRUCTURE_COUNT + VOLUME_LABEL_COUNT,
  uniqueLabelledStructures: new Set([...outlineConcepts, ...volumeConcepts]).size,
  threeDModels: VOLUME_MESH_COUNT,
  lessons: LESSON_CATALOG.length,
  comparisons: COMPARE_PRESETS.length,
  cases: CASES.length,
  caseImages: CASE_IMAGE_COUNT,
  externallyReviewedAnnotations: 0,
} as const;

export type ContentCounts = typeof COUNTS;
