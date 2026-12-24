import { describe, expect, test } from "bun:test";
import { buildSearchIndex, EMPTY_SEARCH_FILTERS, searchFacets, searchItems } from "./search";

const items = buildSearchIndex(null);

describe("local search index", () => {
  test("includes all public reference selections and lessons", () => {
    expect(items.filter((i) => i.kind === "imaging").length).toBe(19);
    expect(items.filter((i) => i.kind === "lesson").length).toBe(12);
    expect(items.filter((i) => i.kind === "research").length).toBeGreaterThanOrEqual(5);
  });

  test("finds scientific and common imaging terms", () => {
    expect(searchItems(items, "cervical spine").some((i) => i.id === "imaging:cervical-spine-ap")).toBe(true);
    expect(searchItems(items, "chest ct").some((i) => i.id === "imaging:chest-ct")).toBe(true);
    expect(searchItems(items, "knee mri").some((i) => i.id === "imaging:knee-mri-pd-fs")).toBe(true);
    expect(searchItems(items, "sagittal").some((i) => i.kind === "imaging")).toBe(true);
  });

  test("filters by kind, modality, region and view", () => {
    const xrays = searchItems(items, "", { ...EMPTY_SEARCH_FILTERS, kind: "imaging", modality: "X-ray" });
    expect(xrays.length).toBe(15);
    const knee = searchItems(items, "", { ...EMPTY_SEARCH_FILTERS, kind: "imaging", region: "Knee" });
    expect(knee.length).toBe(4);
    const axial = searchItems(items, "", { ...EMPTY_SEARCH_FILTERS, view: "Axial" });
    expect(axial.every((i) => i.kind === "imaging")).toBe(true);
    expect(axial.length).toBe(2);
  });

  test("facets only include values present in the data", () => {
    const facets = searchFacets(items);
    expect(facets.modalities).toContain("X-ray");
    expect(facets.modalities).toContain("CT");
    expect(facets.regions).toContain("Cervical spine");
    expect(facets.views).toContain("Lateral");
  });

  test("an empty or non-matching query returns no unrelated results", () => {
    expect(searchItems(items, "zzzzzznotfound")).toEqual([]);
  });

  test("anatomy search uses aliases and marks reference-only items", () => {
    const anatomy = {
      regions: [{ id: "axial_skeleton", name: "Axial skeleton", description: "" }],
      structures: [
        {
          id: "cervical_spine",
          name: "Cervical spine (C1–C7)",
          latin_name: "Columna cervicalis",
          kind: "group",
          region: "axial_skeleton",
          aliases: ["neck spine"],
          description: "Neck spine",
          coverage: { status: "anatomy_reference_only", label: "Reference only", summary: "" },
          datasets: [],
          models: [],
          example_cases: [],
          related: [],
          scientific_background: "",
          limitations: "",
        },
        {
          id: "skull",
          name: "Skull",
          latin_name: "Cranium",
          kind: "bone",
          region: "axial_skeleton",
          aliases: ["cranium"],
          description: "Skull",
          coverage: { status: "anatomy_reference_only", label: "Reference only", summary: "" },
          datasets: [],
          models: [],
          example_cases: [],
          related: [],
          scientific_background: "",
          limitations: "",
        },
      ],
    };
    const index = buildSearchIndex(anatomy as never);
    const neck = searchItems(index, "neck");
    expect(neck.some((i) => i.id === "anatomy:cervical_spine")).toBe(true);
    const cranium = searchItems(index, "cranium");
    expect(cranium.some((i) => i.id === "anatomy:skull")).toBe(true);
    expect(cranium.find((i) => i.id === "anatomy:skull")?.availability).toBe("reference-only");
    expect(searchItems(index, "skull", { ...EMPTY_SEARCH_FILTERS, availability: "reference-only" }).some((i) => i.id === "anatomy:skull")).toBe(true);
  });
});
