/**
 * Public imaging availability. Mirrors configs/imaging_availability.json (the
 * source of truth for content review). Only public, cleared content is listed:
 * private atlas preview entries must never be added here.
 *
 * Keep this honest: the public build currently has ONE viewable region (knee,
 * simulated MRI) and no real CT, MRI, X-ray or bone-model images.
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
  { id: "real_ct", label: "Real CT imaging", state: "none_public", detail: "No public CT volume has cleared rights and qualified-reader review yet." },
  { id: "real_mri", label: "Real MRI imaging", state: "none_public", detail: "No real patient MRI is included; MRNet images are restricted and not redistributed." },
  { id: "xray", label: "X-ray imaging", state: "none_public", detail: "No X-ray study is included. X-rays are never converted into MRI-like slices." },
  { id: "bone_model", label: "Anatomical bone model", state: "none_public", detail: "No bone model is public yet; finger models are unreviewed and private." },
  { id: "simulated", label: "Simulated imaging", state: "available", detail: "Three synthetic knee MRI exams (axial, coronal, sagittal), with model inputs and verified heatmaps." },
  { id: "reference_only", label: "Reference only", state: "reference", detail: "Anatomy entries with no viewable image in this edition." },
];

export const IMAGING_REGIONS: AvailabilityRegion[] = [
  { priority: 1, id: "knee", name: "Knee", modality: "simulated MRI", category: "simulated", available: true, structure_ids: ["knee_joint", "femur", "tibia", "fibula", "patella", "ligaments", "menisci", "cartilage", "tendons"], detail: "Simulated knee MRI: 3 synthetic exams, 3 planes. Not real anatomy and not for anatomical identification." },
  { priority: 2, id: "shoulder", name: "Shoulder", modality: null, category: "reference_only", available: false, structure_ids: ["shoulder_joint", "scapula", "clavicle", "humerus"], detail: "Reference only. Candidates need rights clearance and reader review." },
  { priority: 3, id: "elbow", name: "Elbow", modality: null, category: "reference_only", available: false, structure_ids: ["elbow_joint", "humerus", "radius", "ulna"], detail: "Reference only. Candidates need rights clearance and reader review." },
  { priority: 4, id: "wrist", name: "Wrist", modality: null, category: "reference_only", available: false, structure_ids: ["wrist", "radius", "ulna", "scaphoid", "lunate", "triquetrum", "pisiform", "trapezium", "trapezoid", "capitate", "hamate"], detail: "Reference only. Candidates need rights clearance and reader review." },
  { priority: 5, id: "hand_fingers", name: "Hand and fingers", modality: null, category: "reference_only", available: false, structure_ids: ["hand", "metacarpals", "hand_phalanges", "thumb"], detail: "Reference only. Finger bone shape models exist in the private owner preview only and are unreviewed." },
  { priority: 6, id: "cervical_spine", name: "Cervical spine", modality: null, category: "reference_only", available: false, structure_ids: ["cervical_spine", "vertebral_column"], detail: "Reference only. Candidate CT datasets need licence-version review and reader review." },
  { priority: 7, id: "thoracic_spine", name: "Thoracic spine", modality: null, category: "reference_only", available: false, structure_ids: ["thoracic_spine", "ribs", "vertebral_column"], detail: "Reference only. Candidate CT datasets need rights review and reader review." },
  { priority: 8, id: "lumbar_spine", name: "Lumbar spine", modality: null, category: "reference_only", available: false, structure_ids: ["lumbar_spine", "sacrum", "intervertebral_discs", "vertebral_column"], detail: "Reference only. Private preview CT volumes are unpublished and unreviewed." },
  { priority: 9, id: "pelvis", name: "Pelvis", modality: null, category: "reference_only", available: false, structure_ids: ["pelvis", "ilium", "ischium", "pubis", "sacrum"], detail: "Reference only. Needs rights review and reader review." },
  { priority: 10, id: "hip", name: "Hip", modality: null, category: "reference_only", available: false, structure_ids: ["hip_joint", "femur", "pelvis"], detail: "Reference only. Needs rights review and reader review." },
  { priority: 11, id: "ankle", name: "Ankle", modality: null, category: "reference_only", available: false, structure_ids: ["ankle_joint", "tibia", "fibula", "talus"], detail: "Reference only. The foot bone model does not cover the ankle joint." },
  { priority: 12, id: "foot_toes", name: "Foot and toes", modality: null, category: "reference_only", available: false, structure_ids: ["foot", "talus", "calcaneus", "navicular", "cuboid", "cuneiforms", "metatarsals", "toe_phalanges"], detail: "Reference only. A foot bone model exists in the private owner preview only and is unreviewed." },
  { priority: 13, id: "ribs_sternum", name: "Ribs and sternum", modality: null, category: "reference_only", available: false, structure_ids: ["ribs", "sternum", "thoracic_spine"], detail: "Reference only. Needs rights review and reader review." },
  { priority: 14, id: "skull_jaw", name: "Skull and jaw", modality: null, category: "reference_only", available: false, structure_ids: ["skull", "mandible"], detail: "Reference only. Needs rights review and reader review." },
  { priority: 15, id: "other_extremities", name: "Remaining extremity structures", modality: null, category: "reference_only", available: false, structure_ids: ["clavicle", "radius", "ulna", "metacarpals", "hand_phalanges", "metatarsals", "toe_phalanges"], detail: "Reference only. Needs rights review and reader review." },
];

export const AVAILABLE_REGIONS = IMAGING_REGIONS.filter((r) => r.available);
export const REFERENCE_ONLY_REGIONS = IMAGING_REGIONS.filter((r) => !r.available);
