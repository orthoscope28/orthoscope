/**
 * Typed client for the OrthoScope Research API (see docs/API.md).
 * All calls use relative `/api/...` URLs; `app/api/[...path]/route.ts` forwards them to the backend.
 */

export type LabelName = "abnormal" | "acl" | "meniscus";
export type PlaneName = "axial" | "coronal" | "sagittal";
export type ExperimentStatus = "queued" | "running" | "completed" | "failed";
export type Outcome = "TP" | "FP" | "FN" | "TN";
export type SplitName = "train" | "val" | "test";

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;
  constructor(status: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** True in the static educational build (no Python API, no database, no runtime proxy). */
export function isStaticEducation(): boolean {
  return process.env.NEXT_PUBLIC_EDUCATION_STATIC === "1";
}

const TOKEN_KEY = "orthoscope-research-token";

export function getResearchToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setResearchToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token && token.trim()) window.sessionStorage.setItem(TOKEN_KEY, token.trim());
    else window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event("orthoscope-token-change"));
}

export function authHeaders(): Record<string, string> {
  const token = getResearchToken();
  return token ? { "X-Research-Token": token } : {};
}

function formatDetail(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .map((d) => {
        if (d && typeof d === "object" && "msg" in d) {
          const item = d as { msg?: string; loc?: unknown[] };
          const loc = Array.isArray(item.loc) ? item.loc.filter((l) => l !== "body").join(".") : "";
          return loc ? `${loc}: ${item.msg ?? ""}` : String(item.msg ?? "");
        }
        return typeof d === "string" ? d : "";
      })
      .filter(Boolean);
    return parts.length ? parts.join("; ") : "Invalid request.";
  }
  if (detail && typeof detail === "object") return JSON.stringify(detail);
  return "Invalid request.";
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (isStaticEducation()) {
    const mod = await import("@/lib/staticProvider");
    return mod.staticApiFetch<T>(path, init);
  }
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: {
        Accept: "application/json",
        ...authHeaders(),
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "network_error", "Could not reach the OrthoScope Research API. Check that the backend is running, then retry.");
  }
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  if (!res.ok) {
    if (body && typeof body === "object" && "error" in body) {
      const err = (body as ApiErrorBody).error;
      throw new ApiError(res.status, err?.code ?? "error", err?.message ?? `Request failed (${res.status}).`, err?.details ?? null);
    }
    if (body && typeof body === "object" && "detail" in body) {
      const detail = (body as { detail: unknown }).detail;
      throw new ApiError(res.status, res.status === 422 ? "request_validation_error" : "error", formatDetail(detail), detail);
    }
    throw new ApiError(res.status, "error", `Request failed with status ${res.status}.`);
  }
  return body as T;
}

/* ------------------------------------------------------------------ */
/* Shared shapes                                                       */
/* ------------------------------------------------------------------ */

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  mode: "demo" | "research" | string;
  research_access_configured: boolean;
  time: string;
  uptime_s: number;
  datasets_available: number;
  experiments_completed: number;
}

export interface OperatingPoint {
  threshold: number;
  accuracy: number | null;
  balanced_accuracy: number | null;
  sensitivity: number | null;
  specificity: number | null;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  confusion: { tp: number; tn: number; fp: number; fn: number };
  predicted_positive?: number | null;
  selected_on?: string;
  ci?: {
    balanced_accuracy?: [number, number] | null;
    sensitivity?: [number, number] | null;
    specificity?: [number, number] | null;
    f1?: [number, number] | null;
  };
}

export interface CalibrationBin {
  lo: number;
  hi: number;
  count: number;
  mean_predicted: number | null;
  observed_frequency: number | null;
}

export interface LabelMetrics {
  n: number;
  positives: number;
  negatives: number;
  prevalence: number | null;
  auroc: number | null;
  auroc_ci: [number, number] | null;
  auprc: number | null;
  auprc_ci: [number, number] | null;
  brier: number | null;
  brier_ci: [number, number] | null;
  ece: number | null;
  mce: number | null;
  calibration_slope: number | null;
  calibration_intercept: number | null;
  mean_predicted: number | null;
  thresholds: { tuned: number; default: number };
  operating_points: { tuned: OperatingPoint; default: OperatingPoint };
  calibration: { bins: CalibrationBin[]; ece: number | null; mce: number | null; n_bins: number };
  bootstrap?: { n_boot: number; n_valid?: number; level: number; seed: number; ci?: Record<string, [number, number] | null> };
  roc: { fpr: number[]; tpr: number[]; auroc: number | null };
  pr: { recall: number[]; precision: number[]; auprc: number | null };
  curve_warnings?: string[];
}

export interface MacroMetrics {
  auroc: number | null;
  auprc: number | null;
  brier: number | null;
  ece: number | null;
  accuracy: number | null;
  balanced_accuracy: number | null;
  sensitivity: number | null;
  specificity: number | null;
  precision: number | null;
  f1: number | null;
}

export interface SplitMetrics {
  split?: string;
  labels: string[];
  n_exams: number;
  per_label: Record<string, LabelMetrics>;
  macro: MacroMetrics;
  thresholds?: Record<string, { tuned: number; default: number; selected_on?: string; criterion?: string }>;
  threshold_selection?: Record<string, { value: number; criterion?: string; youden_j?: number; sensitivity?: number; specificity?: number; note?: string }>;
  bootstrap?: { n_boot: number; level: number; seed: number; unit?: string; method?: string };
  warnings?: string[];
}

export interface FigureRef {
  id: string;
  title: string;
  description: string;
  split: string | null;
  png: string;
  svg: string;
  png_url: string;
  svg_url: string;
}

export interface RobustnessCondition {
  id: string;
  label: string;
  corruption: Record<string, unknown> | null;
  metrics: SplitMetrics | null;
}

export interface Robustness {
  base_split: string;
  labels?: string[];
  conditions: RobustnessCondition[];
  note?: string;
}

export interface ExperimentModelInfo {
  id: string;
  version: string | null;
  architecture: string;
  family: string | null;
  params: number | null;
  aggregation: string | null;
  fusion: string | null;
  planes: string[];
  input_size: number | null;
}

export interface ExperimentDatasetInfo {
  id: string;
  name: string;
  version: string;
  synthetic: boolean;
  public_demo?: boolean;
  splits: Record<string, number>;
  train_n?: number;
  eval_splits?: string[];
  labeled_splits?: string[];
  disjoint?: boolean;
  license?: Record<string, unknown>;
  source?: Record<string, unknown>;
  reference_metrics?: Record<string, unknown>;
}

export interface ExperimentSummaryFields {
  primary_split: string;
  primary_split_note: string;
  macro: MacroMetrics;
  per_label_auroc: Record<string, number | null>;
  per_label_auroc_ci: Record<string, [number, number] | null>;
  thresholds: Record<string, number>;
  n_eval_exams: number;
  synthetic: boolean;
}

export interface ExperimentArtifacts {
  checkpoint?: string | null;
  model_card?: string | null;
  config?: string | null;
  history?: string | null;
  log?: string | null;
  predictions?: string | null;
  metrics?: Record<string, string>;
  figures?: FigureRef[];
  figures_index?: string | null;
  explainability?: string | null;
  explainability_entries?: number;
  checkpoint_sha256?: string | null;
  exports?: Record<string, string | null> | null;
  model_version?: string | null;
  run_id?: string;
  primary_split?: string | null;
}

export interface ExperimentSummary {
  id: string;
  name: string;
  status: ExperimentStatus;
  origin?: string;
  research_question?: string;
  description?: string;
  tags: string[];
  seed: number;
  created_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  model: ExperimentModelInfo;
  dataset: ExperimentDatasetInfo;
  summary: ExperimentSummaryFields | null;
  limitations?: string[];
  training?: {
    epochs_configured?: number;
    epochs_run?: number;
    best_epoch?: number;
    monitor?: string;
    early_stopped?: boolean;
    optimizer?: string;
    lr?: number;
    weight_decay?: number;
    scheduler?: string;
    batch_size?: number;
    class_weighting?: boolean;
    pos_weight?: number[] | null;
    patience?: number;
    [key: string]: unknown;
  } | null;
  runtime?: {
    device?: string;
    train_duration_s?: number | null;
    inference_ms_per_exam?: number | null;
    checkpoint_size_mb?: number | null;
    peak_rss_mb?: number | null;
    torch?: string;
    python?: string;
    platform?: string;
    [key: string]: unknown;
  } | null;
  artifacts?: ExperimentArtifacts;
  error?: string | null;
  config_hash?: string | null;
  has_explanations?: boolean;
  has_exports?: boolean;
  synthetic?: boolean;
  restricted?: boolean;
  created_order?: number;
  [key: string]: unknown;
}

export interface ExperimentRecord extends ExperimentSummary {
  config?: Record<string, unknown>;
  metrics?: Record<string, SplitMetrics>;
  robustness?: Robustness | null;
  links?: Record<string, string>;
  exports?: ExportLink[];
  primary_split?: string | null;
}

export interface ExportLink {
  format: string;
  label: string;
  href: string;
  available: boolean;
}

export interface ChartCurveSet {
  fpr: number[];
  tpr: number[];
  auroc: number | null;
  recall?: number[];
  precision?: number[];
  auprc?: number | null;
  bins?: CalibrationBin[];
}

export interface ExperimentCurves {
  experiment_id?: string;
  name?: string;
  model_id?: string | null;
  labels?: Record<string, { roc: { fpr: number[]; tpr: number[]; auroc: number | null }; pr: { recall: number[]; precision: number[]; auprc: number | null }; calibration: CalibrationBin[]; auroc: number | null }>;
  roc?: Record<string, { fpr: number[]; tpr: number[] }>;
  pr?: Record<string, { recall: number[]; precision: number[] }>;
  calibration?: Record<string, CalibrationBin[]>;
  [key: string]: unknown;
}

export interface ComparisonRow {
  run_id: string;
  name: string;
  status: string;
  model_id: string;
  version: string | null;
  architecture: string;
  family?: string | null;
  aggregation: string | null;
  fusion: string | null;
  planes: string[];
  seed: number;
  params: number | null;
  input_size?: number | null;
  tags: string[];
  split: string;
  dataset_id: string | null;
  dataset_version: string | null;
  synthetic: boolean | null;
  n_eval_exams: number | null;
  epochs_configured?: number | null;
  epochs_run?: number | null;
  best_epoch?: number | null;
  class_weighting?: boolean;
  train_duration_s: number | null;
  inference_ms_per_exam: number | null;
  checkpoint_size_mb: number | null;
  peak_rss_mb?: number | null;
  macro_auroc: number | null;
  macro_auprc: number | null;
  macro_brier: number | null;
  macro_ece: number | null;
  macro_f1: number | null;
  macro_balanced_accuracy?: number | null;
  per_label: Record<string, { auroc: number | null; auroc_ci: [number, number] | null; auprc: number | null; brier: number | null; ece: number | null; sensitivity: number | null; specificity: number | null; precision: number | null; f1: number | null; balanced_accuracy?: number | null; threshold: number | null }>;
  robustness: Record<string, Record<string, number | null>>;
  has_explanations?: boolean;
}

export interface PairwiseResult {
  a: string;
  b: string;
  label: string;
  n_common_exams?: number;
  auroc_a?: number | null;
  auroc_b?: number | null;
  diff: number | null;
  ci: [number, number] | null;
  p_value: number | null;
  level?: number;
  note?: string;
  a_name?: string;
  b_name?: string;
}

export interface SeedAggregate {
  group: string;
  model_id: string;
  aggregation: string;
  fusion: string;
  planes: string[];
  runs: string[];
  seeds: number[];
  n_runs: number;
  macro_auroc_mean: number | null;
  macro_auroc_std: number | null;
  macro_auroc_min: number | null;
  macro_auroc_max: number | null;
  per_label_auroc_mean: Record<string, number | null>;
  per_label_auroc_std: Record<string, number | null>;
}

export interface ComparisonResponse {
  generated_at: string;
  split: string;
  n_experiments: number;
  aligned: boolean;
  alignment_note: string;
  warnings: string[];
  rows: ComparisonRow[];
  curves: Record<string, ExperimentCurves>;
  pairwise: PairwiseResult[];
  pairwise_note?: string;
  seed_aggregates: SeedAggregate[];
  bootstrap?: { n_boot: number; seed: number; level: number; unit?: string; method?: string };
  suite?: Record<string, unknown> | null;
  research_question_analysis?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface MetricsResponse {
  experiment_id: string;
  name?: string;
  model_id?: string;
  version?: string | null;
  status: ExperimentStatus;
  primary_split?: string | null;
  primary_split_note?: string | null;
  available_splits: string[];
  summary?: ExperimentSummaryFields | null;
  training?: Record<string, unknown> | null;
  threshold_selection?: Record<string, { value: number; criterion?: string; youden_j?: number; sensitivity?: number; specificity?: number; note?: string }>;
  splits: Record<string, SplitMetrics>;
  robustness?: Robustness | null;
  history: Array<{
    epoch: number;
    train_loss: number;
    val_loss: number;
    val_auroc?: Record<string, number | null>;
    val_macro_auroc?: number | null;
    lr?: number;
    seconds?: number;
    improved?: boolean;
  }>;
  warnings?: string[];
  message?: string | null;
}

/* ------------------------------------------------------------------ */
/* Explanations                                                        */
/* ------------------------------------------------------------------ */

export interface SliceInfluence {
  slice: number;
  influence: number;
  raw_score: number;
}

export interface AlignmentManifest {
  schema: string;
  manifest_version: number;
  dataset_id: string;
  dataset_version: string;
  source_digest: string;
  case_key: string;
  exam_id: string;
  split: string;
  plane: string;
  original_retained_indices: number[];
  transform: { intensity: string; percentile: number[]; max_slices: number | null; input_size: number; training_augmentation: boolean };
  transform_digest: string;
  raw_shape: [number, number, number];
  input_shape: [number, number, number];
  model_input_shape: [number, number];
  run_id: string;
  model_id: string;
  model_version: string;
  label: string | null;
  map_id: string | null;
  map_shape: [number, number, number] | null;
  map_sha256: string | null;
  coordinate_mapping: Record<string, unknown>;
  verification?: { verified: boolean; reason: string };
}

export interface ExplanationEntry {
  explain_id: string;
  case_id: string;
  exam_id: string;
  split: string;
  label: string;
  label_index: number;
  plane: string;
  outcome: Outcome;
  y_true: number;
  prob: number;
  threshold: number;
  method: string;
  influence_source: string;
  target_slice: number;
  n_slices: number;
  slice_influence: SliceInfluence[];
  plane_weights: number[] | null;
  input_shape: [number, number];
  overlay_png?: string;
  overlay_svg?: string;
  heatmap_file?: string;
  overlay_png_url?: string | null;
  overlay_svg_url?: string | null;
  heatmap_url?: string | null;
  input_url?: string | null;
  verified?: boolean;
  overlay_available?: boolean;
  alignment_reason?: string;
  alignment?: AlignmentManifest | null;
}

export interface ExplanationsResponse {
  model_id: string;
  version: string;
  run_id: string;
  split: string;
  disclaimer: string;
  method_notes: string;
  generated_at?: string;
  total: number;
  verified_total?: number;
  unverified_total?: number;
  gallery_total?: number;
  available_labels: string[];
  available_cases: Array<{ case_id: string; exam_id: string; label: string; outcome: Outcome; prob: number; threshold: number; plane?: string; explain_id?: string }>;
  available_planes?: string[];
  entries: ExplanationEntry[];
}

export interface OverlayResponse {
  explain_id: string;
  model_id: string;
  version: string;
  run_id: string;
  exam_id: string;
  case_id: string;
  split: string;
  label: string;
  plane: string;
  outcome: Outcome;
  prob: number;
  threshold: number;
  method: string;
  influence_source: string;
  target_slice: number;
  n_slices: number;
  input_shape: [number, number];
  shape: [number, number, number];
  encoding: "uint8-base64";
  heatmaps: string;
  slice_influence: SliceInfluence[];
  verified?: boolean;
  alignment?: AlignmentManifest;
  input_url?: string;
  disclaimer: string;
}

/* ------------------------------------------------------------------ */
/* Models                                                              */
/* ------------------------------------------------------------------ */

export interface ModelInfo {
  model_id: string;
  version: string;
  run_id: string;
  name: string;
  architecture: string;
  family: string;
  params: number | null;
  aggregation: string | null;
  fusion: string | null;
  planes: string[];
  input_size: number | null;
  seed: number;
  dataset: { id: string; version: string; synthetic: boolean; name: string };
  status: string;
  trained_at: string | null;
  checkpoint: string;
  checkpoint_sha256: string | null;
  checkpoint_size_mb: number | null;
  metrics_summary: ExperimentSummaryFields | null;
  research_question?: string;
  tags: string[];
  version_history?: Array<{ version: string; run_id: string; trained_at: string | null; seed: number | null }>;
  has_explanations: boolean;
  restricted: boolean;
  /* Task compatibility declared by the model family (v2 backend; optional for older servers). */
  task_type?: string;
  modality?: string;
  anatomy_region?: string;
  compatible_dataset_id?: string;
  compatible_dataset_formats?: string[];
  compatibility_note?: string;
}

export interface ModelsResponse {
  models: ModelInfo[];
}

export interface ModelCardResponse {
  model_id: string;
  version: string;
  run_id: string;
  name?: string;
  purpose: string;
  research_question?: string;
  architecture: { architecture: string; family: string; params: number | null; planes: string[]; aggregation: string | null; fusion: string | null; input_size: number | null };
  training_data: { dataset_id: string; dataset_name: string; version: string; synthetic: boolean; splits: Record<string, number>; labels: string[]; split_role_note?: string };
  dataset_restrictions?: Record<string, unknown>;
  performance: Record<string, unknown>;
  robustness?: Robustness | null;
  intended_use: string[];
  prohibited_uses: string[];
  limitations: string[];
  uncertainty?: { bootstrap?: string; repeated_seed_variance_in_this_run?: boolean; note?: string };
  explainability?: { available: boolean; method: string; disclaimer: string };
  external_validation: { performed: boolean; note: string };
  version_history: Array<{ version: string; run_id: string; trained_at: string | null; seed: number | null }>;
  citations: string[];
  disclaimer: string;
  ai_disclosure: string;
  generated_at: string;
  markdown: string;
}

/* ------------------------------------------------------------------ */
/* Datasets, cases, slices                                             */
/* ------------------------------------------------------------------ */

export interface DatasetLicense {
  name?: string;
  url?: string | null;
  redistribution?: string;
  commercial_use?: string;
  terms?: string;
  [key: string]: unknown;
}

export interface DatasetSource {
  name?: string;
  page?: string;
  project?: string;
  doi?: string;
  paper?: string;
  citation?: string;
  generator?: string;
  version?: string;
  [key: string]: unknown;
}

export interface DatasetCard {
  id: string;
  name: string;
  version: string;
  modality: string;
  anatomy: string;
  planes: string[];
  labels: string[];
  synthetic: boolean;
  public_demo: boolean;
  status: "available" | "not_available" | "error" | string;
  access: "public_demo" | "restricted_local" | "registration_required" | string;
  restricted: boolean;
  access_note: string;
  status_message: string | null;
  description: string;
  notes: string;
  license: DatasetLicense;
  source: DatasetSource;
  reference_metrics: Record<string, unknown>;
  counts: { total_exams: number; labeled_exams: number; splits: Record<string, number> };
  integrity: { files_ok: number; files_missing: number; files_malformed: number; full_content_check: boolean };
  disjoint: boolean | null;
  summary_available: boolean;
  preprocessing_preview: Record<string, unknown> | null;
}

export interface DatasetsResponse {
  datasets: DatasetCard[];
}

export interface ExamPlaneInfo {
  plane: string;
  exists: boolean;
  usable: boolean;
  slices: number | null;
  height: number | null;
  width: number | null;
  dtype: string | null;
  error: string | null;
}

export interface ExamRow {
  exam_id: string;
  split: string;
  labels: Record<string, number> | null;
  patient_id: string | null;
  planes: Record<string, ExamPlaneInfo>;
  missing_planes: string[];
  n_slices_total: number;
  status: string;
}

export interface LabelCount {
  positive: number;
  negative: number;
  n: number;
  prevalence: number | null;
}

export interface SplitSummary {
  dir: string;
  labels_available: boolean;
  n_exams: number;
  n_labeled: number;
  label_counts: Record<string, LabelCount>;
  co_occurrence: Record<string, number> | null;
  planes_available: Record<string, number>;
  missing_plane_counts: Record<string, number>;
  exams_missing_any_plane: number;
  slice_stats: { min: number; median: number; mean: number; max: number; total: number; n: number } | null;
  malformed_files: Array<{ exam_id: string; plane: string; error: string }>;
}

export interface DatasetIssue {
  severity: "error" | "warning" | "info" | string;
  code: string;
  split?: string;
  plane?: string;
  message: string;
}

export interface DatasetSummaryUnavailable {
  dataset_id: string;
  name?: string;
  version?: string;
  available: false;
  status: string;
  access: string;
  synthetic?: boolean;
  public_demo?: boolean;
  message: string;
  description?: string;
  notes?: string;
  license?: DatasetLicense;
  source?: DatasetSource;
  reference_metrics?: Record<string, unknown>;
}

export interface DatasetSummaryAvailable {
  available: true;
  status: string;
  access: string;
  restricted?: boolean;
  dataset_id: string;
  name: string;
  version: string;
  root?: string;
  format?: string;
  modality: string;
  anatomy: string;
  planes: string[];
  labels: string[];
  label_display?: Record<string, string>;
  synthetic: boolean;
  public_demo: boolean;
  description: string;
  notes: string;
  license: DatasetLicense;
  source: DatasetSource;
  reference_metrics: Record<string, unknown>;
  total_exams: number;
  exams_with_all_planes: number;
  exams_missing_plane: number;
  overall_label_counts: Record<string, LabelCount>;
  splits: Record<string, SplitSummary>;
  integrity: { files_checked: number; files_present: number; files_ok: number; files_missing: number; files_malformed: number; full_content_check: boolean; sha256_recorded?: boolean };
  slice_stats: { min: number; median: number; mean: number; max: number; total: number; n: number } | null;
  disjointness: { checked: string[]; exam_id_overlaps: unknown[]; patient_id_overlaps: unknown[]; disjoint: boolean };
  provenance: Record<string, unknown> | null;
  issues: DatasetIssue[];
  issue_counts: Record<string, number>;
  preprocessing_preview?: Record<string, unknown> | null;
  generated_at?: string;
  exams: ExamRow[];
  exams_note?: string;
}

export type DatasetSummaryResponse = DatasetSummaryAvailable | DatasetSummaryUnavailable;

export interface ResearchCase {
  case_id: string;
  dataset_id: string;
  exam_id: string;
  split: string;
  labels: Record<string, number> | null;
  planes_available: string[];
  missing_planes: string[];
  slices: Record<string, number>;
  synthetic: boolean;
  public_demo: boolean;
  n_slices_total: number;
  status: string;
}

export interface ResearchCasesResponse {
  dataset_id: string;
  synthetic: boolean;
  public_demo: boolean;
  total: number;
  limit: number;
  offset: number;
  access_note: string;
  cases: ResearchCase[];
}

export interface PreprocessingInfo {
  intensity?: string;
  percentile?: number[];
  max_slices?: number | null;
  input_size?: number | null;
  applied_input_size?: number | null;
  description?: string;
  [key: string]: unknown;
}

export interface SlicesResponse {
  case_id: string;
  exam_id: string;
  dataset_id: string;
  split: string;
  plane: string;
  plane_display: string;
  view: "raw" | "preprocessed" | "model";
  n_slices: number;
  shape: [number, number, number];
  dtype: string;
  encoding: "uint16-le-base64";
  scale: { min: number; max: number; data_min: number; data_max: number; bits: number };
  data: string;
  intensity: { min: number; max: number; mean: number; std: number };
  plane_available: boolean;
  planes_available: string[];
  missing_planes: string[];
  labels: Record<string, number> | null;
  synthetic: boolean;
  public_demo: boolean;
  preprocessing: PreprocessingInfo | null;
  note: string;
  /* Present on the exact run-specific model input view. */
  model_id?: string;
  version?: string;
  run_id?: string | null;
  explain_id?: string | null;
  label?: string | null;
  retained_indices?: number[];
  source_slices?: number;
  verified?: boolean;
  model_input?: {
    verified: boolean;
    manifest: AlignmentManifest;
    retained_indices: number[];
    source_slices: number;
    input_shape: [number, number, number];
    map_shape: [number, number, number] | null;
  } | null;
}

export type ModelInputResponse = SlicesResponse & {
  view: "model";
  model_id: string;
  version: string;
  retained_indices: number[];
  source_slices: number;
  verified: boolean;
  model_input: NonNullable<SlicesResponse["model_input"]>;
};

/* ------------------------------------------------------------------ */
/* Overview, validation, analytics, docs, presets                      */
/* ------------------------------------------------------------------ */

export interface Announcement {
  id: string;
  date: string;
  title: string;
  body: string;
  tag: string;
}

export interface OverviewResponse {
  disclaimer: string;
  stats: {
    authorized_research_examinations: number;
    datasets_available: number;
    datasets_configured: number;
    synthetic_datasets: number;
    experiments_completed: number;
    experiments_running: number;
    experiments_queued: number;
    experiments_failed: number;
    models_available: number;
  };
  data_status: {
    has_real_dataset: boolean;
    has_synthetic_dataset: boolean;
    has_trained_models: boolean;
    has_completed_experiments: boolean;
    messages: string[];
  };
  latest_evaluation: {
    experiment_id: string;
    name: string;
    model_id: string;
    version: string | null;
    split: string;
    split_note: string;
    completed_at: string | null;
    n_eval_exams: number;
    synthetic: boolean;
    macro: MacroMetrics;
    per_label: Record<string, { auroc: number | null; auroc_ci: [number, number] | null; auprc: number | null; brier: number | null; ece: number | null }>;
  } | null;
  latest_evaluation_note?: string;
  training_status: Array<{
    experiment_id: string;
    name: string;
    status: ExperimentStatus;
    model_id: string;
    architecture: string;
    started_at: string | null;
    completed_at: string | null;
    primary_split: string | null;
    macro_auroc: number | null;
    error: string | null;
  }>;
  recent_activity: Array<{ at: string | null; type: string; experiment_id: string; name: string; message: string }>;
  dataset_distribution: Array<{
    dataset_id: string;
    name: string;
    synthetic: boolean;
    splits: Record<string, { n_exams: number; n_labeled: number; label_counts: Record<string, LabelCount> }>;
  }>;
  announcements: Announcement[];
}

export interface TripodItem {
  id: string;
  item: string;
  status: "addressed" | "partial" | "missing" | "not_applicable" | string;
  evidence: string;
}

export interface ValidationSummaryResponse {
  generated_at?: string;
  data_status: { has_completed_experiments: boolean; has_real_dataset: boolean; synthetic_only: boolean; message: string };
  tripod_ai: TripodItem[];
  external_validation: { performed: boolean; note: string };
  calibration_summary: Array<{
    experiment_id: string;
    name: string;
    model_id: string;
    version: string | null;
    split: string;
    n_eval_exams: number;
    synthetic: boolean;
    macro_brier: number | null;
    macro_ece: number | null;
    per_label: Record<string, { brier: number | null; ece: number | null; calibration_slope: number | null; calibration_intercept: number | null }>;
  }>;
  robustness_summary: Array<{
    experiment_id: string;
    name: string;
    model_id: string;
    split: string;
    conditions: Array<{ id: string; label: string; macro_auroc: number | null; per_label: Record<string, number | null> }>;
  }>;
  subgroups: { available: boolean; note: string };
  limitations_overview: string[];
  error_analysis: { endpoint: string; experiments: Array<{ experiment_id: string; name: string; primary_split: string | null }> };
}

export interface ErrorCase {
  case_id: string;
  exam_id: string;
  prob: number;
  y_true: number;
  threshold: number;
  margin: number;
  outcome?: Outcome;
}

export interface ErrorLabelBlock {
  threshold: number;
  counts: { TP: number; TN: number; FP: number; FN: number };
  false_positives: ErrorCase[];
  false_negatives: ErrorCase[];
  true_positives: ErrorCase[];
  true_negatives: ErrorCase[];
  close_to_threshold: ErrorCase[];
}

export interface ErrorsResponse {
  experiment_id: string;
  name: string;
  model_id: string;
  version: string | null;
  split: string;
  dataset_id: string;
  synthetic: boolean;
  public_demo: boolean;
  available_splits: string[];
  n_exams: number;
  labels: string[];
  per_label: Record<string, ErrorLabelBlock>;
  notes: string[];
}

export interface AnalyticsSummary {
  totals: {
    page_views: number;
    docs_views: number;
    workspace_interactions: number;
    demo_interactions: number;
    downloads: number;
    feedback_count: number;
  };
  by_event: Record<string, number>;
  by_surface: Record<string, number>;
  daily: Array<{ date: string; count: number }>;
  feedback_by_category?: Record<string, number>;
  note: string;
  github: { url: string; note: string };
}

export interface DocMeta {
  slug: string;
  title: string;
  description: string;
  order: number;
  filename: string;
}

export interface DocsListResponse {
  docs: DocMeta[];
}

export interface DocResponse extends DocMeta {
  markdown: string;
  updated_at: string | null;
}

export interface PresetInfo {
  id: string;
  title: string;
  config: string;
  research_question: string;
  description: string;
  tags: string[];
  estimated_minutes?: number;
}

export interface PresetsResponse {
  presets: PresetInfo[];
  requires_research_access: boolean;
  note: string;
}

export interface CreateExperimentResponse {
  experiment: ExperimentSummary;
  execute_command: string;
  note: string;
}

export interface FeedbackResponse {
  ok: boolean;
  id: number;
  message: string;
}

/* ------------------------------------------------------------------ */
/* v2: anatomy, dataset registry, tasks                                */
/* ------------------------------------------------------------------ */

export interface CoverageStatus {
  id: string;
  label: string;
  description: string;
}

export interface AnatomyRegion {
  id: string;
  name: string;
  description: string;
}

export interface AnatomyDatasetRef {
  dataset_id: string;
  name: string;
  modality: string;
  task_types: string[];
  integration_status: string;
  installed: boolean;
  synthetic_fixture: boolean;
}

export interface AnatomyModelRef {
  model_id: string;
  version: string;
  run_id: string;
  name: string;
  architecture: string;
  task_type: string;
  modality?: string;
  anatomy_region?: string;
  synthetic: boolean;
}

export interface AnatomyExampleCase {
  dataset_id: string;
  case_id: string;
  exam_id?: string;
  split?: string;
  label: string | null;
  synthetic?: boolean;
}

export interface AnatomyStructure {
  id: string;
  name: string;
  latin_name?: string | null;
  kind: string;
  region: string;
  parent?: string | null;
  aliases: string[];
  laterality?: string | null;
  description: string;
  coverage: { status: string; label: string; summary: string };
  datasets: AnatomyDatasetRef[];
  models: AnatomyModelRef[];
  example_cases: AnatomyExampleCase[];
  related: string[];
  scientific_background: string;
  limitations: string;
}

export interface AnatomyResponse {
  disclaimer: string;
  note?: string;
  generated_at?: string;
  schema_version?: number;
  coverage_statuses: CoverageStatus[];
  regions: AnatomyRegion[];
  structures: AnatomyStructure[];
  stats: {
    structures: number;
    regions: number;
    with_research_imaging: number;
    with_models: number;
    with_adapter: number;
  };
}

export interface AnatomyStructureDetail extends AnatomyStructure {
  children?: string[];
  ancestors?: string[];
}

export interface DatasetRegistryEntry {
  id: string;
  name: string;
  version: string;
  authors: string[];
  url: string | null;
  publication?: string | null;
  doi?: string | null;
  modality: string;
  task_types: string[];
  anatomy_regions: string[];
  anatomy_structures?: string[];
  anatomy_labels: string[];
  annotation_definition: string;
  provenance: string;
  license: { name?: string; url?: string | null; access?: string; redistribution?: string; commercial_use?: string; attribution?: string };
  redistribution_restrictions: string;
  public_demo_eligible: boolean;
  known_limitations: string[];
  verified_on?: string | null;
  verification_sources?: string[];
  adapter?: string | null;
  config?: string | null;
  reported_scale?: { examinations?: number | null; images?: number | null; note?: string | null } | null;
  splits_available?: string[];
  installed: boolean;
  examinations: number | null;
  images: number | null;
  count_unit?: string;
  source: string;
  synthetic_fixture: boolean;
  integration_status: string;
  installed_dataset_config_id?: string | null;
  access_note?: string;
}

export interface DatasetRegistryResponse {
  schema_version?: number;
  note?: string;
  datasets: DatasetRegistryEntry[];
}

export interface TaskInfo {
  id: string;
  name: string;
  description: string;
  output_type?: string;
  metrics: string[];
  example_datasets: string[];
  status?: string;
  adapter_implemented?: boolean;
}

export interface TasksResponse {
  schema_version?: number;
  note?: string;
  tasks: TaskInfo[];
}

/* ------------------------------------------------------------------ */
/* v2: owner-only analytics and feedback                               */
/* ------------------------------------------------------------------ */

export const OWNER_TOKEN_KEY = "orthoscope-owner-token";

export function getOwnerToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(OWNER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setOwnerToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token && token.trim()) window.sessionStorage.setItem(OWNER_TOKEN_KEY, token.trim());
    else window.sessionStorage.removeItem(OWNER_TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

export interface OwnerAnalyticsTotals {
  page_views: number;
  distinct_sessions: number;
  unique_visitors_estimate?: number;
  returning_visitors_estimate?: number | null;
  active_sessions_5m: number;
  active_sessions_today?: number;
  engaged_sessions: number;
  engagement_rate?: number | null;
  avg_engaged_session_seconds?: number | null;
  median_engaged_session_seconds?: number | null;
  time_to_first_interaction_seconds?: number | null;
  quiz_accuracy?: number | null;
  quiz_correct_answers?: number;
  quiz_incorrect_answers?: number;
  exploration_started_sessions?: number;
  images_opened_sessions?: number;
  structures_identified_sessions?: number;
  comparison_or_lesson_sessions?: number;
  feedback_submitted_sessions?: number;
  tutorial_completion_rate?: number | null;
  lessons_started_sessions?: number;
  lessons_completed_sessions?: number;
  quiz_participation_sessions?: number;
  imaging_interactions?: number;
  application_errors?: number;
  feedback_technical_reports?: number;
  legacy_demo_sessions_completed: number;
  tour_sessions_started: number;
  tour_sessions_completed: number;
  downloads: number;
  feedback_count: number;
  events_total: number;
  // OrthoScope 2.0 anonymous education counters (optional for older servers).
  structures_selected?: number;
  first_structure_identified?: number;
  daily_challenges_started?: number;
  daily_challenges_completed?: number;
  onboarding_started?: number;
  onboarding_completed?: number;
  compare_preset_changes?: number;
}

export interface OwnerFunnelStep {
  step: string;
  label: string;
  sessions: number;
  share_of_sessions: number | null;
  share_of_first_stage?: number | null;
  share_of_homepage?: number | null;
}

export interface OwnerDailyPoint {
  date: string;
  page_views: number;
  sessions: number;
  active_sessions?: number;
}

export interface OwnerAnalyticsResponse {
  range: { from: string; to: string; preset?: string };
  generated_at: string;
  totals: OwnerAnalyticsTotals;
  daily: OwnerDailyPoint[];
  weekly: Array<{ week_start: string; page_views: number; sessions: number; active_sessions?: number }>;
  monthly: Array<{ month: string; page_views: number; sessions: number; active_sessions?: number }>;
  top_pages: Array<{ path: string; views: number }>;
  top_regions: Array<{ region: string; events: number }>;
  top_datasets: Array<{ dataset_id: string; events: number }>;
  top_cases?: Array<{ case_key: string; events: number }>;
  top_devices?: Array<{ device: string; events: number }>;
  campaigns?: Array<{ campaign: string; events: number }>;
  referral_sources?: Array<{ campaign: string; events: number }>;
  top_structures?: Array<{ structure: string; events: number }>;
  top_lessons?: Array<{ lesson: string; viewed: number; completed: number; completion_rate: number | null }>;
  versions?: Array<{ version: string; events: number; sessions: number; page_views: number; feedback: number }>;
  lessons?: Record<string, number>;
  tutorial?: Record<string, number | null>;
  errors?: { events: number; sessions: number };
  feedback_summary?: {
    by_category: Record<string, number>;
    ease: Record<string, number>;
    again: Record<string, number>;
    technical_issue_reports: number;
  };
  by_event: Record<string, number>;
  by_surface: Record<string, number>;
  feedback_by_category: Record<string, number>;
  funnel?: OwnerFunnelStep[];
  activity?: Record<string, number>;
  definitions?: Record<string, string>;
  note: string;
}

export type FeedbackStatus = "received" | "under_review" | "resolved" | "implemented" | "declined" | "duplicate";

export interface OwnerFeedbackItem {
  id: number;
  category: string;
  message: string;
  role?: string | null;
  background?: string | null;
  contact?: string | null;
  goal?: string | null;
  ease?: number | null;
  helpful?: string | null;
  confusing?: string | null;
  want_added?: string | null;
  again?: string | null;
  technical_issue?: boolean;
  page_path?: string | null;
  client_version?: string | null;
  status: FeedbackStatus | string;
  priority?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface OwnerFeedbackResponse {
  items: OwnerFeedbackItem[];
  total: number;
}

/** JSON request with the owner token header. Throws ApiError with server codes (owner_token_not_configured, owner_access_required). */
export async function ownerFetch<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: {
        Accept: "application/json",
        "X-Owner-Token": token,
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "network_error", "Could not reach the OrthoScope Research API. Check that the backend is running, then retry.");
  }
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  if (!res.ok) {
    if (body && typeof body === "object" && "error" in body) {
      const err = (body as ApiErrorBody).error;
      throw new ApiError(res.status, err?.code ?? "error", err?.message ?? `Request failed (${res.status}).`, err?.details ?? null);
    }
    if (body && typeof body === "object" && "detail" in body) {
      throw new ApiError(res.status, "error", formatDetail((body as { detail: unknown }).detail), (body as { detail: unknown }).detail);
    }
    throw new ApiError(res.status, "error", `Request failed with status ${res.status}.`);
  }
  return body as T;
}

/** Download an owner export (CSV/JSON) and trigger a browser save. Returns the filename. */
export async function downloadOwnerExport(path: string, token: string, fallbackName: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(path, { headers: { "X-Owner-Token": token }, cache: "no-store" });
  } catch {
    throw new ApiError(0, "network_error", "Could not reach the OrthoScope Research API.");
  }
  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    if (body && typeof body === "object" && "error" in body) {
      const err = (body as ApiErrorBody).error;
      throw new ApiError(res.status, err?.code ?? "error", err?.message ?? `Export failed (${res.status}).`);
    }
    throw new ApiError(res.status, "error", `Export failed with status ${res.status}.`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] || fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return filename;
}
