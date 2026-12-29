import { LESSON_CATALOG, LESSON_CONTENT, type CatalogLessonId } from "./lessons.data";
import referenceData from "./referenceImagesData.json";
import caseData from "./casesData.json";

export interface AssignmentSpec {
  title: string;
  lessonIds: CatalogLessonId[];
  imageIds: string[];
  caseIds: string[];
  answerKey: boolean;
}

export interface AssignmentImage {
  id: string;
  title: string;
  src: string;
  href: string;
  attribution: string;
  kind: "reference" | "case";
}

const VALID_LESSON_IDS = new Set<string>(LESSON_CATALOG.map((l) => l.id));
const REF_BY_ID = new Map(referenceData.images.map((img) => [img.id, img]));
const CASE_BY_ID = new Map(caseData.cases.map((c) => [c.id, c]));
const CASE_IMAGE_BY_ID = new Map(caseData.images.map((img) => [img.id, img]));

export const MAX_QR_BYTES = 230;
export const MAX_TITLE_LENGTH = 70;

export function defaultAssignmentTitle(): string {
  return "OrthoScope imaging activity";
}

export function makeAssignment(spec: Partial<AssignmentSpec> = {}): AssignmentSpec {
  return {
    title: (spec.title ?? defaultAssignmentTitle()).slice(0, MAX_TITLE_LENGTH),
    lessonIds: spec.lessonIds ?? [],
    imageIds: spec.imageIds ?? [],
    caseIds: spec.caseIds ?? [],
    answerKey: spec.answerKey ?? false,
  };
}

export function assignmentToQuery(spec: AssignmentSpec): string {
  const params = new URLSearchParams();
  const title = spec.title.trim();
  if (title && title !== defaultAssignmentTitle()) params.set("t", title.slice(0, MAX_TITLE_LENGTH));
  if (spec.lessonIds.length > 0) {
    const orders = spec.lessonIds
      .map((id) => LESSON_CONTENT[id]?.order)
      .filter((n): n is number => typeof n === "number")
      .sort((a, b) => a - b);
    params.set("l", orders.join(","));
  }
  if (spec.imageIds.length > 0) params.set("i", spec.imageIds.join(","));
  if (spec.caseIds.length > 0) params.set("c", spec.caseIds.join(","));
  if (spec.answerKey) params.set("k", "1");
  params.set("v", "1");
  return params.toString();
}

export function assignmentPath(spec: AssignmentSpec): string {
  const q = assignmentToQuery(spec);
  return q ? `/educators/assignment?${q}` : "/educators/assignment";
}

export function assignmentUrl(origin: string, spec: AssignmentSpec): string {
  return `${origin.replace(/\/$/, "")}${assignmentPath(spec)}`;
}

export function parseAssignmentQuery(params: URLSearchParams | { get(name: string): string | null }): AssignmentSpec {
  const rawTitle = params.get("t") ?? "";
  const title = rawTitle.trim().slice(0, MAX_TITLE_LENGTH) || defaultAssignmentTitle();
  const rawLessons = (params.get("l") ?? "").split(",").filter(Boolean);
  const byOrder = new Map(LESSON_CATALOG.map((l) => [l.order, l.id]));
  const lessonIds: CatalogLessonId[] = [];
  for (const token of rawLessons) {
    const order = Number(token);
    const id = byOrder.get(order);
    if (id && VALID_LESSON_IDS.has(id) && !lessonIds.includes(id)) lessonIds.push(id);
  }
  const rawImages = (params.get("i") ?? "").split(",").filter(Boolean);
  const imageIds = rawImages.filter((id, index) => REF_BY_ID.has(id) && rawImages.indexOf(id) === index);
  const rawCases = (params.get("c") ?? "").split(",").filter(Boolean);
  const caseIds = rawCases.filter((id, index) => CASE_BY_ID.has(id) && rawCases.indexOf(id) === index);
  return {
    title,
    lessonIds,
    imageIds,
    caseIds,
    answerKey: params.get("k") === "1",
  };
}

export function assignmentMinutes(spec: AssignmentSpec): number {
  return spec.lessonIds.reduce((sum, id) => sum + (LESSON_CONTENT[id]?.minutes ?? 0), 0);
}

export function assignmentImages(spec: AssignmentSpec): AssignmentImage[] {
  const refs: AssignmentImage[] = spec.imageIds.flatMap((id) => {
    const img = REF_BY_ID.get(id);
    if (!img) return [];
    return [
      {
        id: img.id,
        title: `${img.title}: ${img.subtitle}`,
        src: img.file,
        href: `/explore?region=${encodeURIComponent(img.region.toLowerCase().replace(/\s+/g, "-"))}&image=${encodeURIComponent(img.id)}`,
        attribution: `${img.attribution}. ${img.license}.`,
        kind: "reference" as const,
      },
    ];
  });
  const cases: AssignmentImage[] = spec.caseIds.flatMap((id) => {
    const c = CASE_BY_ID.get(id);
    const img = CASE_IMAGE_BY_ID.get(c?.imageIds?.[0] ?? "");
    if (!c || !img) return [];
    return [
      {
        id: c.id,
        title: c.title,
        src: img.file,
        href: `/cases#${c.id}`,
        attribution: `${img.attribution}. ${img.license}.`,
        kind: "case" as const,
      },
    ];
  });
  return [...refs, ...cases];
}

export interface ReferenceImageOption {
  id: string;
  label: string;
  region: string;
  modality: string;
}

export const REFERENCE_IMAGE_OPTIONS: ReferenceImageOption[] = referenceData.images.map((img) => ({
  id: img.id,
  label: `${img.title}: ${img.subtitle}`,
  region: img.region,
  modality: img.modality,
}));

export interface CaseOption {
  id: string;
  label: string;
  region: string;
}

export const CASE_OPTIONS: CaseOption[] = caseData.cases.map((c) => ({
  id: c.id,
  label: c.title,
  region: c.region,
}));
