import { describe, expect, test } from "bun:test";
import {
  ATLAS_MANIFEST_URL,
  AtlasError,
  atlasErrorMessage,
  atlasKindText,
  atlasMainCaption,
  atlasPackUrl,
  atlasViewerKindLine,
  clampSliceIndex,
  filterPreviewEntries,
  MESH_COLORS,
  moveCursor,
  orientationLetters,
  planeAxes,
  planeLabelsFor,
  planePixelIndex,
  readableKneeCaseName,
  screenToVoxel,
  sliceHasSignal,
  voxelStep,
} from "./atlas";

describe("atlas geometry and labels", () => {
  test("plane axes and labels follow the viewer contract", () => {
    expect(planeAxes(0)).toEqual([1, 2]);
    expect(planeAxes(1)).toEqual([0, 2]);
    expect(planeAxes(2)).toEqual([0, 1]);
    expect(planeLabelsFor("ct")).toEqual(["Sagittal", "Coronal", "Axial"]);
    expect(planeLabelsFor("mesh")).toEqual(["End", "Side", "Top"]);
    expect(atlasKindText("ct")).toBe("CT slices");
    expect(atlasKindText("mesh")).toBe("Bone model");
    expect(atlasViewerKindLine("mesh")).toBe("Bone model · cross-sections");
    expect(atlasViewerKindLine("ct")).toBe("CT · 3D volume");
    expect(atlasMainCaption("ct", 2)).toBe("CT / Axial");
    expect(atlasMainCaption("mesh", 0)).toBe("Bone model / End");
  });

  test("voxel steps use C order (x*ny + y)*nz + z", () => {
    const shape: [number, number, number] = [4, 3, 2];
    expect(voxelStep(shape)).toEqual([6, 2, 1]);
    const x = 2;
    const y = 1;
    const z = 1;
    expect((x * shape[1] + y) * shape[2] + z).toBe(15);
    // Axial slice (axis 2): u=0 (x), v=1 (y) with the vertical display axis inverted.
    expect(planePixelIndex(shape, [x, y, z], 2, x, y)).toBe(15);
    // Coronal slice (axis 1): u=0 (x), v=2 (z).
    expect(planePixelIndex(shape, [x, y, z], 1, x, z)).toBe(x * 6 + y * 2 + z);
    // Sagittal slice (axis 0): u=1 (y), v=2 (z).
    expect(planePixelIndex(shape, [x, y, z], 0, y, z)).toBe(x * 6 + y * 2 + z);
  });

  test("shared cursor clamps only the changed axis", () => {
    const shape: [number, number, number] = [10, 20, 30];
    expect(moveCursor([5, 6, 7], shape, 0, -4)).toEqual([0, 6, 7]);
    expect(moveCursor([5, 6, 7], shape, 1, 999)).toEqual([5, 19, 7]);
    expect(moveCursor([5, 6, 7], shape, 2, 12.4)).toEqual([5, 6, 12]);
    expect(moveCursor([5, 6, 7], shape, 2, Number.NaN)).toEqual([5, 6, 0]);
    expect(clampSliceIndex(shape, 0, 3)).toBe(3);
    expect(clampSliceIndex(shape, 0, 100)).toBe(9);
  });

  test("orientation letters exist only for CT and match the RAS stored array", () => {
    expect(orientationLetters("mesh", 0)).toEqual([]);
    expect(orientationLetters("mesh", 2)).toEqual([]);
    expect(orientationLetters("ct", 0).map((l) => `${l.position}:${l.text}`)).toEqual(["left:P", "right:A", "top:S", "bottom:I"]);
    expect(orientationLetters("ct", 1).map((l) => `${l.position}:${l.text}`)).toEqual(["left:L", "right:R", "top:S", "bottom:I"]);
    expect(orientationLetters("ct", 2).map((l) => `${l.position}:${l.text}`)).toEqual(["left:L", "right:R", "top:A", "bottom:P"]);
  });

  test("screen to voxel maps clicks and rejects margins", () => {
    const layout = { u: 1, v: 2, W: 20, H: 10, x0: 10, y0: 20, scale: 5, dpr: 1 };
    expect(screenToVoxel(12, 22, layout)).toEqual({ u: 0, v: 9 });
    expect(screenToVoxel(10 + 19 * 5 + 4, 20 + 0, layout)).toEqual({ u: 19, v: 9 });
    expect(screenToVoxel(9, 22, layout)).toBeNull();
    expect(screenToVoxel(12, 20 + 10 * 5, layout)).toBeNull();
  });

  test("slice signal detects empty sections", () => {
    const shape: [number, number, number] = [3, 2, 2];
    const data = new Uint8Array(12);
    expect(sliceHasSignal(data, shape, [0, 0, 0], 2)).toBe(false);
    data[planePixelIndex(shape, [1, 1, 1], 2, 1, 1)] = 200;
    expect(sliceHasSignal(data, shape, [0, 0, 1], 2)).toBe(true);
    expect(sliceHasSignal(data, shape, [0, 0, 0], 2)).toBe(false);
    expect(sliceHasSignal(data, shape, [1, 1, 1], 0)).toBe(true);
  });

  test("mesh color palette and readable case names", () => {
    expect(MESH_COLORS.length).toBe(5);
    expect(MESH_COLORS[0]).toEqual([136, 204, 201]);
    expect(readableKneeCaseName("231", "test")).toBe("Case 231 · test split");
    expect(readableKneeCaseName(null, null)).toBe("Knee example");
  });
});

describe("atlas manifest guards", () => {
  const baseEntry = {
    id: "demo",
    title: "Demo",
    kind: "ct",
    shape: [2, 2, 2],
    cursor: [0, 0, 0],
    axis: 1,
    tip: "Try it",
    structures: ["foot"],
    source_url: "https://example.org/src",
    source_file: "src.nii.gz",
    source_sha256: "a".repeat(64),
    pack_file: "packs/demo.gz",
    pack_bytes: 10,
    pack_sha256: "b".repeat(64),
    attribution: "Test",
    attribution_url: "https://example.org",
    review: { state: "unreviewed", note: "Pending" },
    license: { status: "unresolved", summary: "Pending" },
    public_display: "private",
    preview_allowed: true,
  };

  test("only entries explicitly allowed for preview are shown; unknown is hidden", () => {
    const manifest = {
      schema: "orthoscope-atlas-manifest/1",
      version: 1,
      entries: [
        baseEntry,
        { ...baseEntry, id: "hidden", preview_allowed: "yes" },
        { ...baseEntry, id: "nope", preview_allowed: undefined },
        { ...baseEntry, id: "bad-shape", shape: [2, 0, 2] },
      ],
    } as never;
    const visible = filterPreviewEntries(manifest);
    expect(visible.map((e) => e.id)).toEqual(["demo"]);
  });

  test("urls and errors are explicit", () => {
    expect(ATLAS_MANIFEST_URL).toBe("/atlas-data/manifest.json");
    expect(atlasPackUrl({ pack_file: "packs/thorax.gz" })).toBe("/atlas-data/packs/thorax.gz");
    expect(atlasErrorMessage(new AtlasError("pack_corrupt", "File verification failed."))).toBe("File verification failed.");
    expect(atlasErrorMessage(new Error("boom"))).toBe("The example could not be opened. Try again.");
    const abort = new Error("aborted");
    abort.name = "AbortError";
    expect(atlasErrorMessage(abort)).toBe("");
  });
});
