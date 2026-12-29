/**
 * OrthoScope 2.0 Explore map: body regions, their public reference images,
 * labeled volumes, documented cases and the comparison presets. Everything
 * listed here exists in the public build; nothing points at a missing asset.
 */
import { ANNOTATED_IMAGE_IDS, annotationForImage } from "./annotations";
import { caseById, caseImageById, type PathologyCase } from "./cases";
import { REFERENCE_IMAGES, REFERENCE_STACKS, referenceImageById, referenceStackById } from "./referenceImages";
import { VOLUMES, volumeById } from "./volumes";

export interface ExploreRegion {
  id: string;
  name: string;
  blurb: string;
  /** Single reference images (ids in referenceImagesData.json). */
  imageIds: string[];
  /** Scrollable sampled CT stacks. */
  stackIds: string[];
  /** Real volumetric series with MPR viewer (ids in volumes.json). */
  volumeIds: string[];
  /** Documented pathology cases shown on /cases. */
  caseIds: string[];
}

export const EXPLORE_REGIONS: ExploreRegion[] = [
  {
    id: "knee",
    name: "Knee",
    blurb: "Knee X-rays, two sagittal MRI slices, fracture, ligament, meniscus and cyst cases. Hover, tap or use the keyboard on the knee X-ray to identify the bones.",
    imageIds: ["knee-ap", "knee-lateral", "knee-mri-t1", "knee-mri-pd-fs"],
    stackIds: [],
    volumeIds: [],
    caseIds: ["tibial-plateau-fracture", "acl-tear", "baker-cyst", "discoid-meniscus", "knee-osteoarthritis", "patellar-dislocation", "mcl-unhappy-triad", "ocd-knee"],
  },
  {
    id: "shoulder",
    name: "Shoulder",
    blurb: "Grashey, Y and axial shoulder X-rays with draft landmark points on the Grashey view, plus MRI of two normal labrum variants (sublabral recess and Buford complex).",
    imageIds: ["shoulder-grashey", "shoulder-y", "shoulder-axial", "shoulder-mri-sublabral", "shoulder-mri-buford"],
    stackIds: [],
    volumeIds: [],
    caseIds: ["shoulder-dislocation"],
  },
  {
    id: "hand",
    name: "Hand",
    blurb: "A normal hand dorsoplantar X-ray with 14 draft bone outlines, plus lateral and oblique views. Two views help separate bones that overlap.",
    imageIds: ["hand-dorsoplantar", "hand-lateral", "hand-oblique"],
    stackIds: [],
    volumeIds: [],
    caseIds: [],
  },
  {
    id: "chest",
    name: "Chest",
    blurb: "PA and lateral chest X-rays of the same person with draft landmark points on the PA view, a 40-slice CT stack, and a real 3D CT volume with labeled lungs, heart and spine. Coronal and sagittal planes are true reformats.",
    imageIds: ["chest-pa", "chest-lateral"],
    stackIds: ["chest-ct"],
    volumeIds: ["ct-torso"],
    caseIds: ["rib-fracture"],
  },
  {
    id: "elbow",
    name: "Elbow",
    blurb: "Front and side X-rays of a normal elbow with draft landmark points, plus a child's healing supracondylar fracture.",
    imageIds: ["elbow-ap", "elbow-lateral"],
    stackIds: [],
    volumeIds: [],
    caseIds: ["elbow-supracondylar-fracture"],
  },
  {
    id: "wrist",
    name: "Wrist",
    blurb: "Front and side X-rays of a normal wrist with draft landmark points on the eight carpal bones, plus scaphoid fracture and scapholunate instability cases.",
    imageIds: ["wrist-dorsoplantar", "wrist-lateral"],
    stackIds: [],
    volumeIds: [],
    caseIds: ["scaphoid-fracture", "scapholunate-instability"],
  },
  {
    id: "ankle",
    name: "Ankle",
    blurb: "Frontal, lateral and lateral oblique X-rays of a normal ankle with draft landmark points, plus fracture, Achilles tendon rupture and osteochondritis dissecans cases.",
    imageIds: ["ankle-frontal", "ankle-lateral", "ankle-lateral-oblique"],
    stackIds: [],
    volumeIds: [],
    caseIds: ["ankle-fracture", "achilles-tendon-rupture", "ocd-ankle"],
  },
  {
    id: "foot",
    name: "Foot",
    blurb: "Dorsoplantar and lateral X-rays of a normal foot, with draft landmark points on the talus, calcaneus, midfoot, metatarsals and great toe.",
    imageIds: ["foot-dorsoplantar", "foot-lateral"],
    stackIds: [],
    volumeIds: [],
    caseIds: [],
  },
  {
    id: "cervical-spine",
    name: "Cervical spine",
    blurb: "Front and side X-rays of a normal neck spine (C1–C7) of a 20-year-old male, with draft landmark points on the lateral view.",
    imageIds: ["cervical-spine-ap", "cervical-spine-lateral"],
    stackIds: [],
    volumeIds: [],
    caseIds: [],
  },
  {
    id: "brain",
    name: "Brain",
    blurb: "One normal head CT shown in axial, coronal and sagittal planes, and a T1-weighted / T2-weighted MRI pair of a normal brain with draft landmark points on the T1 image.",
    imageIds: ["brain-ct-axial", "brain-ct-coronal", "brain-ct-sagittal", "brain-mri-t1", "brain-mri-t2"],
    stackIds: [],
    volumeIds: [],
    caseIds: [],
  },
  {
    id: "skull",
    name: "Skull",
    blurb: "A modern digital lateral skull radiograph with draft landmark points, plus a historical lateral skull print from 1924 for comparison.",
    imageIds: ["skull-modern-lateral", "skull-lateral"],
    stackIds: [],
    volumeIds: [],
    caseIds: [],
  },
  {
    id: "jaw",
    name: "Jaw",
    blurb: "A panoramic dental radiograph (orthopantomogram) of one adult, showing the mandible, both jaws and all teeth.",
    imageIds: ["jaw-panoramic"],
    stackIds: [],
    volumeIds: [],
    caseIds: [],
  },
  {
    id: "lumbar-spine",
    name: "Lumbar spine",
    blurb: "AP and lateral lumbar spine X-rays of a 34-year-old man, a sagittal whole-spine MRI with labels for the vertebrae (one merged mask) and discs, and a CT volume with T9–T12, L1–L5, S1 and sacrum labels.",
    imageIds: ["lumbar-spine-ap", "lumbar-spine-lateral"],
    stackIds: [],
    volumeIds: ["mri-spine", "ct-torso"],
    caseIds: [],
  },
  {
    id: "spine-mri",
    name: "Whole spine",
    blurb: "A real sagittal spine MRI in 15 slices. Dataset labels cover the vertebrae (as one merged mask), intervertebral discs, spinal cord, brain, esophagus, liver, aorta, right lung and the deep back muscles.",
    imageIds: [],
    stackIds: [],
    volumeIds: ["mri-spine"],
    caseIds: [],
  },
  {
    id: "thoracic-spine",
    name: "Thoracic spine",
    blurb: "The thoracic spine on the lateral chest radiograph and in the labeled CT volume (T9–T12), plus a dedicated thoracic spine X-ray showing scoliosis.",
    imageIds: ["chest-lateral"],
    stackIds: [],
    volumeIds: ["ct-torso"],
    caseIds: ["thoracic-scoliosis"],
  },
  {
    id: "ribs",
    name: "Ribs",
    blurb: "Ribs on the chest radiograph and in the labeled CT volume, plus a rib fracture on a chest X-ray.",
    imageIds: ["chest-pa"],
    stackIds: [],
    volumeIds: ["ct-torso"],
    caseIds: ["rib-fracture"],
  },
  {
    id: "upper-arm",
    name: "Upper arm",
    blurb: "A radiograph of the proximal humerus showing a prominent deltoid tuberosity, a normal variant. The humerus is also labeled in the CT volume.",
    imageIds: ["humerus"],
    stackIds: [],
    volumeIds: ["ct-torso"],
    caseIds: [],
  },
  {
    id: "forearm",
    name: "Forearm",
    blurb: "No openly licensed normal forearm X-ray was found. The wrist and elbow X-rays show the ends of the radius and ulna, and one documented case shows both forearm bones broken.",
    imageIds: [],
    stackIds: [],
    volumeIds: [],
    caseIds: ["forearm-fracture"],
  },
  {
    id: "fingers",
    name: "Fingers",
    blurb: "A fifth-finger radiograph showing the phalanges and a normal nutrient canal.",
    imageIds: ["finger"],
    stackIds: [],
    volumeIds: [],
    caseIds: [],
  },
  {
    id: "pelvis",
    name: "Pelvis",
    blurb: "An AP pelvis X-ray of an 18-year-old man with draft landmark points, and a real CT volume where the sacrum and both hip bones are labeled.",
    imageIds: ["pelvis-ap"],
    stackIds: ["abdomen-pelvis-ct"],
    volumeIds: ["ct-torso"],
    caseIds: [],
  },
  {
    id: "hip",
    name: "Hip",
    blurb: "An AP hip radiograph (small source image), the hip joint in the labeled CT volume, and a hip fracture case with X-ray and CT.",
    imageIds: ["hip-normal"],
    stackIds: ["abdomen-pelvis-ct"],
    volumeIds: ["ct-torso"],
    caseIds: ["hip-fracture"],
  },
  {
    id: "femur",
    name: "Femur",
    blurb: "A radiograph of a normal femur, and the proximal femur in the labeled CT volume.",
    imageIds: ["femur"],
    stackIds: [],
    volumeIds: ["ct-torso"],
    caseIds: [],
  },
  {
    id: "lower-leg",
    name: "Lower leg",
    blurb: "Three radiographs of a normal tibia and fibula, including a magnified view of a normal nutrient canal.",
    imageIds: ["tibia"],
    stackIds: [],
    volumeIds: [],
    caseIds: [],
  },
  {
    id: "toes",
    name: "Toes",
    blurb: "A lateral second-toe radiograph with lines that mark the flexion angle at the proximal interphalangeal joint.",
    imageIds: ["toe"],
    stackIds: [],
    volumeIds: [],
    caseIds: [],
  },
  {
    id: "abdomen-pelvis",
    name: "Abdomen and pelvis",
    blurb: "A 40-slice sampled axial CT stack and a real CT volume with 70 labeled organs, bones, vessels and muscles. Scroll, window and highlight them in three planes.",
    imageIds: [],
    stackIds: ["abdomen-pelvis-ct"],
    volumeIds: ["ct-torso"],
    caseIds: [],
  },
];

export function exploreRegionById(id: string): ExploreRegion | null {
  return EXPLORE_REGIONS.find((r) => r.id === id) ?? null;
}

export function exploreRegionByName(name: string): ExploreRegion | null {
  return EXPLORE_REGIONS.find((r) => r.name === name) ?? null;
}

export function exploreRegionForImage(imageId: string): ExploreRegion | null {
  return EXPLORE_REGIONS.find((r) => r.imageIds.includes(imageId)) ?? null;
}

export function exploreRegionForStack(stackId: string): ExploreRegion | null {
  return EXPLORE_REGIONS.find((r) => r.stackIds.includes(stackId)) ?? null;
}

export function exploreRegionForVolume(volumeId: string): ExploreRegion | null {
  return EXPLORE_REGIONS.find((r) => r.volumeIds.includes(volumeId)) ?? null;
}

export function exploreRegionForCase(caseId: string): ExploreRegion | null {
  return EXPLORE_REGIONS.find((r) => r.caseIds.includes(caseId)) ?? null;
}

/** Images that have draft outlines, in Explore order. */
export const INTERACTIVE_IMAGE_IDS: string[] = EXPLORE_REGIONS.flatMap((region) =>
  region.imageIds.filter((id) => ANNOTATED_IMAGE_IDS.includes(id)),
);

/** Counts for honest status lines. */
export const EXPLORE_IMAGE_COUNT = REFERENCE_IMAGES.length;
export const EXPLORE_STACK_COUNT = REFERENCE_STACKS.length;
export const EXPLORE_VOLUME_COUNT = VOLUMES.length;
export const INTERACTIVE_IMAGE_COUNT = INTERACTIVE_IMAGE_IDS.length;

/** True when a region has any interactive dissection: draft outlines or a labeled volume. */
export function regionHasAnnotations(region: ExploreRegion): boolean {
  return region.imageIds.some((id) => annotationForImage(id) !== null) || region.volumeIds.length > 0;
}

export function totalSlicesInRegion(region: ExploreRegion): number {
  return region.stackIds.reduce((sum, id) => sum + (referenceStackById(id)?.sliceCount ?? 0), 0);
}

/* ------------------------------------------------------------------ Compare */

export type CompareSide = { kind: "image"; id: string } | { kind: "stack"; id: string } | { kind: "case"; id: string };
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
      "On the AP view the femur and tibia are seen along their long axes. The patella sits in front of the femur and is superimposed on it.",
      "On the lateral view the patella is seen in profile in front of the femur, so the kneecap and joint space are easier to see.",
      "The fibula lies on the outer side of the leg and partly behind the tibia. Two views help show structures that overlap on one view.",
    ],
    disclosure:
      "Both are knee radiographs by the same Wikimedia Commons author. The AP view is described by the source as normal; the lateral view notes a minimal osteophyte at the superior rim of the patellofemoral joint. The source pages do not confirm that they come from the same person. Positions are not synchronized.",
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
      "The Y view looks along the shoulder blade. The humeral head should sit over the center of the Y.",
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
      "Both images are by Mikael Häggström (Wikimedia Commons, CC0 1.0) and the source pages describe the ankle of the same 24-year-old man. Positions are not synchronized.",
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
  {
    id: "shoulder-ap-axial",
    title: "Shoulder X-ray: AP (Grashey) view vs axial view",
    shortTitle: "Shoulder AP vs axial",
    regionName: "Shoulder",
    left: { kind: "image", id: "shoulder-grashey" },
    right: { kind: "image", id: "shoulder-axial" },
    leftCaption: "AP (Grashey) view",
    rightCaption: "Axial view",
    points: [
      "The Grashey view is an AP view angled across the joint. It shows the gap between the humeral head and the glenoid and the top of the shoulder from the front.",
      "The axial view looks along the body from below. It shows the humeral head, the glenoid and the tuberosities from front to back.",
      "After a shoulder dislocation, the axial view helps show whether the head sits in front of or behind the glenoid.",
      "The axial image here also shows a prominent deltoid tuberosity, a normal variant on the outer humerus.",
    ],
    disclosure:
      "The Grashey view is by Mikael Häggström, M.D. (CC0 1.0); the axial view is by Hellerhoff (CC BY-SA 4.0, a 55-year-old). Separate people and separate examinations. Positions are not synchronized.",
    question: {
      prompt: "Which view best shows whether the humeral head lies in front of or behind the glenoid?",
      options: [
        { id: "ap", label: "AP (Grashey) view" },
        { id: "axial", label: "Axial view" },
        { id: "both", label: "Both views show it equally well" },
      ],
      correct: "axial",
      explanation:
        "On the axial view you look along the body from below, so front-to-back position is visible directly. On an AP view, forward and backward displacement is hidden by overlap. That is why an AP view and a second view (Y or axial) are both taken.",
    },
  },
  {
    id: "shoulder-labrum-variants",
    title: "Shoulder MRI: normal Buford variant vs Bankart lesion",
    shortTitle: "Labrum: normal vs tear",
    regionName: "Shoulder",
    left: { kind: "image", id: "shoulder-mri-buford" },
    right: { kind: "case", id: "bankart-mri" },
    leftCaption: "Normal Buford complex, axial T1 MRI",
    rightCaption: "Bankart lesion, axial MRI",
    points: [
      "The labrum is a ring of cartilage around the shoulder socket that deepens it.",
      "A Buford complex is a normal variant: the front (anterior) labrum is absent and a thick cord-like ligament fills the gap. It is not a tear and needs no treatment.",
      "A Bankart lesion is a tear of the front labrum and glenoid rim, usually after an anterior dislocation. On the right image the arrow points to the torn front labrum.",
      "Radiologists learn to tell these apart so that a normal variant is not treated as an injury.",
    ],
    disclosure:
      "Left image: RSatUSZ (Wikimedia Commons, CC BY-SA 3.0), a normal variant. Right image: Braegel (Wikimedia Commons, CC BY-SA 3.0), a Bankart lesion. Separate people and hospitals. Positions are not synchronized.",
    question: {
      prompt: "On shoulder MRI, which finding is a normal variant that can be mistaken for a tear?",
      options: [
        { id: "bankart", label: "Bankart lesion" },
        { id: "buford", label: "Buford complex" },
        { id: "hill-sachs", label: "Hill-Sachs lesion" },
        { id: "effusion", label: "Joint fluid" },
      ],
      correct: "buford",
      explanation:
        "A Buford complex (absent front labrum with a cord-like middle glenohumeral ligament) and an anterior sublabral recess are normal variants. A Bankart lesion and a Hill-Sachs lesion are injuries caused by dislocation.",
    },
  },
  {
    id: "brain-mri-t1-t2",
    title: "Brain MRI: T1-weighted vs T2-weighted",
    shortTitle: "Brain T1 vs T2",
    regionName: "Brain",
    left: { kind: "image", id: "brain-mri-t1" },
    right: { kind: "image", id: "brain-mri-t2" },
    leftCaption: "T1-weighted, axial",
    rightCaption: "T2-weighted, axial",
    points: [
      "The two images show a normal brain at the same axial slice level with two different weightings.",
      "On T1-weighted images, fat and white matter are bright, and cerebrospinal fluid (CSF) in the ventricles is dark.",
      "On T2-weighted images, fluid is bright. CSF in the ventricles and the fluid around the brain look white, which helps show swelling or fluid collections.",
      "T2 also makes gray matter lighter than white matter, the opposite of T1.",
    ],
    disclosure:
      "Both images are by 511KeV (Wikimedia Commons, CC BY-SA 4.0), uploaded as a T1 / T2 pair of axial slice 11. The source pages do not confirm that they are from the same person. Positions are not synchronized.",
    question: {
      prompt: "On which image does cerebrospinal fluid in the ventricles look bright?",
      options: [
        { id: "left", label: "T1-weighted (left)" },
        { id: "right", label: "T2-weighted (right)" },
        { id: "both", label: "Both look the same" },
      ],
      correct: "right",
      explanation:
        "Fluid has a long T2 relaxation time, so it stays bright on T2-weighted images. On T1-weighted images fluid is dark. Checking whether fluid is bright or dark is a quick way to tell T2-weighted from T1-weighted images.",
    },
  },
  {
    id: "brain-ct-planes",
    title: "Brain CT: axial vs sagittal planes",
    shortTitle: "Brain CT planes",
    regionName: "Brain",
    left: { kind: "image", id: "brain-ct-axial" },
    right: { kind: "image", id: "brain-ct-sagittal" },
    leftCaption: "Axial plane",
    rightCaption: "Sagittal plane",
    points: [
      "CT of the head uses X-rays from many angles to reconstruct cross-sections. Bone is white, air is black, and brain tissue is gray.",
      "The axial image is a horizontal slice: the two halves of the brain sit side by side and the dark ventricles are in the middle.",
      "The sagittal image is a vertical slice from front to back: the face, the corpus callosum and the brainstem appear in profile.",
      "The same examination can be shown in any plane. These are single slices, not the full volume.",
    ],
    disclosure:
      "Both images are by Mikael Häggström, M.D. (Wikimedia Commons, CC0 1.0), from a normal head CT without contrast. They are single 4 mm slices, not a stack, and positions are not synchronized.",
  },
  {
    id: "chest-lateral-pa",
    title: "Chest X-ray: PA view vs lateral view",
    shortTitle: "Chest PA vs lateral",
    regionName: "Chest",
    left: { kind: "image", id: "chest-pa" },
    right: { kind: "image", id: "chest-lateral" },
    leftCaption: "Posteroanterior (PA) view",
    rightCaption: "Lateral view",
    points: [
      "The PA view shows both lungs, the heart and the rib cage from the front. Much of the lung hides behind the heart and the diaphragm.",
      "The lateral view looks from the side. It shows the space behind the heart, the spine and the diaphragm from front to back.",
      "On the lateral view, the thoracic spine becomes easier to see; it normally looks darker (more black) toward the diaphragm.",
    ],
    disclosure:
      "Both images are by Mikael Häggström (Wikimedia Commons, CC0 1.0). The source pages state that they show the same 21-year-old woman. Positions are not synchronized.",
    question: {
      prompt: "Which view shows the spine and the space behind the heart without the heart in front of them?",
      options: [
        { id: "pa", label: "PA view (left)" },
        { id: "lateral", label: "Lateral view (right)" },
        { id: "both", label: "Both views equally" },
      ],
      correct: "lateral",
      explanation:
        "On the PA view the heart and spine sit in the middle of the picture, one behind the other. The lateral view looks from the side, so the spine and the back of the lungs are shown free of overlap from the heart.",
    },
  },
  {
    id: "lumbar-views",
    title: "Lumbar spine X-ray: AP view vs lateral view",
    shortTitle: "Lumbar views",
    regionName: "Lumbar spine",
    left: { kind: "image", id: "lumbar-spine-ap" },
    right: { kind: "image", id: "lumbar-spine-lateral" },
    leftCaption: "Anteroposterior (AP) view",
    rightCaption: "Lateral view",
    points: [
      "The AP view shows the five lumbar vertebrae stacked from the front, with the sacrum and pelvis below.",
      "The lateral view shows the curve of the lower back and the height of the disc spaces between the vertebral bodies.",
      "On the lateral view you can check the alignment of the back edges of the vertebral bodies.",
    ],
    disclosure:
      "Both images are by FitBro (Wikimedia Commons, CC BY-SA 4.0) and the source pages describe AP and lateral lumbar X-rays of the same 34-year-old man. Positions are not synchronized.",
  },
  {
    id: "ankle-oblique-view",
    title: "Ankle X-ray: frontal view vs lateral oblique view",
    shortTitle: "Ankle oblique",
    regionName: "Ankle",
    left: { kind: "image", id: "ankle-frontal" },
    right: { kind: "image", id: "ankle-lateral-oblique" },
    leftCaption: "Frontal view",
    rightCaption: "Lateral oblique view",
    points: [
      "The frontal view shows the tibia, fibula and talus and the ankle joint space on both sides.",
      "The lateral oblique view turns the ankle so that the back edge of the tibia is shown free of the fibula.",
      "A third view can show a fracture or a bone edge that is hidden on the two standard views.",
    ],
    disclosure:
      "Both images are by Mikael Häggström (Wikimedia Commons, CC0 1.0) and the source pages describe the ankle of the same 24-year-old man. The source notes that the plain lateral view is somewhat suboptimal. Positions are not synchronized.",
  },
  {
    id: "hand-views",
    title: "Hand X-ray: oblique view vs lateral view",
    shortTitle: "Hand views",
    regionName: "Hand",
    left: { kind: "image", id: "hand-oblique" },
    right: { kind: "image", id: "hand-lateral" },
    leftCaption: "Oblique view",
    rightCaption: "Lateral view",
    points: [
      "On the oblique view the fingers are slightly fanned out, so the metacarpals and phalanges overlap less.",
      "On the lateral view the hand is seen from the side: the metacarpals and fingers lie on top of each other, which is useful for checking alignment and for foreign bodies.",
      "A hand X-ray series usually combines a PA view with a lateral or oblique view.",
    ],
    disclosure:
      "Both images are by Mikael Häggström, M.D. (Wikimedia Commons, CC0 1.0). The source pages describe the left hand of a 31-year-old man. Positions are not synchronized.",
  },
  {
    id: "knee-oa-normal",
    title: "Knee X-ray: normal knee vs knee osteoarthritis",
    shortTitle: "Normal vs osteoarthritis",
    regionName: "Knee",
    left: { kind: "image", id: "knee-ap" },
    right: { kind: "case", id: "knee-oa-xray" },
    leftCaption: "Normal knee, AP view",
    rightCaption: "Knee osteoarthritis, AP view",
    points: [
      "In a typical normal knee the joint space between the femur and tibia is even, with smooth bone edges.",
      "In osteoarthritis the joint space is narrower, the bone under the cartilage is whiter (denser) and small bony spurs (osteophytes) form at the edges.",
      "Cartilage itself does not show on X-ray: its thickness is judged from the joint space.",
      "Weight-bearing and positioning affect the joint space, so a single view does not measure arthritis.",
    ],
    disclosure:
      "Left: normal knee X-ray by Mikael Häggström, M.D. (CC0 1.0). Right: knee osteoarthritis X-ray by James Heilman, MD (CC BY-SA 4.0). Different people. Positions are not synchronized. The text is general teaching, not a diagnosis of either image.",
    question: {
      prompt: "Which set of X-ray signs fits knee osteoarthritis?",
      options: [
        { id: "narrow-osteophytes", label: "Narrowed joint space, osteophytes and denser subchondral bone" },
        { id: "wide-clear", label: "A wider joint space with thin, sharp bone edges" },
        { id: "soft-tissue", label: "Swelling of the soft tissue only, with normal bone and joint space" },
        { id: "none", label: "No changes are visible on X-ray at all" },
      ],
      correct: "narrow-osteophytes",
      explanation:
        "Osteoarthritis shows as narrowed joint space (lost cartilage), osteophytes at the joint edges and subchondral sclerosis. Soft tissue changes alone are not the main X-ray sign.",
    },
  },
  {
    id: "tibial-plateau-xray-ct",
    title: "Tibial plateau fracture: X-ray vs CT 3D reconstruction",
    shortTitle: "Tibial plateau X-ray vs CT",
    regionName: "Knee",
    left: { kind: "case", id: "tibial-plateau-xray" },
    right: { kind: "case", id: "tibial-plateau-ct" },
    leftCaption: "X-ray",
    rightCaption: "CT, 3D bone reconstruction",
    points: [
      "The X-ray shows the fracture line and the step in the top of the tibia (the tibial plateau) on one projection.",
      "The CT 3D reconstruction shows the whole plateau surface: the dent where the joint surface is pushed down, and how far it reaches.",
      "Surgeons use CT to measure the depression and plan how to lift the joint surface back up.",
      "A 3D view is built from CT slices; it is not a different scan.",
    ],
    disclosure:
      "Both images are by LottieLattes (Wikimedia Commons, CC BY-SA 4.0) and show the same case as described by the source. The CT is one 3D reconstruction, not a stack. Positions are not synchronized.",
    question: {
      prompt: "What does the CT 3D view show better than the single X-ray in this case?",
      options: [
        { id: "depression", label: "The shape of the joint surface and how far it is pushed down" },
        { id: "acl", label: "Whether the anterior cruciate ligament is torn" },
        { id: "age", label: "The patient's age" },
        { id: "healing", label: "How quickly the fracture will heal" },
      ],
      correct: "depression",
      explanation:
        "CT removes overlap and shows the joint surface in three dimensions, so the size and depth of the depression are much clearer. Ligaments are soft tissue and need MRI; age and healing time cannot be read from the scan alone.",
    },
  },
  {
    id: "acl-t1-pd",
    title: "ACL tear MRI: T1-weighted vs proton density",
    shortTitle: "ACL T1 vs PD",
    regionName: "Knee",
    left: { kind: "case", id: "acl-t1" },
    right: { kind: "case", id: "acl-pd" },
    leftCaption: "T1-weighted, sagittal",
    rightCaption: "Proton density (PD), sagittal",
    points: [
      "The anterior cruciate ligament (ACL) runs diagonally from the femur to the tibia. A normal ACL is a tight dark band.",
      "On T1-weighted images, fat is bright and gives a clear picture of the bone marrow and the outline of the knee.",
      "On proton density images, the contrast between the dark ligament and the brighter joint tissue is stronger, so the torn and swollen ligament is easier to see.",
      "Both images come from the same knee as described by the source.",
    ],
    disclosure:
      "Both images are by Hellerhoff (Wikimedia Commons, CC BY-SA 3.0) and show the same knee with a torn ACL as described by the source. Positions are not synchronized.",
    question: {
      prompt: "Both images show the same knee with a torn ACL. Why do radiologists often use fluid-sensitive or PD images for ligaments?",
      options: [
        { id: "contrast", label: "They give better contrast between dark ligament and bright fluid or swollen tissue" },
        { id: "bone", label: "They show bone cortex better than any other sequence" },
        { id: "speed", label: "They are always faster than every other MRI sequence" },
        { id: "radiation", label: "They use ionizing radiation, unlike T1-weighted images" },
      ],
      correct: "contrast",
      explanation:
        "Ligaments are dark on most MRI sequences. PD and fluid-sensitive images make fluid and swelling bright, so a torn ligament and the fluid around it stand out. Speed depends on the sequence settings, and MRI uses no ionizing radiation, so both the speed and radiation options are wrong.",
    },
  },
  {
    id: "hip-fracture-xray-ct",
    title: "Hip fracture: X-ray vs CT",
    shortTitle: "Hip fracture X-ray vs CT",
    regionName: "Hip",
    left: { kind: "case", id: "hip-fracture-xray" },
    right: { kind: "case", id: "hip-fracture-ct" },
    leftCaption: "X-ray, AP view",
    rightCaption: "CT, coronal reconstruction",
    points: [
      "The AP X-ray shows a lateral femoral neck fracture of the left hip. A calibration ball lies beside the hip to help plan the implant size.",
      "CT shows the same region as cross-sections. On the coronal view the fracture line and the compressed bone are seen from front to back.",
      "X-ray is the first test for a suspected hip fracture. CT is used when the X-ray is unclear or when more detail is needed.",
    ],
    disclosure:
      "Left: Hellerhoff (CC BY-SA 4.0), a 44-year-old with a left lateral femoral neck fracture. Right: Mikael Häggström, M.D. (CC0 1.0), a 77-year-old. Two different patients, not a matched case. Positions are not synchronized.",
  },
  {
    id: "achilles-xray-ultrasound",
    title: "Achilles tendon rupture: X-ray vs ultrasound",
    shortTitle: "Achilles X-ray vs ultrasound",
    regionName: "Ankle",
    left: { kind: "case", id: "achilles-avulsion-xray" },
    right: { kind: "case", id: "achilles-rupture-ultrasound" },
    leftCaption: "X-ray, lateral ankle",
    rightCaption: "Ultrasound with radiograph inset",
    points: [
      "An X-ray shows bone. A torn Achilles tendon usually leaves the bone normal, unless it pulls off a small piece of the heel (avulsion fracture).",
      "An avulsion fracture appears on the lateral X-ray as a small bone flake behind the heel.",
      "Ultrasound shows the tendon itself. A rupture appears as a gap or dark break in the tendon fibres.",
    ],
    disclosure:
      "Left: Doc James (CC BY-SA 4.0), Achilles avulsion fracture. Right: Hellerhoff (CC BY-SA 3.0), Achilles rupture with no fracture on the radiograph. Different patients. Positions are not synchronized.",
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
  if (side.kind === "case") {
    return caseImageById(side.id)?.title ?? side.id;
  }
  const image = referenceImageById(side.id);
  return image ? `${image.title} — ${image.subtitle}` : side.id;
}

export function compareItemImage(side: CompareSide): { file: string; width: number; height: number } | null {
  if (side.kind === "stack") {
    const stack = referenceStackById(side.id);
    return stack ? { file: stack.slices[Math.floor(stack.sliceCount / 2)], width: stack.width, height: stack.height } : null;
  }
  if (side.kind === "case") {
    const image = caseImageById(side.id);
    return image ? { file: image.file, width: image.width, height: image.height } : null;
  }
  const image = referenceImageById(side.id);
  return image ? { file: image.file, width: image.width, height: image.height } : null;
}

/** Region that a comparison side belongs to (used for links back to Explore). */
export function compareRegionForSide(side: CompareSide): ExploreRegion | null {
  if (side.kind === "stack") return exploreRegionForStack(side.id);
  if (side.kind === "case") {
    const image = caseImageById(side.id);
    const item: PathologyCase | undefined = image ? caseById(image.caseId) : undefined;
    return item ? exploreRegionByName(item.region) ?? exploreRegionForCase(item.id) : null;
  }
  return exploreRegionForImage(side.id);
}

/** Volume shown at the start of a region (used to pick the default viewer). */
export function defaultVolumeForRegion(region: ExploreRegion): string | null {
  return region.volumeIds.find((id) => volumeById(id) !== undefined) ?? null;
}
