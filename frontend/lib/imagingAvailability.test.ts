import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { IMAGING_CATEGORIES, IMAGING_REGIONS } from "./imagingAvailability";
import { COUNTS } from "./contentCounts";
import { COMPARE_PRESETS, EXPLORE_REGIONS } from "./explore";
import { CASES } from "./cases";
import { VOLUMES } from "./volumes";
import { LESSON_CATALOG } from "./lessons.data";
import { REFERENCE_IMAGES, REFERENCE_STACKS } from "./referenceImages";

describe("content counts and availability mirror", () => {
  test("configs/imaging_availability.json matches the TypeScript module", () => {
    const path = join(import.meta.dir, "..", "..", "configs", "imaging_availability.json");
    const json = JSON.parse(readFileSync(path, "utf8")) as { categories: unknown; regions: unknown };
    expect(json.categories).toEqual(IMAGING_CATEGORIES);
    expect(json.regions).toEqual(IMAGING_REGIONS);
  });

  test("counts are derived from the shipped data and stay in range", () => {
    expect(COUNTS.referenceImages).toBe(REFERENCE_IMAGES.length);
    expect(COUNTS.ctStacks).toBe(REFERENCE_STACKS.length);
    expect(COUNTS.regions).toBe(EXPLORE_REGIONS.length);
    expect(COUNTS.volumes).toBe(VOLUMES.length);
    expect(COUNTS.lessons).toBe(LESSON_CATALOG.length);
    expect(COUNTS.comparisons).toBe(COMPARE_PRESETS.length);
    expect(COUNTS.cases).toBe(CASES.length);
    expect(COUNTS.volumeLabels).toBe(VOLUMES.reduce((total, volume) => total + volume.structures.length, 0));
    expect(COUNTS.threeDModels).toBe(VOLUMES.reduce((total, volume) => total + (volume.meshLabels?.length ?? 0), 0));
    expect(COUNTS.labelInstances).toBe(COUNTS.draftOutlines + COUNTS.landmarkPoints + COUNTS.volumeLabels);
    expect(COUNTS.externallyReviewedAnnotations).toBe(0);
    // Pinned totals for the release-candidate content set (update with the data, never by hand alone).
    expect(COUNTS.referenceImages).toBe(42);
    expect(COUNTS.xrayImages).toBe(33);
    expect(COUNTS.mriImages).toBe(6);
    expect(COUNTS.ctSliceImages).toBe(3);
    expect(COUNTS.regions).toBe(25);
    expect(COUNTS.comparisons).toBe(22);
    expect(COUNTS.lessons).toBe(24);
    expect(COUNTS.cases).toBe(19);
    expect(COUNTS.caseImages).toBe(27);
    expect(COUNTS.outlineImages).toBe(3);
    expect(COUNTS.landmarkImages).toBe(10);
    expect(COUNTS.draftOutlines).toBe(22);
    expect(COUNTS.landmarkPoints).toBe(92);
    expect(COUNTS.annotationInstances).toBe(114);
    expect(COUNTS.volumeLabels).toBe(80);
    expect(COUNTS.threeDModels).toBe(12);
    expect(COUNTS.labelInstances).toBe(194);
    expect(COUNTS.uniqueLabelledStructures).toBe(80);
    expect(COUNTS.externallyReviewedAnnotations).toBe(0);
  });

  test("every volume mesh key resolves to a labeled structure", () => {
    for (const volume of VOLUMES) {
      const keys = new Set(volume.structures.map((s) => s.key));
      for (const key of volume.meshKeys ?? []) expect(keys.has(key)).toBe(true);
    }
  });
});
