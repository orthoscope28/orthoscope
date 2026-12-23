import { describe, expect, test } from "bun:test";
import { modelSliceLabel, verifyPair } from "./alignment";
import { fitRect, imagePixelToCanvas, overlayMatchesVolume, normalizedToCanvas } from "./viewerGeometry";

const manifest = {
  schema: "orthoscope-explanation-alignment/1",
  manifest_version: 1,
  dataset_id: "synthetic-mrnet-quick",
  dataset_version: "v1",
  source_digest: "source-digest",
  case_key: "synthetic-mrnet-quick:test:150",
  exam_id: "150",
  split: "test",
  plane: "coronal",
  original_retained_indices: [0, 1, 2, 3, 4, 6, 7, 8, 9],
  transform: { intensity: "percentile", percentile: [1, 99], max_slices: 9, input_size: 80, training_augmentation: false },
  transform_digest: "transform-digest",
  raw_shape: [10, 64, 64] as [number, number, number],
  input_shape: [9, 80, 80] as [number, number, number],
  model_input_shape: [80, 80] as [number, number],
  run_id: "exp-0018",
  model_id: "attn-resnet-mean",
  model_version: "v1",
  label: "abnormal",
  map_id: "exp-0018-case150-coronal-abnormal",
  map_shape: [9, 80, 80] as [number, number, number],
  map_sha256: "abc123",
  coordinate_mapping: {},
  verification: { verified: true, reason: "ok" },
};

const stack = {
  case_id: "synthetic-mrnet-quick:test:150",
  plane: "coronal",
  view: "model",
  shape: [9, 80, 80] as [number, number, number],
  model_id: "attn-resnet-mean",
  version: "v1",
  explain_id: "exp-0018-case150-coronal-abnormal",
  retained_indices: [0, 1, 2, 3, 4, 6, 7, 8, 9],
  model_input: {
    verified: true,
    manifest,
    retained_indices: [0, 1, 2, 3, 4, 6, 7, 8, 9],
    source_slices: 10,
    input_shape: [9, 80, 80] as [number, number, number],
    map_shape: [9, 80, 80] as [number, number, number],
  },
} as never;

const overlay = {
  explain_id: "exp-0018-case150-coronal-abnormal",
  model_id: "attn-resnet-mean",
  version: "v1",
  run_id: "exp-0018",
  case_id: "synthetic-mrnet-quick:test:150",
  plane: "coronal",
  shape: [9, 80, 80] as [number, number, number],
  verified: true,
  alignment: manifest,
  input_url: "/api/models/attn-resnet-mean/explanations/exp-0018-case150-coronal-abnormal/input?version=v1",
} as never;

const expected = {
  caseId: "synthetic-mrnet-quick:test:150",
  plane: "coronal",
  explainId: "exp-0018-case150-coronal-abnormal",
  modelId: "attn-resnet-mean",
  version: "v1",
};

describe("verifyPair", () => {
  test("accepts a verified model input and overlay with matching manifest", () => {
    const res = verifyPair(stack, overlay, expected);
    expect(res.ok).toBe(true);
  });

  test("rejects an unverified map", () => {
    const res = verifyPair(stack, { ...(overlay as object), verified: false } as never, expected);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain("not verified");
  });

  test("rejects a different examination, plane or model version", () => {
    expect(verifyPair(stack, overlay, { ...expected, caseId: "other:test:1" }).ok).toBe(false);
    expect(verifyPair(stack, overlay, { ...expected, plane: "axial" }).ok).toBe(false);
    expect(verifyPair(stack, overlay, { ...expected, version: "v2" }).ok).toBe(false);
    expect(verifyPair(stack, overlay, { ...expected, explainId: "other-map" }).ok).toBe(false);
  });

  test("same-sized stacks with different retained source indices fail closed", () => {
    const changed = {
      ...(stack as Record<string, unknown>),
      retained_indices: [0, 1, 2, 3, 4, 5, 7, 8, 9],
    } as never;
    const res = verifyPair(changed, overlay, expected);
    expect(res.ok).toBe(false);
    expect(res.reason).toContain("retained different source slices");
  });

  test("a stack that is not the exact model input is rejected", () => {
    const raw = { ...(stack as Record<string, unknown>), view: "preprocessed" } as never;
    expect(verifyPair(raw, overlay, expected).ok).toBe(false);
  });

  test("shape mismatch between map and model input fails", () => {
    const badOverlay = { ...(overlay as Record<string, unknown>), shape: [9, 64, 64] } as never;
    const res = verifyPair(stack, badOverlay, expected);
    expect(res.ok).toBe(false);
  });

  test("missing manifest or wrong manifest schema fails", () => {
    const noManifest = { ...(overlay as Record<string, unknown>), alignment: null } as never;
    expect(verifyPair(stack, noManifest, expected).ok).toBe(false);
    const badSchema = { ...(overlay as Record<string, unknown>), alignment: { ...manifest, schema: "other/1" } } as never;
    expect(verifyPair(stack, badSchema, expected).ok).toBe(false);
  });
});

describe("model slice labels", () => {
  test("shows both stack positions for the 10 -> 6 slice example", () => {
    expect(modelSliceLabel([0, 2, 4, 5, 7, 9], 10, 1)).toBe("Model slice 2 of 6 · original slice 3 of 10");
    expect(modelSliceLabel([0, 2, 4, 5, 7, 9], 10, 0)).toBe("Model slice 1 of 6 · original slice 1 of 10");
    expect(modelSliceLabel([0, 2, 4, 5, 7, 9], 10, 5)).toBe("Model slice 6 of 6 · original slice 10 of 10");
  });

  test("handles missing metadata without inventing a source index or a slice count", () => {
    expect(modelSliceLabel(null, null, 0)).toBe("Model slice index unavailable");
    expect(modelSliceLabel([0, 2, 4], null, 1)).toBe("Model slice 2 of 3");
  });
});

describe("viewer geometry keeps asymmetric landmarks aligned", () => {
  test("fit rectangle centers the image and applies zoom and pan", () => {
    const rect = fitRect(400, 300, 100, 100, 2, { x: 30, y: -10 });
    expect(rect.fit).toBe(3);
    expect(rect.width).toBe(600);
    expect(rect.height).toBe(600);
    expect(rect.x).toBe((400 - 600) / 2 + 30);
    expect(rect.y).toBe((300 - 600) / 2 - 10);
  });

  test("an asymmetric landmark maps to the same canvas point after resize and different source resolution", () => {
    // Landmark at normalised (0.65, 0.2): pixel (41.6, 12.8) in 64px, (52, 16) in 80px.
    const rect64 = fitRect(360, 280, 64, 64, 1.7, { x: -22, y: 14 });
    const rect80 = fitRect(360, 280, 80, 80, 1.7, { x: -22, y: 14 });
    const a = normalizedToCanvas(0.65, 0.2, rect64);
    const b = normalizedToCanvas(0.65, 0.2, rect80);
    expect(a.x).toBeCloseTo(b.x, 10);
    expect(a.y).toBeCloseTo(b.y, 10);
    const pixelA = imagePixelToCanvas(41.6, 12.8, 64, 64, rect64);
    const pixelB = imagePixelToCanvas(52, 16, 80, 80, rect80);
    expect(pixelA.x).toBeCloseTo(pixelB.x, 8);
    expect(pixelA.y).toBeCloseTo(pixelB.y, 8);
  });

  test("zoom and pan change both axes together so the landmark keeps its relative position", () => {
    const before = fitRect(500, 400, 64, 80, 1, { x: 0, y: 0 });
    const after = fitRect(500, 400, 64, 80, 3.2, { x: 120, y: -60 });
    const p0 = normalizedToCanvas(0.25, 0.8, before);
    const p1 = normalizedToCanvas(0.25, 0.8, after);
    const scale = after.scale / before.scale;
    expect(p1.x - after.x).toBeCloseTo((p0.x - before.x) * scale, 9);
    expect(p1.y - after.y).toBeCloseTo((p0.y - before.y) * scale, 9);
  });

  test("overlayMatchesVolume fails closed on shape or slice mismatch", () => {
    expect(overlayMatchesVolume({ nSlices: 6, height: 64, width: 64 }, { nSlices: 6, height: 64, width: 64 })).toBe(true);
    expect(overlayMatchesVolume({ nSlices: 6, height: 64, width: 64 }, { nSlices: 9, height: 80, width: 80 })).toBe(false);
    expect(overlayMatchesVolume({ nSlices: 6, height: 64, width: 64 }, { nSlices: 6, height: 80, width: 64 })).toBe(false);
    expect(overlayMatchesVolume(null, { nSlices: 6, height: 64, width: 64 })).toBe(false);
    expect(overlayMatchesVolume({ nSlices: 6, height: 64, width: 64 }, { nSlices: 0, height: 64, width: 64 })).toBe(false);
  });
});
