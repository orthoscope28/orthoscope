/**
 * Shared mappings for anatomy coverage and dataset integration statuses.
 * Literal Tailwind classes are listed here so the compiler keeps them.
 */

export const COVERAGE_ORDER = [
  "research_imaging",
  "model_available",
  "dataset_adapter_ready",
  "dataset_identified",
  "anatomy_reference_only",
];

const DOT: Record<string, string> = {
  research_imaging: "bg-teal",
  model_available: "bg-accent",
  dataset_adapter_ready: "bg-warn",
  dataset_identified: "bg-faint",
  anatomy_reference_only: "bg-muted",
};

const COLOR: Record<string, string> = {
  research_imaging: "var(--teal)",
  model_available: "var(--accent)",
  dataset_adapter_ready: "var(--warn)",
  dataset_identified: "var(--text-faint)",
  anatomy_reference_only: "var(--text-muted)",
};

const TEXT: Record<string, string> = {
  research_imaging: "text-teal",
  model_available: "text-accent",
  dataset_adapter_ready: "text-warn",
  dataset_identified: "text-faint",
  anatomy_reference_only: "text-muted",
};

export function coverageDotClass(status: string): string {
  return DOT[status] ?? "bg-muted";
}

export function coverageTextClass(status: string): string {
  return TEXT[status] ?? "text-muted";
}

/** CSS color variable for SVG markers. */
export function coverageColor(status: string): string {
  return COLOR[status] ?? "var(--text-muted)";
}

export const INTEGRATION_LABELS: Record<string, string> = {
  installed: "Installed locally",
  installed_synthetic_fixture: "Installed — synthetic fixture",
  adapter_implemented_data_not_installed: "Adapter implemented — data not installed",
  identified_integration_pending: "Identified — integration pending",
};

export function integrationLabel(status: string | undefined | null): string {
  if (!status) return "Unknown";
  return INTEGRATION_LABELS[status] ?? status.replace(/_/g, " ");
}

const INTEGRATION_TONE: Record<string, string> = {
  installed: "text-teal",
  installed_synthetic_fixture: "text-warn",
  adapter_implemented_data_not_installed: "text-accent",
  identified_integration_pending: "text-muted",
};

export function integrationTextClass(status: string | undefined | null): string {
  return INTEGRATION_TONE[status ?? ""] ?? "text-muted";
}

export const KIND_LABELS: Record<string, string> = {
  bone: "Bone",
  joint: "Joint",
  group: "Anatomical group",
  soft_tissue: "Soft tissue",
};

export function kindLabel(kind: string | undefined | null): string {
  if (!kind) return "Structure";
  return KIND_LABELS[kind] ?? kind.replace(/_/g, " ");
}

export function lateralityLabel(value: string | undefined | null): string | null {
  if (!value) return null;
  if (value === "paired") return "Paired (left and right)";
  if (value === "midline") return "Midline";
  return value;
}
