/**
 * Public imaging availability. Mirrors configs/imaging_availability.json (the
 * source of truth for content review). Only public, cleared content is listed:
 * private atlas preview entries must never be added here.
 *
 * Public viewable content:
 * - 3 synthetic knee MRI exams (model exercise with verified heatmaps)
 * - 2 public CT slice stacks (chest; abdomen and pelvis) on /reference
 * - 15 public X-rays (chest, shoulder, elbow, wrist, hand, knee, ankle, foot, cervical spine)
 * - 2 public knee MRI reference slices (CC BY-SA 4.0)
 * Reference images are normal-anatomy examples from Wikimedia Commons and are
 * not medically reviewed by OrthoScope.
 */
export type AvailabilityCategoryId = "real_ct" | "real_mri" | "xray" | "bone_model" | "simulated" | "reference_only";

export interface AvailabilityCategory {
  id: AvailabilityCategoryId;
  label: string;
  state: "available" | "none_public" | "reference";
  detail: string;
}

export interface AvailabilityRegion {
  priority: number;
  id: string;
  name: string;
  modality: string | null;
  category: AvailabilityCategoryId;
  available: boolean;
  structure_ids: string[];
  detail: string;
}

export const IMAGING_CATEGORIES: AvailabilityCategory[] = [
  {
    id: "real_ct",
    label: "Real CT imaging",
    state: "available",
    detail:
      "Two public normal-anatomy CT slice stacks on Reference images: chest, and abdomen/pelvis. Each shows 40 evenly spaced axial slices, not DICOM, with no measurements and no OrthoScope medical review.",
  },
  {
    id: "real_mri",
    label: "Real MRI imaging",
    state: "available",
    detail:
      "Two public single-slice knee MRI reference images (CC BY-SA 4.0) on Reference images. They are separate from the simulated knee MRI model exercise; no real diagnostic stack or heatmap is included.",
  },
  {
    id: "xray",
    label: "X-ray imaging",
    state: "available",
    detail:
      "15 public normal-anatomy X-rays on Reference images: chest, shoulder, elbow, wrist, hand, knee, ankle, foot and cervical spine. 13 are CC0 1.0; the 2 cervical spine views are public domain under US medical-imaging rules (Wikimedia VRT ticket 2018030210000886). X-rays are never converted into MRI-like slices.",
  },
  {
    id: "bone_model",
    label: "Anatomical bone model",
    state: "none_public",
    detail: "No bone model is public yet; finger and foot models are unreviewed and private.",
  },
  {
    id: "simulated",
    label: "Simulated imaging",
    state: "available",
    detail: "Three synthetic knee MRI exams (axial, coronal, sagittal), with model inputs and verified heatmaps.",
  },
  {
    id: "reference_only",
    label: "Reference only",
    state: "reference",
    detail: "Anatomy entries with no viewable image in this edition.",
  },
];

export const IMAGING_REGIONS: AvailabilityRegion[] = [
  {
    priority: 1,
    id: "knee",
    name: "Knee",
    modality: "simulated MRI, X-ray, MRI slice",
    category: "simulated",
    available: true,
    structure_ids: ["knee_joint", "femur", "tibia", "fibula", "patella", "ligaments", "menisci", "cartilage", "tendons"],
    detail:
      "Simulated knee MRI: 3 synthetic exams, 3 planes, with model heatmaps. Public reference: 2 knee X-rays (CC0 1.0) and 2 single knee MRI slices (CC BY-SA 4.0).",
  },
  {
    priority: 2,
    id: "shoulder",
    name: "Shoulder",
    modality: "X-ray, CT stack",
    category: "xray",
    available: true,
    structure_ids: ["shoulder_joint", "scapula", "clavicle", "humerus"],
    detail:
      "2 public shoulder X-rays (Grashey and Y views, CC0 1.0); shoulders also appear in the chest CT stack. Source notes a history of recurrent dislocation with no abnormality on these views.",
  },
  {
    priority: 3,
    id: "elbow",
    name: "Elbow",
    modality: "X-ray",
    category: "xray",
    available: true,
    structure_ids: ["elbow_joint", "humerus", "radius", "ulna"],
    detail: "2 public elbow X-rays (AP and lateral, CC0 1.0). Source reports normal anatomy and no injury.",
  },
  {
    priority: 4,
    id: "wrist",
    name: "Wrist",
    modality: "X-ray",
    category: "xray",
    available: true,
    structure_ids: ["wrist", "radius", "ulna", "scaphoid", "lunate", "triquetrum", "pisiform", "trapezium", "trapezoid", "capitate", "hamate"],
    detail:
      "2 public wrist X-rays (dorsoplantar and lateral, CC0 1.0) covering the wrist, distal radius and distal ulna. The source reports normal anatomy; individual carpal bones are not labelled in this edition.",
  },
  {
    priority: 5,
    id: "hand_fingers",
    name: "Hand and fingers",
    modality: "X-ray",
    category: "xray",
    available: true,
    structure_ids: ["hand", "metacarpals", "hand_phalanges", "thumb"],
    detail: "1 public hand X-ray (dorsoplantar, CC0 1.0), normal per source. Finger bone shape models stay private and unreviewed.",
  },
  {
    priority: 6,
    id: "cervical_spine",
    name: "Cervical spine",
    modality: "X-ray",
    category: "xray",
    available: true,
    structure_ids: ["cervical_spine", "vertebral_column"],
    detail:
      "2 public normal-anatomy cervical spine X-rays (anteroposterior and lateral; public domain under US medical-imaging rules, Wikimedia VRT ticket 2018030210000886), from UC San Diego Health via Bonepit. The source describes a normal cervical spine in a 20-year-old male. Not medically reviewed by OrthoScope.",
  },
  {
    priority: 7,
    id: "thoracic_spine",
    name: "Thoracic spine",
    modality: "CT stack, chest X-ray",
    category: "real_ct",
    available: true,
    structure_ids: ["thoracic_spine", "ribs", "vertebral_column"],
    detail:
      "Thoracic spine appears in the chest CT stack and chest X-ray. The CT source notes mild degenerative vertebral changes. Not medically reviewed by OrthoScope.",
  },
  {
    priority: 8,
    id: "lumbar_spine",
    name: "Lumbar spine",
    modality: "CT stack",
    category: "real_ct",
    available: true,
    structure_ids: ["lumbar_spine", "sacrum", "intervertebral_discs", "vertebral_column"],
    detail: "Lumbar spine and sacrum appear in lower slices of the abdomen and pelvis CT stack (40-slice sample). Not medically reviewed by OrthoScope.",
  },
  {
    priority: 9,
    id: "pelvis",
    name: "Pelvis",
    modality: "CT stack",
    category: "real_ct",
    available: true,
    structure_ids: ["pelvis", "ilium", "ischium", "pubis", "sacrum"],
    detail: "Pelvis, ilium, ischium, pubis and sacrum appear in the abdomen and pelvis CT stack. Not medically reviewed by OrthoScope.",
  },
  {
    priority: 10,
    id: "hip",
    name: "Hip",
    modality: "CT stack",
    category: "real_ct",
    available: true,
    structure_ids: ["hip_joint", "femur", "pelvis"],
    detail: "Hip joints and proximal femora appear in lower slices of the abdomen and pelvis CT stack. No dedicated hip X-ray yet. Not medically reviewed by OrthoScope.",
  },
  {
    priority: 11,
    id: "ankle",
    name: "Ankle",
    modality: "X-ray",
    category: "xray",
    available: true,
    structure_ids: ["ankle_joint", "tibia", "fibula", "talus"],
    detail:
      "2 public ankle X-rays (frontal and lateral, CC0 1.0). Source reports no injury; the lateral view is noted as somewhat suboptimal.",
  },
  {
    priority: 12,
    id: "foot_toes",
    name: "Foot and toes",
    modality: "X-ray",
    category: "xray",
    available: true,
    structure_ids: ["foot", "talus", "calcaneus", "navicular", "cuboid", "cuneiforms", "metatarsals", "toe_phalanges"],
    detail:
      "1 public foot X-ray (dorsoplantar, CC0 1.0) covering the foot, metatarsals and phalanges, normal per source. The foot bone model stays private and unreviewed.",
  },
  {
    priority: 13,
    id: "ribs_sternum",
    name: "Ribs and sternum",
    modality: "CT stack, chest X-ray",
    category: "real_ct",
    available: true,
    structure_ids: ["ribs", "sternum", "thoracic_spine"],
    detail:
      "Ribs and sternum appear on the chest CT stack; ribs, clavicles and scapulae appear on the chest X-ray. Not medically reviewed by OrthoScope.",
  },
  {
    priority: 14,
    id: "skull_jaw",
    name: "Skull and jaw",
    modality: null,
    category: "reference_only",
    available: false,
    structure_ids: ["skull", "mandible"],
    detail: "Reference only. No skull or jaw reference image is included yet.",
  },
  {
    priority: 15,
    id: "other_extremities",
    name: "Remaining extremity structures",
    modality: "X-ray, CT stack",
    category: "xray",
    available: true,
    structure_ids: ["clavicle", "radius", "ulna", "metacarpals", "hand_phalanges", "metatarsals", "toe_phalanges"],
    detail:
      "Clavicle, radius, ulna, metacarpals, hand phalanges, metatarsals and toe phalanges appear in the region-specific X-ray and CT reference images.",
  },
];

export const AVAILABLE_REGIONS = IMAGING_REGIONS.filter((r) => r.available);
export const REFERENCE_ONLY_REGIONS = IMAGING_REGIONS.filter((r) => !r.available);
/** Matches the exported static bundle: 3 synthetic knee MRI model exams. */
export const SYNTHETIC_MODEL_EXAM_COUNT = 3;
