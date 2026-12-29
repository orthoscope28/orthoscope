import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { COUNTS } from "./contentCounts";
import { ANNOTATED_IMAGES, LANDMARK_IMAGES, OUTLINE_IMAGES, LANDMARK_STRUCTURE_COUNT, OUTLINE_STRUCTURE_COUNT } from "./annotations";
import { LESSON_CATALOG, LESSON_CONTENT } from "./lessons.data";
import { PATHWAYS, pathwayForLesson, pathwayMinutes } from "./pathways";
import {
  CASE_OPTIONS,
  MAX_QR_BYTES,
  REFERENCE_IMAGE_OPTIONS,
  assignmentImages,
  assignmentPath,
  assignmentToQuery,
  assignmentUrl,
  makeAssignment,
  parseAssignmentQuery,
} from "./assignments";
import { encodeQr, qrSvgPath } from "./qr";
import referenceData from "./referenceImagesData.json";
import reviewSummary from "./reviewRegisterSummary.json";

const ROOT = join(import.meta.dir, "..", "..");
const FRONTEND = join(ROOT, "frontend");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

describe("content counts and cross-file consistency", () => {
  test("public counts match the shipped data", () => {
    expect(COUNTS).toEqual({
      referenceImages: 42,
      xrayImages: 33,
      mriImages: 6,
      ctSliceImages: 3,
      ctStacks: 2,
      stackSlices: 80,
      regions: 25,
      labelledImages: 13,
      outlineImages: 3,
      landmarkImages: 10,
      draftOutlines: 22,
      landmarkPoints: 92,
      annotationInstances: 114,
      volumes: 2,
      ctVolumes: 1,
      mriVolumes: 1,
      volumeLabels: 80,
      labelledVolumes: 2,
      labelInstances: 194,
      uniqueLabelledStructures: 80,
      threeDModels: 12,
      lessons: 24,
      comparisons: 22,
      cases: 19,
      caseImages: 27,
      externallyReviewedAnnotations: 0,
    });
  });

  test("annotation images resolve to reference images and keep outlines and landmarks separate", () => {
    const refIds = new Set(referenceData.images.map((image) => image.id));
    expect(OUTLINE_IMAGES.length).toBe(3);
    expect(LANDMARK_IMAGES.length).toBe(10);
    expect(OUTLINE_STRUCTURE_COUNT + LANDMARK_STRUCTURE_COUNT).toBe(114);
    for (const image of ANNOTATED_IMAGES) {
      expect(refIds.has(image.imageId)).toBe(true);
      expect(image.structures.length).toBeGreaterThan(0);
      const kinds = new Set(image.structures.map((structure) => structure.kind ?? "outline"));
      expect(kinds.size).toBe(1);
      if (image.structures[0].kind === "landmark") {
        // Landmark points store one coordinate in `point`; the outline array stays empty.
        expect(image.structures.every((s) => Array.isArray(s.point) && s.point.length === 2 && s.points.length === 0)).toBe(true);
      } else {
        expect(image.structures.every((s) => s.points.length >= 3)).toBe(true);
      }
      for (const structure of image.structures) {
        expect(structure.registryId.length).toBeGreaterThan(0);
      }
    }
  });

  test("every lesson is in a pathway and every pathway uses real lessons", () => {
    expect(LESSON_CATALOG.length).toBe(24);
    const lessonIds = new Set(LESSON_CATALOG.map((lesson) => lesson.id));
    expect(new Set(PATHWAYS.map((pathway) => pathway.id)).size).toBe(PATHWAYS.length);
    const covered = new Set<string>();
    for (const pathway of PATHWAYS) {
      expect(pathway.lessonIds.length).toBeGreaterThan(0);
      expect(pathwayMinutes(pathway)).toBeGreaterThan(0);
      for (const id of pathway.lessonIds) {
        expect(lessonIds.has(id)).toBe(true);
        expect(LESSON_CONTENT[id].minutes).toBeGreaterThan(0);
        covered.add(id);
      }
    }
    for (const lesson of LESSON_CATALOG) {
      expect(covered.has(lesson.id)).toBe(true);
      expect(pathwayForLesson(lesson.id).length).toBeGreaterThan(0);
    }
  });

  test("assignment links round-trip and reject unknown ids", () => {
    const spec = makeAssignment({
      title: "Hand and knee review",
      lessonIds: ["hand_basics" as never, "knee_ligaments"].filter((id) => id in LESSON_CONTENT),
      imageIds: [REFERENCE_IMAGE_OPTIONS[0].id, REFERENCE_IMAGE_OPTIONS[1].id],
      caseIds: [CASE_OPTIONS[0].id],
      answerKey: true,
    });
    const query = assignmentToQuery(spec);
    const parsed = parseAssignmentQuery(new URLSearchParams(query));
    expect(parsed.title).toBe(spec.title);
    expect(parsed.lessonIds).toEqual(spec.lessonIds);
    expect(parsed.imageIds).toEqual(spec.imageIds);
    expect(parsed.caseIds).toEqual(spec.caseIds);
    expect(parsed.answerKey).toBe(true);
    expect(assignmentImages(parsed).length).toBe(spec.imageIds.length + spec.caseIds.length);
    expect(assignmentPath(parsed).startsWith("/educators/assignment?")).toBe(true);
    expect(assignmentUrl("https://example.org/", spec)).toBe(`https://example.org${assignmentPath(spec)}`);

    const dirty = parseAssignmentQuery(
      new URLSearchParams("t=../bad&l=99999,abc&i=missing,hand-dorsoplantar,missing&c=nope&k=1&v=1"),
    );
    expect(dirty.lessonIds).toEqual([]);
    expect(dirty.imageIds).toEqual(["hand-dorsoplantar"]);
    expect(dirty.caseIds).toEqual([]);
  });

  test("QR encoder stays inside the assignment byte budget", () => {
    const spec = makeAssignment({
      title: "Short activity",
      imageIds: [REFERENCE_IMAGE_OPTIONS[0].id],
      lessonIds: [LESSON_CATALOG[0].id],
    });
    const url = assignmentUrl("https://orthoscope-2-web-preview.onrender.com", spec);
    expect(new TextEncoder().encode(url).length).toBeLessThanOrEqual(MAX_QR_BYTES);
    const matrix = encodeQr(url);
    expect(matrix.length).toBeGreaterThanOrEqual(21);
    expect(matrix.length % 4).toBe(1);
    expect(matrix.every((row) => row.length === matrix.length)).toBe(true);
    expect(matrix[0][0]).toBe(true);
    expect(matrix[6][6]).toBe(true);
    expect(qrSvgPath(matrix).startsWith("M")).toBe(true);
    expect(() => encodeQr("x".repeat(MAX_QR_BYTES + 1))).toThrow();
  });

  test("public source does not reintroduce stale counts or false claims", () => {
    const stale: Array<[RegExp, string]> = [
      [/all public scans are computer-generated/i, "says all scans are synthetic"],
      [/\b18 lessons\b/i, "old lesson count"],
      [/\b41 (reference images|individual reference images)\b/i, "old reference-image count"],
      [/\b32 X-rays\b/i, "old X-ray count"],
      [/draft outlines cover \d+ X-rays/i, "outlines mislabeled as covering all annotated images"],
      [/\b13 (documented )?cases\b/i, "old case count"],
      [/\b133[- ]row\b/i, "old review register count"],
      [/\b240 (content items|items|rows)\b/i, "unreconciled review count"],
      [/\b(region|name):\s*["'][^"']*MRI volume/i, "MRI volume listed as a body region"],
      [/\b(homepage visit|first imaging interaction|first intentional imaging interaction)\b/i, "old funnel labels"],
    ];
    const hits: string[] = [];
    for (const file of sourceFiles(FRONTEND)) {
      if (file.includes("/app/api/") || file.endsWith("contentConsistency.test.ts")) continue;
      const text = readFileSync(file, "utf8");
      for (const [pattern, label] of stale) {
        if (pattern.test(text)) hits.push(`${file.slice(FRONTEND.length + 1)}: ${label}`);
      }
    }
    expect(hits).toEqual([]);
  });

  test("homepage demo selector only offers functional draft annotations", () => {
    const page = readFileSync(join(FRONTEND, "app", "page.tsx"), "utf8");
    const demos = ["knee", "hand", "chest", "spine", "brain", "foot", "shoulder"];
    for (const demo of demos) {
      expect(page).toContain(`id: "${demo}"`);
    }
    const annotated = new Map(ANNOTATED_IMAGES.map((image) => [image.imageId, image]));
    for (const match of page.matchAll(/imageId: "([^"]+)",\s*\n\s*kind: "(outline|landmark)"/g)) {
      const [, imageId, kind] = match;
      const image = annotated.get(imageId);
      expect(image).toBeDefined();
      expect(image?.structures[0].kind ?? "outline").toBe(kind);
    }
    // No automatic rotating carousel in the homepage demo.
    expect(/setInterval\([^)]*setDemoId/.test(page)).toBe(false);
  });

  test("review register summary, CSV and packet agree", () => {
    const csv = readFileSync(join(FRONTEND, "public", "review", "orthoscope-review-register.csv"), "utf8").trim().split("\n");
    const header = csv[0].split(",");
    expect(csv.length - 1).toBe(reviewSummary.total);
    expect(reviewSummary.total).toBe(156);
    expect(header).toContain("license_or_status");
    expect(header).toContain("review_history");
    expect(Object.values(reviewSummary.groups).reduce((sum, n) => sum + n, 0)).toBe(reviewSummary.total);
    expect(reviewSummary.workflowStates).toEqual([
      "unreviewed",
      "awaiting_review",
      "changes_requested",
      "revised",
      "reviewed",
      "superseded",
    ]);
    expect(csv.slice(1).every((line) => line.includes("unreviewed"))).toBe(true);
  });

  test("release documentation matches the shipped counts and required report shape", () => {
    const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
    const readme = read("README.md");
    const refsDoc = read("docs/reference-images.md");
    const releaseDoc = read("docs/release-2.0.md");
    const limitations = read("LIMITATION_RESOLUTION.md");

    // README no longer describes the first 2.0 preview draft.
    expect(readme).toContain("13 annotated images");
    expect(readme).toContain("22 draft outlines on 3 X-rays");
    expect(readme).toContain("92 draft landmark points on 10 images");
    expect(readme).toContain("42 public reference images");
    expect(readme).toContain("19 documented pathology cases (27 images)");
    expect(readme).toContain("24 lessons in 4 learning pathways");
    expect(readme).toContain("156-row review workflow");
    expect(readme).toContain("six destinations");
    expect(readme).not.toMatch(/3 real X-rays \(22 draft/);
    expect(readme).not.toMatch(/five destinations/);

    // The current docs must carry the pinned counts.
    for (const needle of [
      "**42**",
      "**19 cases / 27 images**",
      "**114 on 13 images**",
      "**156**",
      "**80 labels**",
      "acquire_commons_pass3.py",
      "build_landmarks.py",
      "156 rows",
    ]) {
      expect(refsDoc).toContain(needle);
    }
    for (const stale of [
      /\b41 (reference images|public reference images|of 54)/,
      /13 cases \/ 21 images/,
      /133 rows/,
      /no modern skull radiograph/,
      /13 documented pathology cases/,
    ]) {
      expect(refsDoc).not.toMatch(stale);
    }
    for (const needle of ["16 limitation rows", "**57**", "194", "80", "156", "13 annotated images", "dep-dcpofnqvcj2c73c9u9e0"]) {
      expect(releaseDoc).toContain(needle);
    }
    expect(releaseDoc).not.toContain("14 limitation rows");

    // LIMITATION_RESOLUTION.md must keep the seven required columns for every row.
    const expectedHeader = "| Original limitation | Root cause | Alternative approaches investigated | Solution implemented | Verification performed | Remaining limitations | External action required |";
    const tableLines = limitations.split("\n").filter((line) => line.startsWith("|"));
    expect(tableLines[0]).toBe(expectedHeader);
    expect(tableLines[1]).toMatch(/^\|( --- \|){7}$/);
    const dataRows = tableLines.slice(2);
    expect(dataRows.length).toBe(16);
    for (const row of dataRows) {
      expect(row.split("|").length).toBe(9);
    }
  });
});
