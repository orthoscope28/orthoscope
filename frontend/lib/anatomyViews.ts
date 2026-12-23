/**
 * Which viewable examples exist for one anatomy structure.
 *
 * Labels stay separate and literal: "CT slices" (public reference volume),
 * "Bone model" (shape cross-sections), "Simulated MRI" (synthetic knee cases),
 * or "Reference only" when this deployment has no view for the structure.
 */
import type { AtlasLinkEntry } from "@/lib/atlasLinks";

export interface StructureExampleSource {
  dataset_id?: string;
  case_id: string;
  exam_id?: string;
  split?: string;
  label?: string | null;
  synthetic?: boolean;
}

export interface StructureViewSource {
  id: string;
  example_cases?: StructureExampleSource[] | null;
}

export interface StructureViews<T extends StructureExampleSource = StructureExampleSource> {
  atlas: AtlasLinkEntry[];
  simulatedMri: T[];
  labels: string[];
  hasView: boolean;
  summary: string;
}

export function viewsForStructure<T extends StructureExampleSource>(
  structure: StructureViewSource & { example_cases?: T[] | null },
  entries: readonly AtlasLinkEntry[],
): StructureViews<T> {
  const atlas = entries.filter((entry) => entry.structures.includes(structure.id));
  const simulatedMri = [...(structure.example_cases ?? [])];
  const labels: string[] = [];
  if (atlas.some((entry) => entry.kind === "ct")) labels.push("CT slices");
  if (atlas.some((entry) => entry.kind === "mesh")) labels.push("Bone model");
  if (simulatedMri.length > 0) labels.push("Simulated MRI");
  const hasView = labels.length > 0;
  if (!hasView) labels.push("Reference only");
  return { atlas, simulatedMri, labels, hasView, summary: labels.join(" · ") };
}

/** Count structures that have at least one viewable example. */
export function countStructuresWithView<T extends StructureExampleSource>(
  structures: ReadonlyArray<StructureViewSource & { example_cases?: T[] | null }>,
  entries: readonly AtlasLinkEntry[],
): number {
  let n = 0;
  for (const s of structures) {
    if (viewsForStructure(s, entries).hasView) n += 1;
  }
  return n;
}
