import { describe, expect, test } from "bun:test";
import { atlasEntriesForStructure, chooseStructure, digit, linksFor, regionFiltered, scoreStructure } from "./atlasLinks";
import { countStructuresWithView, viewsForStructure } from "./anatomyViews";

const ENTRIES = [
  { id: "thorax", title: "Chest & shoulders", kind: "ct" as const, structures: ["scapula", "shoulder_joint", "humerus", "clavicle", "ribs", "thoracic_spine"] },
  { id: "lumbar", title: "Lower spine & pelvis", kind: "ct" as const, structures: ["lumbar_spine", "pelvis", "ilium", "sacrum"] },
  { id: "index", title: "Index finger", kind: "mesh" as const, structures: ["hand_phalanges"] },
  { id: "middle", title: "Middle finger", kind: "mesh" as const, structures: ["hand_phalanges"] },
  { id: "ring", title: "Ring finger", kind: "mesh" as const, structures: ["hand_phalanges"] },
  { id: "little", title: "Little finger", kind: "mesh" as const, structures: ["hand_phalanges"] },
  { id: "foot", title: "Foot bones", kind: "mesh" as const, structures: ["foot", "metatarsals", "toe_phalanges"] },
];

const ROWS = [
  { id: "knee_joint", name: "Knee joint", aliases: ["knee"], region: "lower_extremity", latin_name: null },
  { id: "hand_phalanges", name: "Finger phalanges", aliases: ["finger", "fingers", "finger bones"], region: "upper_extremity", latin_name: null },
  { id: "thumb", name: "Thumb (first digit)", aliases: ["finger", "pollex", "thumb finger"], region: "upper_extremity", latin_name: null },
  { id: "ulna", name: "Ulna", aliases: ["little-finger side"], region: "upper_extremity", latin_name: null },
  { id: "foot", name: "Foot", aliases: ["foot bones"], region: "lower_extremity", latin_name: null },
  { id: "ankle_joint", name: "Ankle joint", aliases: ["ankle"], region: "lower_extremity", latin_name: null },
  { id: "lumbar_spine", name: "Lumbar spine", aliases: ["lower back"], region: "axial_skeleton", latin_name: null },
];

describe("digit and structure scoring", () => {
  test("digit maps finger words only", () => {
    expect(digit("index finger")).toBe("index");
    expect(digit("Index")).toBe("index");
    expect(digit("pinky")).toBe("little");
    expect(digit("ring")).toBe("ring");
    expect(digit("thumb")).toBeNull();
    expect(digit("foot")).toBeNull();
  });

  test("finger query prefers hand_phalanges over knee and ulna", () => {
    const q = "finger";
    expect(scoreStructure(ROWS[1], q)).toBeGreaterThan(scoreStructure(ROWS[0], q));
    expect(scoreStructure(ROWS[1], q)).toBeGreaterThan(scoreStructure(ROWS[3], q));
    const { matches, selected } = chooseStructure(ROWS, q, "knee_joint");
    expect(selected?.id).toBe("hand_phalanges");
    expect(matches[0].id).toBe("hand_phalanges");
  });

  test("thumb query never returns the finger phalanges or an index model link", () => {
    const { selected, matches } = chooseStructure(ROWS, "thumb", null);
    expect(selected?.id).toBe("thumb");
    expect(matches.some((r) => r.id === "hand_phalanges")).toBe(false);
    expect(linksFor("thumb", "thumb", ENTRIES)).toEqual([]);
    expect(linksFor("hand_phalanges", "thumb", ENTRIES)).toEqual([]);
  });
});

describe("selection order and search", () => {
  test("region filter is applied before ranking", () => {
    const inLower = chooseStructure(ROWS, "finger", "knee_joint", "lower_extremity");
    expect(inLower.matches).toEqual([]);
    expect(inLower.selected).toBeNull();
    const inUpper = chooseStructure(ROWS, "finger", null, "upper_extremity");
    expect(inUpper.selected?.id).toBe("hand_phalanges");
    expect(regionFiltered(ROWS, "upper_extremity").every((r) => r.region === "upper_extremity")).toBe(true);
  });

  test("best match wins unless the explicit selection is still a match", () => {
    const best = chooseStructure(ROWS, "knee", "foot");
    expect(best.selected?.id).toBe("knee_joint");
    const kept = chooseStructure(ROWS, "finger", "thumb");
    expect(kept.selected?.id).toBe("thumb");
    expect(kept.matches.map((m) => m.id)).toEqual(["hand_phalanges", "thumb"]);
  });

  test("no matches clears selection", () => {
    const none = chooseStructure(ROWS, "zzzz", "hand_phalanges");
    expect(none.matches).toEqual([]);
    expect(none.selected).toBeNull();
  });

  test("default knee is honored only when it is in the pool", () => {
    const all = chooseStructure(ROWS, "", "knee_joint");
    expect(all.selected?.id).toBe("knee_joint");
    const lower = chooseStructure(ROWS, "", "knee_joint", "lower_extremity");
    expect(lower.selected?.id).toBe("knee_joint");
    const axial = chooseStructure(ROWS, "", null, "axial_skeleton");
    expect(axial.selected?.id).toBe("lumbar_spine");
  });
});

describe("atlas links for anatomy structures", () => {
  test("direct links exist for mapped structures only", () => {
    expect(atlasEntriesForStructure("hand_phalanges", ENTRIES).map((e) => e.id)).toEqual(["index", "middle", "ring", "little"]);
    expect(linksFor("hand_phalanges", "finger", ENTRIES).map((l) => l.href)).toEqual([
      "/atlas/?study=index",
      "/atlas/?study=middle",
      "/atlas/?study=ring",
      "/atlas/?study=little",
    ]);
    const fingerLink = linksFor("hand_phalanges", "index finger", ENTRIES);
    expect(fingerLink.length).toBe(1);
    expect(fingerLink[0].studyId).toBe("index");
    expect(fingerLink[0].kindText).toBe("Bone model");
    const ct = linksFor("scapula", "", ENTRIES);
    expect(ct.length).toBe(1);
    expect(ct[0].href).toBe("/atlas/?study=thorax");
    expect(ct[0].kindText).toBe("CT slices");
  });

  test("foot is not linked to ankle and thumb has no model", () => {
    expect(linksFor("ankle_joint", "", ENTRIES)).toEqual([]);
    expect(linksFor("foot", "", ENTRIES).map((l) => l.studyId)).toEqual(["foot"]);
    expect(linksFor("thumb", "", ENTRIES)).toEqual([]);
    expect(linksFor("knee_joint", "", ENTRIES)).toEqual([]);
  });
});

describe("view labels per structure", () => {
  test("distinguishes CT slices, bone model, simulated MRI and reference only", () => {
    expect(viewsForStructure({ id: "thorax" }, ENTRIES).labels).toEqual(["Reference only"]);
    const scapula = viewsForStructure({ id: "scapula" }, ENTRIES);
    expect(scapula.labels).toEqual(["CT slices"]);
    expect(scapula.hasView).toBe(true);
    const finger = viewsForStructure({ id: "hand_phalanges" }, ENTRIES);
    expect(finger.labels).toEqual(["Bone model"]);
    const knee = viewsForStructure(
      { id: "knee_joint", example_cases: [{ case_id: "synthetic-mrnet-quick:test:231", exam_id: "231", split: "test", synthetic: true }] },
      ENTRIES,
    );
    expect(knee.labels).toEqual(["Simulated MRI"]);
    expect(knee.summary).toBe("Simulated MRI");
    const ankle = viewsForStructure(
      { id: "ankle_joint", example_cases: [{ case_id: "c", synthetic: true }] },
      ENTRIES,
    );
    expect(ankle.labels).toEqual(["Simulated MRI"]);
    expect(ankle.atlas).toEqual([]);
    const none = viewsForStructure({ id: "ankle_joint", example_cases: [] }, ENTRIES);
    expect(none.labels).toEqual(["Reference only"]);
    expect(none.hasView).toBe(false);
  });

  test("combined labels are listed separately", () => {
    const both = viewsForStructure({ id: "hand_phalanges", example_cases: [{ case_id: "c" }] }, ENTRIES);
    expect(both.summary).toBe("Bone model · Simulated MRI");
  });

  test("counts structures with any view", () => {
    const structures = [
      { id: "hand_phalanges" },
      { id: "scapula" },
      { id: "ankle_joint" },
      { id: "knee_joint", example_cases: [{ case_id: "c", synthetic: true }] },
    ];
    expect(countStructuresWithView(structures, ENTRIES)).toBe(3);
  });
});
