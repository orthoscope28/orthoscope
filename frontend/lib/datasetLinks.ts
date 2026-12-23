/**
 * Shared-link helpers for /datasets?dataset=<id>.
 *
 * One rule for every entry point:
 * - an installed, available dataset opens in the installed tab;
 * - any other id known to the registry (for example a dataset whose adapter is
 *   implemented but whose files are not installed) opens that registry entry;
 * - an unknown id is ignored and removed from the address bar.
 */

export type DatasetTab = "installed" | "registry";

export interface DatasetLinkResolution {
  tab: DatasetTab;
  installedId: string | null;
  registryId: string | null;
  known: boolean;
}

export function readDatasetParam(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return new URLSearchParams(window.location.search).get("dataset");
  } catch {
    return null;
  }
}

/** Set `?dataset=<id>` (or remove it when id is null) in place. Returns true when the URL changed. */
export function writeDatasetParam(id: string | null): boolean {
  if (typeof window === "undefined") return false;
  try {
    const url = new URL(window.location.href);
    const current = url.searchParams.get("dataset");
    if (id === current) return false;
    if (id === null) url.searchParams.delete("dataset");
    else url.searchParams.set("dataset", id);
    window.history.replaceState(null, "", url.toString());
    return true;
  } catch {
    return false;
  }
}

export function resolveDatasetLink(param: string | null, installedAvailableIds: string[], registryIds: string[]): DatasetLinkResolution {
  if (param && installedAvailableIds.includes(param)) {
    return { tab: "installed", installedId: param, registryId: null, known: true };
  }
  if (param && registryIds.includes(param)) {
    return { tab: "registry", installedId: null, registryId: param, known: true };
  }
  return { tab: "installed", installedId: null, registryId: null, known: false };
}
