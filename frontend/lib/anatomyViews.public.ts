/**
 * Public-build variant of the anatomy example-view helper.
 *
 * The default public static build has no atlas, so this helper reports only the
 * synthetic knee MRI example cases or "Reference only". `next.config.ts` aliases
 * `@/lib/anatomyViews` to this file when the owner-preview atlas switch is off.
 * Public reference images are merged separately in the Anatomy page from
 * `lib/referenceImages.ts`. The owner-preview and full builds use the real
 * `lib/anatomyViews.ts`.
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
  _entries: readonly AtlasLinkEntry[],
): StructureViews<T> {
  const simulatedMri = [...(structure.example_cases ?? [])];
  const labels = simulatedMri.length > 0 ? ["Simulated MRI"] : ["Reference only"];
  return {
    atlas: [],
    simulatedMri,
    labels,
    hasView: simulatedMri.length > 0,
    summary: labels.join(" · "),
  };
}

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
