import { LESSON_CONTENT, type CatalogLessonId } from "./lessons.data";

/**
 * Intentional learning pathways for OrthoScope 2.0.
 *
 * Every pathway lists real lesson ids in recommended order and links to the
 * public images, cases or comparisons that support the sequence. Progress is
 * the same local browser record used on the Learn page; nothing is sent to a
 * server.
 */
export interface LearningPathway {
  id: string;
  title: string;
  shortTitle: string;
  audience: string;
  description: string;
  lessonIds: CatalogLessonId[];
  resources: Array<{ label: string; href: string }>;
}

export const PATHWAYS: LearningPathway[] = [
  {
    id: "getting-started",
    title: "Getting started with medical imaging",
    shortTitle: "Getting started",
    audience: "New to X-ray, CT and MRI",
    description: "Build the basic vocabulary: what each method measures, how images are oriented, and how to identify a structure.",
    lessonIds: ["modalities", "mri_basics", "xray_basics", "ct_basics", "planes", "anatomy_basics", "perspectives"],
    resources: [
      { label: "First look: chest X-ray and CT stack", href: "/educators#teaching-collections" },
      { label: "Compare X-ray with CT", href: "/compare?preset=chest-xray-ct" },
    ],
  },
  {
    id: "human-anatomy",
    title: "Human anatomy through images",
    shortTitle: "Human anatomy",
    audience: "Anatomy and pre-health students",
    description: "Tour the limbs, spine, trunk and head using real images with draft outlines and point landmarks.",
    lessonIds: ["upper_limb", "lower_limb", "trunk_anatomy", "head_neck", "joints", "normal_abnormal"],
    resources: [
      { label: "Anatomy Explorer", href: "/anatomy" },
      { label: "Hand X-ray with draft outlines", href: "/explore?region=hand&image=hand-dorsoplantar" },
      { label: "Torso CT volume: three planes", href: "/explore?region=abdomen-pelvis&volume=ct-torso" },
    ],
  },
  {
    id: "sports-medicine",
    title: "Sports medicine and musculoskeletal injury",
    shortTitle: "Sports medicine",
    audience: "Sports medicine, physiotherapy and athletic training students",
    description: "Connect joint anatomy with the injuries seen in clinic: knee ligaments, shoulder labrum, fractures and normal variants.",
    lessonIds: ["joints", "knee_ligaments", "shoulder_labrum", "fracture_xray_ct", "normal_abnormal"],
    resources: [
      { label: "ACL tear case", href: "/cases#acl-tear" },
      { label: "MCL, ACL and meniscus tear case", href: "/cases#mcl-unhappy-triad" },
      { label: "Knee normal vs osteoarthritis", href: "/compare?preset=knee-oa-normal" },
    ],
  },
  {
    id: "advanced-imaging",
    title: "Advanced imaging and responsible AI",
    shortTitle: "Advanced imaging",
    audience: "Advanced students, educators and researchers",
    description: "Go from MRI weighting and real multiplanar volumes to segmentation, model heatmaps and the limits of validation.",
    lessonIds: ["mri_weighting", "volumetric_planes", "slices", "preprocessing", "model_basics", "aggregation", "overlay", "validation"],
    resources: [
      { label: "Brain MRI: T1 vs T2", href: "/compare?preset=brain-mri-t1-t2" },
      { label: "Real CT volume", href: "/explore?region=abdomen-pelvis&volume=ct-torso" },
      { label: "Research model comparison", href: "/research/model-comparison" },
    ],
  },
];

export function pathwayById(id: string): LearningPathway | null {
  return PATHWAYS.find((p) => p.id === id) ?? null;
}

export function pathwayMinutes(pathway: LearningPathway): number {
  return pathway.lessonIds.reduce((sum, id) => sum + (LESSON_CONTENT[id]?.minutes ?? 0), 0);
}

export function pathwayForLesson(lessonId: CatalogLessonId): LearningPathway[] {
  return PATHWAYS.filter((p) => p.lessonIds.includes(lessonId));
}
