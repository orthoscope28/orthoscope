/**
 * Local, privacy-preserving search index for the public education edition.
 *
 * Everything is searched in the browser from shipped content. No query is sent
 * to a server and no search terms are stored. Anatomy entries, public reference
 * images, lessons and research/method pages are included; synonyms come from
 * the anatomy registry and education notes.
 */
import type { AnatomyResponse, AnatomyStructure } from "@/lib/api";
import { educationFor } from "@/lib/anatomyEducation";
import { IMAGING_REGIONS } from "@/lib/imagingAvailability";
import { LESSON_CATALOG } from "@/lib/lessons.data";
import { CASES } from "@/lib/cases";
import { exploreRegionForVolume } from "@/lib/explore";
import { VOLUMES } from "@/lib/volumes";
import {
  REFERENCE_IMAGES,
  REFERENCE_STACKS,
  type ReferenceImage,
  type ReferenceStack,
} from "@/lib/referenceImages";

export type SearchKind = "anatomy" | "imaging" | "lesson" | "research";
export type SearchAvailability = "viewable" | "reference-only" | "available";

export interface SearchItem {
  id: string;
  kind: SearchKind;
  title: string;
  subtitle: string;
  description: string;
  href: string;
  keywords: string[];
  modality?: string;
  region?: string;
  view?: string;
  availability: SearchAvailability;
  meta: string[];
}

export interface SearchFilters {
  kind: "all" | SearchKind;
  modality: string;
  region: string;
  availability: "all" | "viewable" | "reference-only";
  view: string;
}

export const EMPTY_SEARCH_FILTERS: SearchFilters = {
  kind: "all",
  modality: "all",
  region: "all",
  availability: "all",
  view: "all",
};

export const KIND_LABELS: Record<SearchKind, string> = {
  anatomy: "Anatomy",
  imaging: "Imaging",
  lesson: "Lesson",
  research: "Research & methods",
};

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokens(value: string): string[] {
  return normalizeSearchText(value).split(/\s+/).filter(Boolean);
}

function hasViewableAnatomy(structure: AnatomyStructure): boolean {
  return (structure.example_cases?.length ?? 0) > 0;
}

function referenceView(item: ReferenceImage | ReferenceStack): string {
  const text = normalizeSearchText(item.subtitle);
  if (text.includes("axial")) return "Axial";
  if (text.includes("sagittal")) return "Sagittal";
  if (text.includes("grashey")) return "Grashey";
  if (text.includes("scapular") || /^y\b/.test(text)) return "Y view";
  if (text.includes("lateral")) return "Lateral";
  if (text.includes("dorsoplantar") || /(^|\s)dp(\s|$)/.test(text)) return "Dorsoplantar";
  if (text.includes("anteroposterior") || /(^|\s)ap(\s|$)/.test(text)) return "AP";
  if (text.includes("posteroanterior") || /(^|\s)pa(\s|$)/.test(text)) return "PA";
  if (text.includes("frontal")) return "Frontal";
  return "Other view";
}

function anatomyKeywordMap(structures: AnatomyStructure[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const s of structures) {
    const common = educationFor(s.id)?.common_name ?? "";
    const values = [s.name, s.latin_name ?? "", common, ...(s.aliases ?? [])]
      .map((v) => v.trim())
      .filter(Boolean);
    map.set(s.id, values);
  }
  return map;
}

/**
 * Build the complete list of searchable items. Anatomy data is optional so the
 * page can render instantly and add anatomy results when the static index loads.
 */
export function buildSearchIndex(anatomy?: Pick<AnatomyResponse, "structures" | "regions"> | null): SearchItem[] {
  const items: SearchItem[] = [];
  const structures = anatomy?.structures ?? [];
  const regionName = new Map((anatomy?.regions ?? []).map((r) => [r.id, r.name]));
  const refIds = new Set([
    ...REFERENCE_IMAGES.flatMap((image) => image.structures),
    ...REFERENCE_STACKS.flatMap((stack) => stack.structures),
  ]);
  const structureKeywords = anatomyKeywordMap(structures);

  for (const s of structures) {
    const common = educationFor(s.id)?.common_name ?? "";
    const refs = refIds.has(s.id) || hasViewableAnatomy(s);
    const keywords = Array.from(
      new Set(
        [
          s.name,
          s.latin_name ?? "",
          common,
          ...(s.aliases ?? []),
          regionName.get(s.region) ?? s.region,
          ...(structureKeywords.get(s.id) ?? []),
          refs ? "image viewable reference" : "reference only no viewable image",
        ]
          .flatMap((v) => v.split(/\s+/))
          .map(normalizeSearchText)
          .filter(Boolean),
      ),
    );
    items.push({
      id: `anatomy:${s.id}`,
      kind: "anatomy",
      title: s.name,
      subtitle: common ? `${common}${s.latin_name ? ` · ${s.latin_name}` : ""}` : (s.latin_name ?? "Anatomy entry"),
      description: s.description,
      href: `/anatomy?structure=${encodeURIComponent(s.id)}`,
      keywords,
      region: regionName.get(s.region) ?? s.region,
      availability: refs ? "viewable" : "reference-only",
      meta: [refs ? "Viewable example" : "Reference only", regionName.get(s.region) ?? s.region],
    });
  }

  for (const image of REFERENCE_IMAGES) {
    const names = image.structures.flatMap((id) => structureKeywords.get(id) ?? [id.replace(/_/g, " ")]);
    items.push({
      id: `imaging:${image.id}`,
      kind: "imaging",
      title: `${image.title} — ${image.subtitle}`,
      subtitle: `${image.modality} · ${image.region} · ${image.license}`,
      description: image.description,
      href: `/reference?image=${encodeURIComponent(image.id)}`,
      keywords: Array.from(
        new Set(
          [
            image.title,
            image.subtitle,
            image.region,
            image.modality,
            image.license,
            "public reference normal anatomy radiograph xray mri",
            ...names,
          ]
            .flatMap((v) => tokens(v)),
        ),
      ),
      modality: image.modality,
      region: image.region,
      view: referenceView(image),
      availability: "viewable",
      meta: [image.modality, image.license, "Public reference"],
    });
  }

  for (const stack of REFERENCE_STACKS) {
    const names = stack.structures.flatMap((id) => structureKeywords.get(id) ?? [id.replace(/_/g, " ")]);
    items.push({
      id: `imaging:${stack.id}`,
      kind: "imaging",
      title: `${stack.title} — ${stack.subtitle}`,
      subtitle: `CT stack · ${stack.region} · ${stack.sliceCount} sampled slices · ${stack.license}`,
      description: stack.description,
      href: `/reference?stack=${encodeURIComponent(stack.id)}`,
      keywords: Array.from(
        new Set(
          [
            stack.title,
            stack.subtitle,
            stack.region,
            "CT computed tomography axial stack slices public reference normal anatomy",
            ...names,
          ]
            .flatMap((v) => tokens(v)),
        ),
      ),
      modality: "CT",
      region: stack.region,
      view: referenceView(stack),
      availability: "viewable",
      meta: ["CT stack", `${stack.sliceCount} slices`, stack.license],
    });
  }

  for (const volume of VOLUMES) {
    const region = exploreRegionForVolume(volume.id);
    items.push({
      id: `imaging:${volume.id}`,
      kind: "imaging",
      title: volume.title,
      subtitle: `${volume.modality} volume · ${volume.structures.length} labelled structures · three planes · ${volume.license}`,
      description: `${volume.description} Labels are the dataset's automatic segmentation and are not medically reviewed.`,
      href: `/explore?region=${region?.id ?? "abdomen-pelvis"}&volume=${encodeURIComponent(volume.id)}`,
      keywords: Array.from(
        new Set(
          [
            volume.title,
            volume.shortTitle,
            volume.modality,
            "volume volumetric mpr multiplanar axial coronal sagittal crosshair window level hounsfield orientation 3d surface",
            ...volume.structures.map((s) => s.name),
          ].flatMap((v) => tokens(v)),
        ),
      ),
      modality: volume.modality,
      region: region?.name ?? "Whole body",
      view: "MPR",
      availability: "viewable",
      meta: [`${volume.modality} volume`, `${volume.structures.length} labels`, volume.license],
    });
  }

  for (const caseItem of CASES) {
    items.push({
      id: `case:${caseItem.id}`,
      kind: "imaging",
      title: caseItem.title,
      subtitle: `Documented case · ${caseItem.region} · not medically reviewed`,
      description: caseItem.summary,
      href: `/cases#${caseItem.id}`,
      keywords: Array.from(
        new Set(
          [caseItem.title, caseItem.shortTitle, caseItem.region, "case pathology fracture tear injury abnormal documented example", caseItem.summary, ...caseItem.findings, ...caseItem.pointsToNotice].flatMap((v) => tokens(v)),
        ),
      ),
      modality: "Case",
      region: caseItem.region,
      view: "Case",
      availability: "viewable",
      meta: ["Documented case", caseItem.region, "Not medically reviewed"],
    });
  }

  for (const lesson of LESSON_CATALOG) {
    items.push({
      id: `lesson:${lesson.id}`,
      kind: "lesson",
      title: lesson.title,
      subtitle: `${lesson.level} · ${lesson.minutes} min · Interactive lesson`,
      description: lesson.objective,
      href: `/learn#${lesson.id}`,
      keywords: Array.from(
        new Set(
          [
            lesson.title,
            lesson.shortTitle,
            lesson.level,
            lesson.activityTitle,
            lesson.objective,
            ...lesson.explanation,
            ...lesson.activitySteps,
            lesson.quiz.question,
            ...lesson.quiz.options.map((o) => o.label),
            ...Object.values(lesson.quiz.feedback),
            ...lesson.references.map((r) => r.label),
          ].flatMap((v) => tokens(v)),
        ),
      ),
      availability: "available",
      meta: [lesson.level, `${lesson.minutes} min`],
    });
  }

  const research: Array<Omit<SearchItem, "kind" | "availability"> & { availability?: SearchItem["availability"] }> = [
    {
      id: "research:workspace",
      title: "Imaging Workspace — simulated knee MRI exercise",
      subtitle: "Synthetic knee MRI · model input · verified heatmaps",
      description:
        "Move through slices, compare planes and inspect the exact model input and verified heatmap for three synthetic knee MRI exams. Education and software testing only; not clinical evidence.",
      href: "/workspace?tour=1",
      keywords: tokens("workspace MRI model input heatmap explainability synthetic knee slice plane tour preprocessing"),
      modality: "Simulated MRI",
      region: "Knee",
      meta: ["Synthetic MRI", "3 exams"],
    },
    {
      id: "explore:images",
      title: "Explore medical images — hover and tap anatomy",
      subtitle: "X-ray · CT · MRI · interactive structure identification",
      description:
        "Choose a body part and explore real public X-ray, CT and MRI examples. Hover or tap draft outlines on X-rays, or use a real labelled CT or MRI volume in three planes with synchronized crosshairs, window and level controls and a 3D surface view.",
      href: "/explore",
      keywords: tokens("explore anatomy xray CT MRI volume mpr axial coronal sagittal crosshair window level 3d knee hand shoulder chest elbow wrist ankle foot spine liver brain interactive identify hover tap patella femur tibia fibula metacarpal outline"),
      modality: "X-ray, CT, MRI",
      region: "Whole body",
      meta: ["Interactive", "Draft outlines", "Volumes"],
    },
    {
      id: "explore:compare",
      title: "Compare medical images side by side",
      subtitle: "X-ray views · CT vs X-ray · MRI sequences",
      description:
        "Compare front and side X-ray views, T1-weighted and fat-suppressed MRI, and X-ray with CT or MRI. Each comparison explains what to notice and names its sources.",
      href: "/compare",
      keywords: tokens("compare side by side views projection MRI T1 T2 PD fat suppressed STIR CT xray modality sequence knee shoulder wrist ankle elbow spine"),
      modality: "X-ray, CT, MRI",
      region: "Whole body",
      meta: ["Comparison"],
    },
    {
      id: "learn:daily-challenge",
      title: "Daily anatomy challenge",
      subtitle: "Five quick questions on real images",
      description:
        "Identify a highlighted structure, spot the imaging method and name the body region. Every answer is explained; no account and no saved score.",
      href: "/learn#daily-challenge",
      keywords: tokens("daily challenge quiz question identify highlighted structure imaging modality body region practice"),
      modality: "Quiz",
      region: "Whole body",
      meta: ["Daily", "Quiz"],
    },
    {
      id: "research:compare",
      title: "Model comparison — mean pooling versus attention",
      subtitle: "Matched synthetic experiment · AUROC · paired intervals",
      description:
        "Compare two models where only the aggregation method changes. Results come from a synthetic fixture and do not measure clinical performance.",
      href: "/research/model-comparison",
      keywords: tokens("compare model attention mean pooling AUROC AUPRC validation statistics research"),
      meta: ["Research demo"],
    },
    {
      id: "research:methods",
      title: "Methods and limitations",
      subtitle: "Research question · reporting · what the results cannot show",
      description:
        "How the synthetic experiment is controlled, how heatmaps are verified, and why results are not external or clinical validation. Reporting follows CLAIM 2024 and TRIPOD+AI as aids.",
      href: "/about#methods",
      keywords: tokens("methods limitations CLAIM 2024 TRIPOD+AI validation bias synthetic reporting reproducibility model card"),
      meta: ["Methods", "Limitations"],
    },
    {
      id: "research:educators",
      title: "For educators and reviewers",
      subtitle: "Teaching collections · classroom activities · medical review packet",
      description:
        "Ready-to-use teaching collections, a structured medical-review packet and review register. No reviewer or endorsement is invented.",
      href: "/educators",
      keywords: tokens("educators teachers classroom teaching collections reviewer medical review packet worksheet citation"),
      meta: ["Educators", "Review"],
    },
    {
      id: "research:ai",
      title: "AI-assisted development disclosure",
      subtitle: "Responsible AI · how this site was built",
      description:
        "AI tools assisted with code and writing under the creator's direction. AI did not create the synthetic fixture, model outputs or medical review.",
      href: "/about#ai-disclosure",
      keywords: tokens("AI disclosure responsible AI assisted development transparency"),
      meta: ["Transparency"],
    },
  ];
  for (const r of research) {
    items.push({ ...r, kind: "research", availability: r.availability ?? "available" });
  }

  // Region-level entries make coverage questions (for example "cervical spine")
  // find both the anatomy entries and the region status.
  for (const region of IMAGING_REGIONS) {
    items.push({
      id: `research:region:${region.id}`,
      kind: "research",
      title: `${region.name} — imaging availability`,
      subtitle: region.available ? `Viewable: ${region.modality}` : "Reference only",
      description: region.detail,
      href: region.available ? "/#regions" : "/#regions",
      keywords: tokens(`${region.name} ${region.modality ?? ""} availability coverage region imaging ${region.structure_ids.join(" ").replace(/_/g, " ")}`),
      region: region.name,
      availability: region.available ? "viewable" : "reference-only",
      meta: [region.available ? "Available" : "Reference only"],
    });
  }

  return items;
}

function matchesFilters(item: SearchItem, filters: SearchFilters): boolean {
  if (filters.kind !== "all" && item.kind !== filters.kind) return false;
  if (filters.modality !== "all" && item.modality !== filters.modality) return false;
  if (filters.region !== "all" && item.region !== filters.region) return false;
  if (filters.view !== "all" && item.view !== filters.view) return false;
  if (filters.availability === "viewable" && item.availability !== "viewable" && item.availability !== "available") return false;
  if (filters.availability === "reference-only" && item.availability !== "reference-only") return false;
  return true;
}

/** Deterministic local search. Empty query returns all items that pass the filters. */
export function searchItems(items: SearchItem[], query: string, filters: SearchFilters = EMPTY_SEARCH_FILTERS): SearchItem[] {
  const queryTokens = tokens(query);
  if (queryTokens.length === 0) {
    return items
      .filter((item) => matchesFilters(item, filters))
      .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.title.localeCompare(b.title));
  }
  const scored: Array<{ item: SearchItem; score: number }> = [];
  for (const item of items) {
    if (!matchesFilters(item, filters)) continue;
    const title = normalizeSearchText(item.title);
    const subtitle = normalizeSearchText(item.subtitle);
    const body = `${normalizeSearchText(item.description)} ${item.keywords.join(" ")} ${normalizeSearchText(item.region ?? "")} ${normalizeSearchText(item.modality ?? "")}`;
    const haystack = `${title} ${subtitle} ${body}`;
    if (!queryTokens.every((t) => haystack.includes(t))) continue;
    let score = 0;
    for (const token of queryTokens) {
      if (title === token) score += 40;
      else if (title.startsWith(token)) score += 24;
      else if (new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(title)) score += 16;
      else if (subtitle.includes(token)) score += 8;
      else score += 3;
    }
    const phrase = normalizeSearchText(query);
    if (title === phrase) score += 80;
    else if (title.includes(phrase)) score += 30;
    scored.push({ item, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || KIND_ORDER[a.item.kind] - KIND_ORDER[b.item.kind] || a.item.title.localeCompare(b.item.title))
    .map((s) => s.item);
}

const KIND_ORDER: Record<SearchKind, number> = { anatomy: 0, imaging: 1, lesson: 2, research: 3 };

export interface SearchFacets {
  modalities: string[];
  regions: string[];
  views: string[];
}

/** Filter choices come from the current index so empty options are never shown. */
export function searchFacets(items: SearchItem[]): SearchFacets {
  const modalities = new Set<string>();
  const regions = new Set<string>();
  const views = new Set<string>();
  for (const item of items) {
    if (item.modality) modalities.add(item.modality);
    if (item.region) regions.add(item.region);
    if (item.view) views.add(item.view);
  }
  return {
    modalities: Array.from(modalities).sort(),
    regions: Array.from(regions).sort(),
    views: Array.from(views).sort(),
  };
}
