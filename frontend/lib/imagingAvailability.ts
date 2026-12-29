/**
 * Public imaging availability (OrthoScope 2.0 release candidate).
 * Mirrors configs/imaging_availability.json, which is kept in sync by
 * tests/test_reference_images.py. Only public, cleared content is listed:
 * private atlas preview entries must never be added here.
 *
 * Public viewable content:
 * - 3 synthetic knee MRI exams (Research model exercise with verified heatmaps)
 * - 2 public CT slice stacks (chest; abdomen and pelvis), 80 sampled slices
 * - 1 real CT volume (70 labeled structures) and 1 real MRI volume (10 labels)
 * - 42 reference images: 33 X-rays, 6 MRI slices and 3 CT slices
 * - 19 documented pathology cases (27 images) on /cases
 * - 13 annotated images: 22 draft outlines on 3 X-rays and 92 draft landmark
 *   points on 10 images; all annotations are unreviewed
 * Reference images, volumes and cases are from public sources and are not
 * medically reviewed by OrthoScope unless stated otherwise (nowhere, yet).
 */
export type AvailabilityCategoryId = "real_ct" | "real_mri" | "xray" | "three_d" | "simulated" | "reference_only";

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
      "Two 40-slice CT stacks (chest; abdomen and pelvis) and one real CT volume (Torso CT, TotalSegmentator CT-Lite case s0147, CC BY 4.0) with 70 labeled structures, axial/coronal/sagittal planes, shared crosshair and window/level controls. Three single head CT slices are also online. Not DICOM; not medically reviewed.",
  },
  {
    id: "real_mri",
    label: "Real MRI imaging",
    state: "available",
    detail:
      "Six single MRI slices (knee T1 and PD fat-suppressed; brain T1 and T2; two shoulder labrum variants) and one real sagittal spine MRI volume (TotalSegmentator MRI v3 case s0666, CC BY 4.0) with 10 labeled structures. Separate from the simulated knee MRI model exercise.",
  },
  {
    id: "xray",
    label: "X-ray imaging",
    state: "available",
    detail:
      "33 public normal-anatomy X-rays covering chest, shoulder (Grashey, Y and axial), elbow, wrist, hand, fingers, pelvis, hip, femur, knee, tibia, ankle, foot, toes, lumbar spine, cervical spine, skull (1924 print and modern) and jaw. Licenses: CC0 1.0, public domain (UC San Diego Health, Wikimedia VRT ticket 2018030210000886; 1924 print), CC BY 4.0 and CC BY-SA 4.0/3.0. X-rays are never converted into MRI-like slices.",
  },
  {
    id: "three_d",
    label: "3D surface models",
    state: "available",
    detail:
      "12 simplified surfaces derived from the CT dataset label masks (marching cubes with decimation; liver, spleen, right kidney, left kidney, stomach, heart, aorta, urinary bladder, pancreas, vertebra L3, right hip bone, left femur). Teaching aids only; not measured anatomy and not medically reviewed.",
  },
  {
    id: "simulated",
    label: "Simulated imaging",
    state: "available",
    detail: "Three synthetic knee MRI exams (axial, coronal, sagittal), with model inputs and verified heatmaps.",
  },
  {
    id: "reference_only",
    label: "Documented cases",
    state: "reference",
    detail:
      "19 documented pathology cases (27 images) on /cases, kept separate from normal-anatomy references. Text is general teaching based on the source descriptions; not medically reviewed.",
  },
];

export const IMAGING_REGIONS: AvailabilityRegion[] = [
  {
    priority: 1,
    id: "knee",
    name: "Knee",
    modality: "X-ray, MRI slices, cases",
    category: "xray",
    available: true,
    structure_ids: ["knee_joint", "femur", "tibia", "fibula", "patella", "ligaments", "menisci", "cartilage", "tendons"],
    detail:
      "2 annotated knee X-rays (draft outlines), 2 knee MRI slices, 8 documented cases (tibial plateau fracture X-ray vs CT, ACL tear, Baker cyst, discoid meniscus, osteoarthritis, patellar dislocation, combined ACL/MCL/meniscus tears, osteochondritis dissecans). Simulated knee MRI in Research.",
  },
  {
    priority: 2,
    id: "shoulder",
    name: "Shoulder",
    modality: "X-ray, MRI slices, case",
    category: "xray",
    available: true,
    structure_ids: ["shoulder_joint", "scapula", "clavicle", "humerus"],
    detail:
      "3 public shoulder X-rays (Grashey with draft landmark points, Y and axial; axial by Hellerhoff), 2 MRI slices of normal labrum variants (sublabral recess, Buford complex), 1 dislocation case with Bankart and Hill-Sachs lesions, and the shoulder AP vs axial comparison.",
  },
  {
    priority: 3,
    id: "elbow",
    name: "Elbow",
    modality: "X-ray, case",
    category: "xray",
    available: true,
    structure_ids: ["elbow_joint", "humerus", "radius", "ulna"],
    detail: "2 public elbow X-rays (AP with draft landmark points and lateral, CC0 1.0) and 1 case of a child's healing supracondylar fracture.",
  },
  {
    priority: 4,
    id: "wrist",
    name: "Wrist",
    modality: "X-ray",
    category: "xray",
    available: true,
    structure_ids: ["wrist", "radius", "ulna", "scaphoid", "lunate", "triquetrum", "pisiform", "trapezium", "trapezoid", "capitate", "hamate"],
    detail: "2 public wrist X-rays (dorsoplantar and lateral, CC0 1.0). The dorsoplantar view carries draft landmark points for all eight carpal bones, distal radius, distal ulna and ulnar styloid (unreviewed), plus documented scaphoid fracture and scapholunate instability cases.",
  },
  {
    priority: 5,
    id: "hand_fingers",
    name: "Hand and fingers",
    modality: "X-ray",
    category: "xray",
    available: true,
    structure_ids: ["hand", "metacarpals", "hand_phalanges", "thumb"],
    detail:
      "3 public hand X-rays (dorsoplantar annotated, lateral, oblique) and 1 fifth-finger X-ray showing a normal nutrient canal. Hand oblique vs lateral comparison available.",
  },
  {
    priority: 6,
    id: "cervical_spine",
    name: "Cervical spine",
    modality: "X-ray, CT volume",
    category: "xray",
    available: true,
    structure_ids: ["cervical_spine", "vertebral_column"],
    detail:
      "2 public cervical spine X-rays (AP and lateral; public domain under US medical-imaging rules, Wikimedia VRT ticket 2018030210000886), from UC San Diego Health. The lateral view carries draft landmark points for C1 to C7, two disc spaces and the C2 spinous process (unreviewed). The CT volume labels only the lower thoracic to sacral spine, so the cervical spine uses the X-rays alone.",
  },
  {
    priority: 7,
    id: "thoracic_spine",
    name: "Thoracic spine",
    modality: "X-ray, CT stack, CT volume, case",
    category: "real_ct",
    available: true,
    structure_ids: ["thoracic_spine", "ribs", "vertebral_column"],
    detail:
      "Thoracic spine on the lateral chest radiograph, in the chest CT stack, and labeled as T9–T12 in the CT volume (dataset labels, unreviewed). One dedicated thoracic scoliosis X-ray case is included separately; no normal dedicated thoracic spine X-ray was found.",
  },
  {
    priority: 8,
    id: "lumbar_spine",
    name: "Lumbar spine",
    modality: "X-ray, MRI volume, CT volume",
    category: "xray",
    available: true,
    structure_ids: ["lumbar_spine", "sacrum", "intervertebral_discs", "vertebral_column"],
    detail:
      "AP and lateral lumbar spine X-rays of a 34-year-old man (CC BY-SA 4.0), plus a sagittal spine MRI volume (vertebrae as one merged mask, discs, spinal cord) and T9–T12, L1–L5, S1 and sacrum labels in the CT volume.",
  },
  {
    priority: 9,
    id: "pelvis",
    name: "Pelvis",
    modality: "X-ray, CT stack, CT volume",
    category: "xray",
    available: true,
    structure_ids: ["pelvis", "ilium", "ischium", "pubis", "sacrum"],
    detail: "AP pelvis X-ray of an 18-year-old man with draft landmark points for the iliac wings, sacrum, sacroiliac joints, acetabula, femoral heads and necks, greater trochanters, pubic symphysis and obturator foramina (public domain, UC San Diego Health; unreviewed), the abdomen/pelvis CT stack and the CT volume (sacrum and both hip bones labeled).",
  },
  {
    priority: 10,
    id: "hip",
    name: "Hip",
    modality: "X-ray, CT stack, CT volume, case",
    category: "xray",
    available: true,
    structure_ids: ["hip_joint", "femur", "pelvis"],
    detail:
      "Dedicated AP hip X-ray (CC0 1.0, small 330 × 280 source), hip joints in the CT stack and volume (hip bones and femora labeled), and 1 hip fracture case with X-ray and CT.",
  },
  {
    priority: 11,
    id: "ankle",
    name: "Ankle",
    modality: "X-ray, cases",
    category: "xray",
    available: true,
    structure_ids: ["ankle_joint", "tibia", "fibula", "talus"],
    detail: "3 public ankle X-rays (frontal with draft landmark points, lateral, lateral oblique; CC0 1.0), 1 ankle fracture case (Danis-Weber), 1 Achilles tendon rupture case and 1 ankle osteochondritis dissecans case (X-ray and CT).",
  },
  {
    priority: 12,
    id: "foot_toes",
    name: "Foot and toes",
    modality: "X-ray, case",
    category: "xray",
    available: true,
    structure_ids: ["foot", "talus", "calcaneus", "navicular", "cuboid", "cuneiforms", "metatarsals", "toe_phalanges"],
    detail: "2 public foot X-rays (dorsoplantar with draft landmark points for the talus, calcaneus, navicular, cuboid, cuneiforms, metatarsals and great toe; lateral) and 1 lateral second-toe X-ray (CC0 1.0).",
  },
  {
    priority: 13,
    id: "ribs_sternum",
    name: "Ribs and sternum",
    modality: "X-ray, CT stack, CT volume, case",
    category: "real_ct",
    available: true,
    structure_ids: ["ribs", "sternum", "thoracic_spine"],
    detail: "Ribs and sternum on the chest X-rays, CT stack and CT volume (ribs, sternum and costal cartilages labeled), plus 1 rib fracture case.",
  },
  {
    priority: 14,
    id: "skull_jaw",
    name: "Skull and jaw",
    modality: "X-ray, CT slices, MRI slices",
    category: "xray",
    available: true,
    structure_ids: ["skull", "mandible", "cervical_spine"],
    detail:
      "Historical lateral skull X-ray of a normal adult (1924), a modern lateral skull X-ray with draft landmark points (cranial vault, skull base, mandible, cervical spine; CC BY-SA 3.0), panoramic jaw X-ray (CC BY 4.0), 3 single head CT slices (axial, coronal, sagittal) and 2 brain MRI slices (T1 with draft landmark points for cortex, white matter, ventricles, lobes, thalamus, falx, skull and scalp fat; T2).",
  },
  {
    priority: 15,
    id: "other_extremities",
    name: "Remaining extremity structures",
    modality: "X-ray, CT volume, case",
    category: "xray",
    available: true,
    structure_ids: ["clavicle", "radius", "ulna", "metacarpals", "hand_phalanges", "metatarsals", "toe_phalanges"],
    detail:
      "Humerus (upper arm X-ray), femur (X-ray and CT volume labels), radius and ulna (elbow and wrist X-rays with draft landmark points), and a forearm fracture case. No openly licensed normal forearm X-ray was found.",
  },
];

export const AVAILABLE_REGIONS = IMAGING_REGIONS.filter((r) => r.available);
export const REFERENCE_ONLY_REGIONS = IMAGING_REGIONS.filter((r) => !r.available);
/** Matches the exported static bundle: 3 synthetic knee MRI model exams. */
export const SYNTHETIC_MODEL_EXAM_COUNT = 3;
