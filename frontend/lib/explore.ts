/**
 * OrthoScope 2.0 Explore map: body regions, their real public reference
 * images, and the comparison presets. Everything listed here exists in the
 * public build; nothing points at an image that is not shipped.
 */
import { ANNOTATED_IMAGE_IDS, annotationForImage } from "./annotations";
import { REFERENCE_IMAGES, REFERENCE_STACKS, referenceImageById, referenceStackById } from "./referenceImages";

export interface ExploreRegion {
  id: string;
  name: string;
  blurb: string;
  /** Single reference images (ids in referenceImagesData.json). */
  imageIds: string[];
  /** Scrollable sampled CT stacks. */
  stackIds: string[];
}

export const EXPLORE_REGIONS: ExploreRegion[] = [
  {
    id: "knee",
    name: "Knee",
    blurb: "Two knee X-rays and two sagittal MRI slices. Hover over the knee X-rays to identify the bones, then compare bone detail on X-ray with soft tissue on MRI.",
    imageIds: ["knee-ap", "knee-lateral", "knee-mri-t1", "knee-mri-pd-fs"],
    stackIds: [],
  },
  {
    id: "hand",
    name: "Hand",
    blurb: "A normal hand X-ray with 14 draft bone outlines: the five metacarpals, finger phalanges and the ends of the radius and ulna.",
    imageIds: ["hand-dorsoplantar"],
    stackIds: [],
  },
  {
    id: "shoulder",
    name: "Shoulder",
    blurb: "Two X-ray projections of a normal shoulder. The Grashey view looks straight at the joint; the Y view looks along the shoulder blade.",
    imageIds: ["shoulder-grashey", "shoulder-y"],
    stackIds: [],
  },
  {
    id: "chest",
    name: "Chest",
    blurb: "A chest X-ray and a scrollable axial CT stack. CT shows the lungs, heart, spine and ribs in cross-section without overlap.",
    imageIds: ["chest-pa"],
    stackIds: ["chest-ct"],
  },
  {
    id: "elbow",
    name: "Elbow",
    blurb: "Front and side X-rays of a normal elbow. Two views help separate the humerus, radius and ulna, which overlap on one view.",
    imageIds: ["elbow-ap", "elbow-lateral"],
    stackIds: [],
  },
  {
    id: "wrist",
    name: "Wrist",
    blurb: "Front and side X-rays of a normal wrist and the ends of the radius and ulna.",
    imageIds: ["wrist-dorsoplantar", "wrist-lateral"],
    stackIds: [],
  },
  {
    id: "ankle",
    name: "Ankle",
    blurb: "Frontal and lateral X-rays of a normal ankle.",
    imageIds: ["ankle-frontal", "ankle-lateral"],
    stackIds: [],
  },
  {
    id: "foot",
    name: "Foot",
    blurb: "A dorsoplantar X-ray of a normal right foot.",
    imageIds: ["foot-dorsoplantar"],
    stackIds: [],
  },
  {
    id: "cervical-spine",
    name: "Cervical spine",
    blurb: "Front and side X-rays of a normal neck spine (C1–C7) of a 20-year-old male.",
    imageIds: ["cervical-spine-ap", "cervical-spine-lateral"],
    stackIds: [],
  },
  {
    id: "abdomen-pelvis",
    name: "Abdomen and pelvis",
    blurb: "A 40-slice sampled axial CT stack from the upper abdomen to the hips and proximal femora.",
    imageIds: [],
    stackIds: ["abdomen-pelvis-ct"],
  },
];

export function exploreRegionById(id: string): ExploreRegion | null {
  return EXPLORE_REGIONS.find((r) => r.id === id) ?? null;
}

export function exploreRegionForImage(imageId: string): ExploreRegion | null {
  return EXPLORE_REGIONS.find((r) => r.imageIds.includes(imageId)) ?? null;
}

export function exploreRegionForStack(stackId: string): ExploreRegion | null {
  return EXPLORE_REGIONS.find((r) => r.stackIds.includes(stackId)) ?? null;
}

/** Images that have draft outlines, in Explore order. */
export const INTERACTIVE_IMAGE_IDS: string[] = EXPLORE_REGIONS.flatMap((region) =>
  region.imageIds.filter((id) => ANNOTATED_IMAGE_IDS.includes(id)),
);

/** Counts for honest status lines. */
export const EXPLORE_IMAGE_COUNT = REFERENCE_IMAGES.length;
export const EXPLORE_STACK_COUNT = REFERENCE_STACKS.length;
export const INTERACTIVE_IMAGE_COUNT = INTERACTIVE_IMAGE_IDS.length;

/** All preview items shown on Explore: annotated images first inside each region. */
export function regionHasAnnotations(region: ExploreRegion): boolean {
  return region.imageIds.some((id) => annotationForImage(id) !== null);
}

export function totalSlicesInRegion(region: ExploreRegion): number {
  return region.stackIds.reduce((sum, id) => sum + (referenceStackById(id)?.sliceCount ?? 0), 0);
}

/* ------------------------------------------------------------------ Compare */

export type CompareSide = { kind: "image"; id: string } | { kind: "stack"; id: string };

export interface CompareQuestion {
  prompt: string;
  options: Array<{ id: string; label: string }>;
  correct: string;
  explanation: string;
}

export interface ComparePreset {
  id: string;
  title: string;
  shortTitle: string;
  regionName: string;
  left: CompareSide;
  right: CompareSide;
  leftCaption: string;
  rightCaption: string;
  points: string[];
  disclosure: string;
  question?: CompareQuestion;
}

export const COMPARE_PRESETS: ComparePreset[] = [
  {
    id: "knee-views",
    title: "Knee X-ray: front view vs side view",
    shortTitle: "Knee views",
    regionName: "Knee",
    left: { kind: "image", id: "knee-ap" },
    right: { kind: "image", id: "knee-lateral" },
    leftCaption: "Anteroposterior (AP) view",
    rightCaption: "Lateral view",
    points: [
      "On the AP view the femur and tibia are seen end-on. The patella sits in front of the femur and is superimposed on it.",
      "On the lateral view the patella is separated in front of the joint, and the knee cap and joint space are easier to see.",
      "The fibula lies on the outer side of the leg and partly behind the tibia. Two views help show structures that overlap on one view.",
    ],
    disclosure:
      "Both images are normal knee radiographs by the same Wikimedia Commons author. The source pages do not confirm that they come from the same person. Positions are not synchronized.",
  },
  {
    id: "knee-mri-sequences",
    title: "Knee MRI: T1-weighted vs PD fat-suppressed",
    shortTitle: "MRI sequences",
    regionName: "Knee",
    left: { kind: "image", id: "knee-mri-t1" },
    right: { kind: "image", id: "knee-mri-pd-fs" },
    leftCaption: "T1-weighted (T1 TSE), sagittal",
    rightCaption: "Proton density, fat-suppressed (PD TSE FS), sagittal",
    points: [
      "These are two single reference slices, not a full stack, and they are not linked to any diagnosis.",
      "T1-weighted images show fat as bright. PD fat-suppressed images turn fat dark so that fluid and swelling stand out as bright.",
      "Look at the space around the bones and under the kneecap: it looks darker on the right image, while fluid-sensitive structures become more visible.",
    ],
    disclosure:
      "Both slices were uploaded to Wikimedia Commons by the same author (Ptrump16, Siemens MAGNETOM Aera 1.5T). The source pages do not confirm that they are from the same person. They are not registered, so positions are not synchronized.",
    question: {
      prompt: "Both slices show a knee in the same plane. On which sequence does fluid look brightest?",
      options: [
        { id: "left", label: "T1-weighted (left)" },
        { id: "right", label: "PD fat-suppressed (right)" },
        { id: "both", label: "Both look the same" },
      ],
      correct: "right",
      explanation:
        "On T1-weighted images, fat is bright and fluid is dark. Fat suppression turns fat dark, so fluid and inflammation appear bright on PD fat-suppressed images. That is why fluid-sensitive sequences help find tears and swelling. This is a general teaching point, not a diagnosis of these images.",
    },
  },
  {
    id: "knee-xray-mri",
    title: "Knee: X-ray vs MRI",
    shortTitle: "X-ray vs MRI",
    regionName: "Knee",
    left: { kind: "image", id: "knee-ap" },
    right: { kind: "image", id: "knee-mri-pd-fs" },
    leftCaption: "X-ray, AP view",
    rightCaption: "MRI, PD fat-suppressed, sagittal",
    points: [
      "X-rays show bone clearly: cortex, trabecular pattern, joint space and alignment. Soft tissues such as ligaments and menisci are not shown well.",
      "MRI uses magnetic fields and radio waves, not X-rays. It separates soft tissues such as menisci, ligaments, cartilage and tendons.",
      "These are different people or, at least, different examinations from different authors. This is a modality comparison, not a matched case.",
    ],
    disclosure:
      "The X-ray is by Mikael Häggström, M.D.; the MRI slice is by Ptrump16 (Wikimedia Commons). They are separate public images and may come from different people. Positions are not synchronized.",
  },
  {
    id: "shoulder-views",
    title: "Shoulder X-ray: Grashey view vs Y view",
    shortTitle: "Shoulder views",
    regionName: "Shoulder",
    left: { kind: "image", id: "shoulder-grashey" },
    right: { kind: "image", id: "shoulder-y" },
    leftCaption: "Grashey view (AP glenoid)",
    rightCaption: "Y (scapular) view",
    points: [
      "The Grashey view looks straight across the shoulder joint so the gap between the humeral head and the glenoid is clearer.",
      "The Y view looks along the shoulder blade. The humeral head should sit over the centre of the Y.",
      "Both images come from a shoulder with a history of recurrent dislocation, but the source reports no abnormality on these views. They are teaching examples of normal-looking anatomy, not a diagnosis.",
    ],
    disclosure:
      "Both images are by Mikael Häggström (Wikimedia Commons). The source pages do not confirm that they come from the same person. Positions are not synchronized.",
  },
  {
    id: "wrist-views",
    title: "Wrist X-ray: front view vs side view",
    shortTitle: "Wrist views",
    regionName: "Wrist",
    left: { kind: "image", id: "wrist-dorsoplantar" },
    right: { kind: "image", id: "wrist-lateral" },
    leftCaption: "Dorsoplantar (PA) view",
    rightCaption: "Lateral view",
    points: [
      "On the PA view the carpal bones sit side by side between the radius, ulna and metacarpals.",
      "On the lateral view the carpal bones overlap, which helps check their alignment from front to back.",
    ],
    disclosure:
      "Both images are normal wrist radiographs by Mikael Häggström, M.D. (Wikimedia Commons). The source pages do not confirm that they come from the same person. Positions are not synchronized.",
  },
  {
    id: "ankle-views",
    title: "Ankle X-ray: frontal view vs lateral view",
    shortTitle: "Ankle views",
    regionName: "Ankle",
    left: { kind: "image", id: "ankle-frontal" },
    right: { kind: "image", id: "ankle-lateral" },
    leftCaption: "Frontal view",
    rightCaption: "Lateral view",
    points: [
      "The frontal view shows the tibia, fibula and talus and the ankle joint space on both sides.",
      "The lateral view adds the side profile of the talus and calcaneus. The source notes that this lateral view is somewhat suboptimal: it does not look straight through the ankle joint.",
    ],
    disclosure:
      "Both images are by Mikael Häggström (Wikimedia Commons). The source pages do not confirm that they come from the same person. Positions are not synchronized.",
  },
  {
    id: "elbow-views",
    title: "Elbow X-ray: AP view vs lateral view",
    shortTitle: "Elbow views",
    regionName: "Elbow",
    left: { kind: "image", id: "elbow-ap" },
    right: { kind: "image", id: "elbow-lateral" },
    leftCaption: "Anteroposterior (AP) view",
    rightCaption: "Lateral view",
    points: [
      "The AP view shows the humerus, radius and ulna side by side.",
      "The lateral view shows how the three bones fit together from the side. It is the standard second view of the elbow.",
    ],
    disclosure:
      "Both images are normal elbow radiographs by Mikael Häggström, M.D. (Wikimedia Commons). The source pages do not confirm that they come from the same person. Positions are not synchronized.",
  },
  {
    id: "cervical-views",
    title: "Cervical spine X-ray: AP view vs lateral view",
    shortTitle: "Cervical spine",
    regionName: "Cervical spine",
    left: { kind: "image", id: "cervical-spine-ap" },
    right: { kind: "image", id: "cervical-spine-lateral" },
    leftCaption: "Anteroposterior (AP) view",
    rightCaption: "Lateral view",
    points: [
      "The AP view shows the stacked vertebral bodies from the front, with the jaw and skull base above.",
      "The lateral view shows the alignment of the vertebral bodies and the spaces between them from the side.",
    ],
    disclosure:
      "Both images are public-domain cervical spine radiographs of a 20-year-old male (UC San Diego Health Department of Radiology, Wikimedia Commons). Positions are not synchronized.",
  },
  {
    id: "chest-xray-ct",
    title: "Chest: X-ray vs CT",
    shortTitle: "Chest X-ray vs CT",
    regionName: "Chest",
    left: { kind: "image", id: "chest-pa" },
    right: { kind: "stack", id: "chest-ct" },
    leftCaption: "X-ray, posteroanterior view",
    rightCaption: "CT, axial slice stack",
    points: [
      "The chest X-ray is one projection: ribs, spine, heart and lungs overlap on one image.",
      "The CT stack is a series of cross-sections. Scroll the slider to move from the top of the chest to the upper abdomen.",
      "This is a modality comparison between two separate public examinations, not a matched case.",
    ],
    disclosure:
      "Both are by Mikael Häggström, M.D. (Wikimedia Commons), but they are separate examinations and may come from different people. The CT is a 40-slice sample of a 118-slice public set, not DICOM. Positions are not synchronized.",
  },
];

export function comparePresetById(id: string): ComparePreset | null {
  return COMPARE_PRESETS.find((p) => p.id === id) ?? null;
}

export function compareItemLabel(side: CompareSide): string {
  if (side.kind === "stack") {
    const stack = referenceStackById(side.id);
    return stack ? `${stack.title} (${stack.modality} stack)` : side.id;
  }
  const image = referenceImageById(side.id);
  return image ? `${image.title} — ${image.subtitle}` : side.id;
}

export function compareItemImage(side: CompareSide): { file: string; width: number; height: number } | null {
  if (side.kind === "stack") {
    const stack = referenceStackById(side.id);
    return stack ? { file: stack.slices[Math.floor(stack.sliceCount / 2)], width: stack.width, height: stack.height } : null;
  }
  const image = referenceImageById(side.id);
  return image ? { file: image.file, width: image.width, height: image.height } : null;
}
