/** Shared types for the release-candidate endpoints (capabilities, reproducibility, radiographs, analytics funnel). */

export interface DatasetAdapterInfo {
  format: string;
  modality: string;
  target_level: string;
  supports_cases: boolean;
  supports_slice_series: boolean;
  supports_study_images: boolean;
  supports_training: boolean;
  planes: string[];
  note: string;
}

export interface SampleCaseInfo {
  case_id: string;
  dataset_id: string;
  dataset_name: string;
  exam_id: string;
  split: string;
  labels: Record<string, number> | null;
  planes_available: string[];
  missing_planes: string[];
  n_slices_total: number;
  synthetic: boolean;
  public_demo: boolean;
  url: string;
}

export interface CapabilitiesResponse {
  generated_at: string;
  disclaimer: string;
  mode: string;
  public_demo: boolean;
  viewable_studies: number;
  datasets: {
    public: Array<{
      id: string;
      name: string;
      version: string;
      modality: string;
      anatomy: string;
      total_exams: number;
      synthetic: boolean;
      adapter: DatasetAdapterInfo;
    }>;
  };
  modalities: string[];
  series_viewer: boolean;
  supported_views: string[];
  sample_case: SampleCaseInfo | null;
  explorations: {
    sample_scan_label: string | null;
    sample_scan_url: string | null;
    sample_scan_hint: string | null;
    compare_label: string | null;
    compare_url: string | null;
    lesson_url: string;
    learn_url: string;
  };
  explanations: {
    available: boolean;
    models: number;
    entries: number;
    verified_entries?: number;
    labels: string[];
    planes: string[];
    example: {
      model_id: string;
      version: string;
      run_id: string | null;
      explain_id: string;
      case_id: string;
      exam_id: string;
      label: string;
      plane: string;
      prob: number | null;
      threshold: number | null;
      outcome: string | null;
      split: string | null;
    } | null;
    url: string;
    note: string;
  };
  tour?: {
    available: boolean;
    reason?: string;
    case_id?: string;
    exam_id?: string;
    dataset_id?: string;
    split?: string;
    plane?: string;
    second_plane?: string;
    model_id?: string;
    version?: string;
    run_id?: string;
    explain_id?: string;
    second_explain_id?: string | null;
    label?: string;
    retained_indices?: number[];
    second_retained_indices?: number[];
    start_slice?: number;
    start_model_slice?: number;
    second_start_slice?: number;
    second_start_model_slice?: number;
    planes_available?: string[];
    slices?: Record<string, number>;
    url?: string | null;
    note?: string;
  } | null;
  matched_comparison: {
    available: boolean;
    matched?: boolean;
    profile?: string;
    experiment_ids: string[];
    control_experiment_id?: string;
    experiment_experiment_id?: string;
    model_ids?: { mean: string; attention: string };
    seed?: number;
    split?: string;
    dataset_id?: string;
    dataset_version?: string;
    synthetic?: boolean;
    labels?: string[];
    primary_label?: string | null;
    n_eval_exams?: number | null;
    url: string | null;
    disagreement_url?: string;
    note?: string;
    reason?: string;
    validation_reasons?: string[];
    validation_checks?: string[];
  };
  disagreement_example?: {
    available: boolean;
    experiment_ids: string[];
    label?: string;
    split?: string;
    dataset_id?: string;
    n_disagreements?: number;
    n_common_exams?: number;
    exam_id?: string;
    url: string | null;
    note?: string;
  };
  radiographs: { available: boolean; public_studies: number; public_demo: boolean; note: string };
  authentic_images: { available: boolean; cleared: number; note: string };
  lessons: {
    available: boolean;
    count: number;
    items: Array<{ id: string; title: string; url: string; minutes: number }>;
    url: string;
    note: string;
  };
  adapter: DatasetAdapterInfo | null;
}

export interface ComparisonPlanResponse {
  experiment_ids: string[];
  split: string | null;
  dataset: { id: string | null; version: string | null; synthetic: boolean; splits: Record<string, number> | null };
  task: { id: string; target: string; labels: string[] };
  primary_outcome: {
    label: string;
    metric: string;
    target: string;
    contrast: string;
    intent: string;
    auroc_attention: number | null;
    auroc_mean: number | null;
    observed_difference: number | null;
    ci: [number, number] | null;
    ci_unit: string;
    n_common_exams: number | null;
    n_boot: number | null;
    n_boot_valid: number | null;
    bootstrap_seed: number | null;
    p_value: number | null;
    p_value_note: string;
  } | null;
  secondary_outcomes: Array<{ label?: string; metric: string; intent: string }>;
  matched: boolean;
  matched_pair: {
    control_experiment_id: string | null;
    experiment_experiment_id: string | null;
    control_label: string;
    experiment_label: string;
  };
  matched_reasons: string[];
  fixed_factors: Array<{ factor: string; control: unknown; experiment: unknown; same: boolean }>;
  changed_factors: Array<{ factor: string; control: string; experiment: string }>;
  tuned_hyperparameters: string;
  prospective_registration: boolean;
  plan_note: string;
  cannot_establish: string[];
  seed_note: string;
  evaluation: { n_common_exams: number | null; warnings: string[] };
  limitations: string[];
  data_disclaimer: string;
}

export interface DisagreementResponse {
  found: boolean;
  label: string;
  split: string;
  rule: string;
  n_common_exams: number;
  n_disagreements: number;
  experiments: Array<{ id: string; name: string | null; model_id: string | null; version: string | null }>;
  labels: string[];
  synthetic: boolean;
  label_source: string;
  teaching_note: string;
  disclaimer: string;
  note?: string;
  exam_id?: string;
  probs?: [number, number];
  thresholds?: [number, number];
  predictions?: [boolean, boolean];
  y_true?: number;
  correct?: [boolean, boolean];
  case_id?: string;
  workspace_url?: string;
}

export interface RadiographImage {
  index: number;
  label: string;
  url: string;
  width: number | null;
  height: number | null;
  format: string;
  bytes: number;
  note: string;
}

export interface ResearchCaseImagesResponse {
  case_id: string;
  exam_id: string;
  dataset_id: string;
  split: string;
  modality: string;
  target_level: string;
  viewer: "radiograph";
  region: string | null;
  n_images: number;
  images: RadiographImage[];
  labels: Record<string, number> | null;
  synthetic: boolean;
  public_demo: boolean;
  plane_controls: boolean;
  note: string;
  disclaimer: string;
}
