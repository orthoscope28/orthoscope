/**
 * Link anatomy registry rows to verified atlas entries and rank search results.
 *
 * Ported from the supplied atlas-links module. Matching a school anatomy label to
 * a study does not change what that study shows: entries only list the structures
 * actually visible in their source. A query for the thumb never returns the index
 * finger, and the region filter is applied before ranking.
 */
import type { AtlasKind } from "@/lib/atlas";

export interface AtlasLinkEntry {
  id: string;
  title: string;
  kind: AtlasKind;
  structures: string[];
}

export interface AtlasLinkableRow {
  id: string;
  name: string;
  latin_name?: string | null;
  aliases?: string[] | null;
  region?: string | null;
}

export interface AtlasLink {
  label: string;
  href: string;
  kind: AtlasKind;
  kindText: string;
  studyId: string;
  title: string;
}

export function normalizeLabel(value: unknown): string {
  return String(value ?? "")
    .replaceAll("_", " ")
    .trim()
    .toLowerCase();
}

const FINGER_DIGITS: Record<string, "index" | "middle" | "ring" | "little"> = {
  index: "index",
  pointer: "index",
  middle: "middle",
  ring: "ring",
  little: "little",
  pinky: "little",
};

/** Map a finger word or "<digit> finger" query to its atlas study id. */
export function digit(query: unknown): "index" | "middle" | "ring" | "little" | null {
  const key = normalizeLabel(query).replace(/ fingers?$/, "");
  return Object.prototype.hasOwnProperty.call(FINGER_DIGITS, key) ? FINGER_DIGITS[key] : null;
}

const GENERIC_FINGER_QUERIES = new Set(["finger", "fingers", "finger bones", "finger joints", "digits", "phalanges"]);

function targetStructureId(query: string): string | null {
  const q = normalizeLabel(query);
  if (digit(q) || GENERIC_FINGER_QUERIES.has(q)) return "hand_phalanges";
  return null;
}

/** Score one row for a query (0 means no match). Exported for tests. */
export function scoreStructure(row: AtlasLinkableRow, query: string): number {
  const q = normalizeLabel(query);
  const target = targetStructureId(q);
  const fields = [row.id, row.name, row.latin_name ?? "", ...(row.aliases ?? [])].map(normalizeLabel);
  if (row.id === target) return 6;
  if (!q) return 1;
  let score = 0;
  if (fields.slice(0, 2).includes(q)) score = 5;
  else if (fields.includes(q)) score = 4;
  else if (fields.some((x) => x.startsWith(q))) score = 3;
  else if (fields.some((x) => x.includes(q))) score = 2;
  // A generic finger query must not drift to the ulna ("little-finger side") via a substring match.
  if (score > 0 && target === "hand_phalanges" && GENERIC_FINGER_QUERIES.has(q) && row.id !== target && score < 4) return 0;
  return score;
}

export function regionFiltered<T extends AtlasLinkableRow>(rows: T[], regionFilter: string): T[] {
  return regionFilter === "all" ? rows : rows.filter((r) => r.region === regionFilter);
}

/**
 * Rank rows for a query after applying the region filter. Matches are sorted by
 * score (stable for ties). The current selection is kept only if it still
 * matches; otherwise the best match is preferred. No matches means no selection.
 */
export function chooseStructure<T extends AtlasLinkableRow>(
  rows: T[],
  query: string,
  currentId: string | null,
  regionFilter = "all",
): { matches: T[]; selected: T | null } {
  const scoped = regionFiltered(rows, regionFilter);
  const scored = scoped
    .map((row, index) => ({ row, index, score: scoreStructure(row, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const matches = scored.map((entry) => entry.row);
  const selected = matches.find((row) => row.id === currentId) ?? matches[0] ?? null;
  return { matches, selected };
}

const GENERIC_FINGER_LINK_QUERIES = new Set(["finger", "fingers", "finger bones", "finger joints", "digits", "phalanges", "hand phalanges", "finger phalanges"]);

export function linksFor(
  structureId: string,
  query: string,
  entries: readonly AtlasLinkEntry[],
  base = "/atlas/",
): AtlasLink[] {
  const q = normalizeLabel(query);
  let specific: string | null = null;
  if (structureId === "hand_phalanges" && q) {
    specific = digit(q);
    // A non-finger query such as "thumb" must not fall back to showing index or other finger models.
    if (!specific && !GENERIC_FINGER_LINK_QUERIES.has(q)) return [];
  }
  return entries
    .filter((entry) => entry.structures.includes(structureId) && (!specific || specific === entry.id))
    .map((entry) => ({
      label: (entry.kind === "ct" ? "Open CT · " : "Open bone model · ") + entry.title,
      href: `${base}?study=${encodeURIComponent(entry.id)}`,
      kind: entry.kind,
      kindText: entry.kind === "ct" ? "CT slices" : "Bone model",
      studyId: entry.id,
      title: entry.title,
    }));
}

/** Entries that include this structure, regardless of the current query. */
export function atlasEntriesForStructure(structureId: string, entries: readonly AtlasLinkEntry[]): AtlasLinkEntry[] {
  return entries.filter((entry) => entry.structures.includes(structureId));
}
