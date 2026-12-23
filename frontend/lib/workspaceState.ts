export interface ExplainModelChoice {
  model_id: string;
  version: string;
}

/**
 * Pick the stored-explanation model for a shared/example link.
 *
 * A model id plus version selects only that exact version. If it is unavailable
 * the function returns null; callers must show an explanation and let the visitor
 * choose deliberately instead of silently opening another version.
 * A bare model id picks the first matching version. With no model id, the first
 * available model is used.
 */
export function resolveInitialExplainModel<T extends ExplainModelChoice>(
  models: T[],
  modelId: string | null | undefined,
  version?: string | null,
): T | null {
  if (models.length === 0) return null;
  if (modelId) {
    if (version) return models.find((m) => m.model_id === modelId && m.version === version) ?? null;
    return models.find((m) => m.model_id === modelId) ?? null;
  }
  return models[0] ?? null;
}

/** Plain-language reason when a shared model/version link cannot be opened exactly. */
export function unavailableModelLinkMessage(modelId: string | null | undefined, version?: string | null): string | null {
  if (!modelId) return null;
  if (version) return `The requested model ${modelId} ${version} is not available in this deployment. Choose an available model and version below.`;
  return `The requested model ${modelId} is not available in this deployment. Choose an available model below.`;
}

export interface WorkspaceShareState {
  caseId: string | null;
  plane: string;
  viewMode: "raw" | "preprocessed" | "model";
  overlayOn: boolean;
  modelId: string;
  version: string;
  label: string;
  /** Original-stack slice index; keeps deep links and refresh on the same slice. */
  slice?: number;
}

/** Build the shareable workspace query string, including the overlay model version. */
export function buildWorkspaceShareQuery(state: WorkspaceShareState): string {
  if (!state.caseId) return "";
  const p = new URLSearchParams();
  p.set("case", state.caseId);
  if (state.plane) p.set("plane", state.plane);
  if (typeof state.slice === "number" && Number.isFinite(state.slice) && state.slice > 0) p.set("slice", String(Math.floor(state.slice)));
  if (state.viewMode === "preprocessed") p.set("view", "preprocessed");
  if (state.viewMode === "model") p.set("view", "model");
  if (state.overlayOn) {
    p.set("overlay", "1");
    if (state.modelId) p.set("model", state.modelId);
    if (state.version) p.set("version", state.version);
    if (state.label) p.set("label", state.label);
  }
  return p.toString();
}

/** Return the dataset id that owns a case id (case ids start with "<dataset_id>:"). */
export function datasetIdForCase(caseId: string | null | undefined, datasets: Array<{ id: string }>): string | null {
  if (!caseId) return null;
  const match = datasets.find((d) => caseId.startsWith(`${d.id}:`));
  return match ? match.id : null;
}

export interface PagedCaseQuery {
  datasetId: string;
  page: number;
  pageSize: number;
  split: string;
  label: string;
  search: string;
}

/** Server-side case pagination/filter path. Never request a 500-row dump to filter in the browser. */
export function buildCasesPath(q: PagedCaseQuery): string {
  const p = new URLSearchParams();
  p.set("dataset_id", q.datasetId);
  p.set("limit", String(q.pageSize));
  p.set("offset", String(Math.max(0, q.page) * q.pageSize));
  if (q.split && q.split !== "all") p.set("split", q.split);
  if (q.label && q.label !== "all") p.set("label", q.label);
  const search = q.search.trim();
  if (search) p.set("q", search);
  return `/api/research-cases?${p.toString()}`;
}

export interface CasePage {
  total: number;
  limit: number;
  offset: number;
  cases: Array<{ case_id: string }>;
}

/** True when the returned page matches the requested filter/page and can be shown. */
export function pageMatchesQuery(page: CasePage | null | undefined, q: PagedCaseQuery, expectedDataset: string): boolean {
  if (!page) return false;
  const offset = Math.max(0, q.page) * q.pageSize;
  return page.offset === offset && page.limit === q.pageSize;
}
