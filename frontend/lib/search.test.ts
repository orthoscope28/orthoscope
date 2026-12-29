import { describe, expect, test } from "bun:test";
import { buildSearchIndex, EMPTY_SEARCH_FILTERS, searchFacets, searchItems } from "./search";
import { COUNTS } from "./contentCounts";

const items = buildSearchIndex(null);

describe("local search index", () => {
  test("includes all public reference selections, volumes, cases and lessons", () => {
    expect(items.filter((i) => i.kind === "imaging").length).toBe(
      COUNTS.referenceImages + COUNTS.ctStacks + COUNTS.volumes + COUNTS.cases,
    );
    expect(items.some((i) => i.id === "imaging:ct-torso")).toBe(true);
    expect(items.some((i) => i.id === "case:acl-tear")).toBe(true);
    expect(items.filter((i) => i.kind === "lesson").length).toBe(COUNTS.lessons);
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
    expect(xrays.length).toBe(COUNTS.xrayImages);
    const knee = searchItems(items, "", { ...EMPTY_SEARCH_FILTERS, kind: "imaging", region: "Knee" });
    expect(knee.length).toBe(12); // 4 reference slices + 8 knee cases
    expect(knee.some((i) => i.id === "case:acl-tear")).toBe(true);
    const axial = searchItems(items, "", { ...EMPTY_SEARCH_FILTERS, view: "Axial" });
    expect(axial.every((i) => i.kind === "imaging")).toBe(true);
    expect(axial.length).toBeGreaterThanOrEqual(3);
    const mpr = searchItems(items, "", { ...EMPTY_SEARCH_FILTERS, view: "MPR" });
    expect(mpr.map((i) => i.id).sort()).toEqual(["imaging:ct-torso", "imaging:mri-spine"]);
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
          id: "scaphoid",
          name: "Scaphoid",
          latin_name: "Os scaphoideum",
          kind: "bone",
          region: "axial_skeleton",
          aliases: ["carpal navicular"],
          description: "Scaphoid",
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
    const navicular = searchItems(index, "carpal navicular");
    expect(navicular.some((i) => i.id === "anatomy:scaphoid")).toBe(true);
    // Scaphoid now has draft landmark points on the wrist reference image, so it is viewable.
    expect(navicular.find((i) => i.id === "anatomy:scaphoid")?.availability).toBe("viewable");
    const coccyx = {
      ...anatomy.structures[0],
      id: "coccyx",
      name: "Coccyx",
      latin_name: "Os coccygis",
      aliases: ["tailbone"],
      description: "Tailbone",
    };
    const withCoccyx = buildSearchIndex({ ...anatomy, structures: [...anatomy.structures, coccyx] } as never);
    expect(searchItems(withCoccyx, "tailbone").find((i) => i.id === "anatomy:coccyx")?.availability).toBe("reference-only");
    expect(searchItems(withCoccyx, "coccyx", { ...EMPTY_SEARCH_FILTERS, availability: "reference-only" }).some((i) => i.id === "anatomy:coccyx")).toBe(true);
  });
});
