export const LABELS = ["abnormal", "acl", "meniscus"] as const;
export type LabelName = (typeof LABELS)[number];

export const PLANES = ["axial", "coronal", "sagittal"] as const;
export type PlaneName = (typeof PLANES)[number];

export const LABEL_DISPLAY: Record<string, string> = {
  abnormal: "Abnormality",
  acl: "ACL tear",
  meniscus: "Meniscal tear",
};

export const PLANE_DISPLAY: Record<string, string> = {
  axial: "Axial",
  coronal: "Coronal",
  sagittal: "Sagittal",
};

export function labelName(label: string): string {
  return LABEL_DISPLAY[label] ?? label.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function planeName(plane: string): string {
  return PLANE_DISPLAY[plane] ?? plane.charAt(0).toUpperCase() + plane.slice(1);
}

/** Categorical series colors that work in light and dark themes. */
export const SERIES_COLORS = ["#2563eb", "#0d9488", "#d97706", "#7c3aed", "#db2777", "#0284c7", "#65a30d", "#dc2626"];

export const LABEL_COLORS: Record<string, string> = {
  abnormal: "#2563eb",
  acl: "#0d9488",
  meniscus: "#d97706",
};

export const DISCLAIMER =
  "For research and educational purposes only. This experimental platform is not intended for medical diagnosis, clinical decision-making, or treatment recommendations.";
