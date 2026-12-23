import { describe, expect, test } from "bun:test";
import {
  buildCasesPath,
  buildWorkspaceShareQuery,
  datasetIdForCase,
  pageMatchesQuery,
  resolveInitialExplainModel,
  unavailableModelLinkMessage,
} from "./workspaceState";

const models = [
  { model_id: "attn-resnet-attention", version: "v4" },
  { model_id: "attn-resnet-attention", version: "v1" },
  { model_id: "baseline-cnn", version: "v2" },
];

describe("resolveInitialExplainModel exact versions", () => {
  test("an exact model id and version keeps that version", () => {
    expect(resolveInitialExplainModel(models, "attn-resnet-attention", "v1")).toEqual({
      model_id: "attn-resnet-attention",
      version: "v1",
    });
  });

  test("a requested version that is missing returns null instead of another version", () => {
    expect(resolveInitialExplainModel(models, "attn-resnet-attention", "v99")).toBeNull();
    expect(resolveInitialExplainModel(models, "attn-resnet-attention", "v2")).toBeNull();
  });

  test("an unknown model id or empty list returns null", () => {
    expect(resolveInitialExplainModel(models, "nope", "v1")).toBeNull();
    expect(resolveInitialExplainModel([], "attn-resnet-attention", "v1")).toBeNull();
  });

  test("a bare model id without version picks the first matching version", () => {
    expect(resolveInitialExplainModel(models, "attn-resnet-attention", null)).toEqual({
      model_id: "attn-resnet-attention",
      version: "v4",
    });
  });

  test("no model id picks the first available model", () => {
    expect(resolveInitialExplainModel(models, null, null)).toEqual(models[0]);
  });

  test("plain-language message names the requested version", () => {
    expect(unavailableModelLinkMessage("attn-resnet-attention", "v99")).toContain("attn-resnet-attention v99");
    expect(unavailableModelLinkMessage(null, null)).toBeNull();
  });
});

describe("buildWorkspaceShareQuery", () => {
  const base = {
    caseId: "synthetic-mrnet:test:233",
    plane: "axial",
    viewMode: "model" as const,
    overlayOn: true,
    modelId: "attn-resnet-attention",
    version: "v1",
    label: "abnormal",
  };

  test("slice index is kept when above zero and omitted at zero", () => {
    expect(buildWorkspaceShareQuery({ ...base, slice: 5 })).toContain("slice=5");
    expect(buildWorkspaceShareQuery({ ...base, overlayOn: false, viewMode: "raw", slice: 0 })).not.toContain("slice=");
  });

  test("overlay links carry the exact model version", () => {
    const q = buildWorkspaceShareQuery(base);
    expect(q).toBe(
      "case=synthetic-mrnet%3Atest%3A233&plane=axial&view=model&overlay=1&model=attn-resnet-attention&version=v1&label=abnormal",
    );
  });

  test("raw view without overlay omits overlay-only parameters", () => {
    const q = buildWorkspaceShareQuery({ ...base, plane: "sagittal", viewMode: "raw", overlayOn: false, label: "" });
    expect(q).toBe("case=synthetic-mrnet%3Atest%3A233&plane=sagittal");
  });

  test("no case gives an empty query", () => {
    expect(buildWorkspaceShareQuery({ ...base, caseId: null })).toBe("");
  });
});

describe("datasetIdForCase", () => {
  const datasets = [{ id: "synthetic-mrnet" }, { id: "synthetic-mrnet-quick" }, { id: "mrnet" }];

  test("a quick-profile case id resolves to the quick dataset, not the prefix-sharing full dataset", () => {
    expect(datasetIdForCase("synthetic-mrnet-quick:test:151", datasets)).toBe("synthetic-mrnet-quick");
    expect(datasetIdForCase("synthetic-mrnet:test:230", datasets)).toBe("synthetic-mrnet");
  });

  test("unknown or missing case ids return null", () => {
    expect(datasetIdForCase("other:test:1", datasets)).toBeNull();
    expect(datasetIdForCase(null, datasets)).toBeNull();
  });
});

describe("server-side case pagination", () => {
  const query = { datasetId: "synthetic-mrnet", page: 2, pageSize: 24, split: "test", label: "abnormal", search: "23" };

  test("buildCasesPath sends limit and offset instead of limit=500", () => {
    const path = buildCasesPath(query);
    expect(path).toContain("limit=24");
    expect(path).toContain("offset=48");
    expect(path).toContain("split=test");
    expect(path).toContain("label=abnormal");
    expect(path).toContain("q=23");
    expect(path).not.toContain("limit=500");
  });

  test("pageMatchesQuery rejects a stale page with a different offset or limit", () => {
    expect(pageMatchesQuery({ total: 100, limit: 24, offset: 48, cases: [] }, query, "synthetic-mrnet")).toBe(true);
    expect(pageMatchesQuery({ total: 100, limit: 24, offset: 0, cases: [] }, query, "synthetic-mrnet")).toBe(false);
    expect(pageMatchesQuery({ total: 100, limit: 500, offset: 48, cases: [] }, query, "synthetic-mrnet")).toBe(false);
    expect(pageMatchesQuery(null, query, "synthetic-mrnet")).toBe(false);
  });
});
