/**
 * Typed read-only provider for the static educational build.
 *
 * The Python export writes a small versioned manifest and hashed JSON assets under
 * `/education-data/`. This provider answers the same `/api/...` read paths that the
 * existing UI components use, so the full app and the static edition share one UI.
 * There is no network call to localhost, a development VM, a Python API or a database.
 */
import { ApiError } from "@/lib/api";
import type { ExplanationsResponse, ResearchCase, ResearchCasesResponse } from "@/lib/api";

const PREFIX = "/education-data";

export interface StaticFileRef {
  path: string;
  sha256: string;
  bytes: number;
}

export interface EducationManifest {
  schema: string;
  manifest_version: number;
  generated_at: string;
  profile: Record<string, unknown>;
  provenance: Record<string, unknown>;
  limitations: string[];
  lesson: { id: string; title: string; note?: string } | null;
  files: StaticFileRef[];
  content: {
    health: string;
    capabilities: string;
    datasets: string;
    models: string;
    anatomy: string | null;
    cases: string;
    explanations: Record<string, string>;
    comparison: {
      experiment_ids: string[];
      plan: string;
      comparison: string;
      disagreement: string | null;
      disagreement_label: string | null;
      experiments: string;
    } | null;
    slices: Record<string, Record<string, Record<string, string>>>;
    model_inputs: Record<string, Record<string, Record<string, string>>>;
    explanation_inputs: Record<string, Record<string, string>>;
    overlays: Record<string, Record<string, string>>;
  };
  size_report?: Record<string, unknown>;
}

let manifestPromise: Promise<EducationManifest> | null = null;
const assetCache = new Map<string, Promise<unknown>>();

async function fetchManifest(): Promise<EducationManifest> {
  if (!manifestPromise) {
    manifestPromise = (async () => {
      let res: Response;
      try {
        // Always revalidate the manifest: a cached copy can point at hashed assets
        // from an older deployment and fail with education_asset_missing.
        res = await fetch(`${PREFIX}/manifest.json`, { cache: "no-store" });
      } catch {
        throw new ApiError(0, "education_manifest_missing", "The educational dataset could not be loaded. Build it with scripts/build_static_education.py.");
      }
      if (!res.ok) {
        throw new ApiError(404, "education_manifest_missing", "The educational dataset is not installed in this build.");
      }
      let manifest: EducationManifest;
      try {
        manifest = (await res.json()) as EducationManifest;
      } catch {
        throw new ApiError(500, "education_manifest_invalid", "The educational dataset manifest is not valid JSON.");
      }
      if (!manifest || manifest.schema !== "orthoscope-education-manifest/1" || manifest.manifest_version !== 1) {
        throw new ApiError(500, "education_manifest_invalid", "The educational dataset manifest has an unsupported format.");
      }
      return manifest;
    })().catch((err) => {
      // Never cache a rejected manifest request: the Retry action must issue a new request.
      manifestPromise = null;
      throw err;
    });
  }
  return manifestPromise;
}

async function loadAsset<T>(manifest: EducationManifest, ref: string | null | undefined): Promise<T> {
  if (!ref) throw new ApiError(404, "static_unavailable", "This item is not included in the educational edition.");
  const entry = manifest.files.find((f) => f.path === ref);
  if (!entry) throw new ApiError(500, "education_asset_unlisted", "The educational asset is not listed in the manifest.");
  let pending = assetCache.get(ref);
  if (!pending) {
    const request = (async () => {
      let res: Response;
      try {
        res = await fetch(`${PREFIX}/${ref}`, { cache: "force-cache" });
      } catch {
        throw new ApiError(0, "education_asset_unavailable", "An educational asset could not be loaded. Check your connection and try again.");
      }
      if (!res.ok) throw new ApiError(404, "education_asset_missing", "An educational asset could not be loaded. Try again or rebuild the static edition.");
      let buf: ArrayBuffer;
      try {
        buf = await res.arrayBuffer();
      } catch {
        throw new ApiError(0, "education_asset_unavailable", "An educational asset could not be loaded. Check your connection and try again.");
      }
      if (buf.byteLength !== entry.bytes) {
        throw new ApiError(502, "education_asset_corrupt", "An educational asset has an unexpected size. Rebuild the static edition.");
      }
      // Verify content hashes when SubtleCrypto is available (HTTPS or localhost).
      try {
        if (typeof crypto !== "undefined" && crypto.subtle) {
          const digest = await crypto.subtle.digest("SHA-256", buf);
          const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
          if (hex !== entry.sha256) throw new ApiError(502, "education_asset_corrupt", "An educational asset failed its integrity check. Rebuild the static edition.");
        }
      } catch (err) {
        if (err instanceof ApiError) throw err;
        /* SubtleCrypto unavailable: manifest hashes were verified by the build script. */
      }
      try {
        return JSON.parse(new TextDecoder().decode(buf));
      } catch {
        throw new ApiError(500, "education_asset_invalid", "An educational asset is not valid JSON.");
      }
    })();
    pending = request.catch((err) => {
      // Evict failed requests (network, missing, corrupt) so Retry really refetches.
      if (assetCache.get(ref) === pending) assetCache.delete(ref);
      throw err instanceof ApiError ? err : new ApiError(0, "education_asset_unavailable", "An educational asset could not be loaded. Check your connection and try again.");
    });
    assetCache.set(ref, pending);
  }
  return pending as Promise<T>;
}

function firstKeyFor(mapping: Record<string, unknown>, modelId: string, version: string | null): string | null {
  if (version) return mapping[`${modelId}@${version}`] !== undefined ? `${modelId}@${version}` : null;
  const found = Object.keys(mapping).find((k) => k.startsWith(`${modelId}@`));
  return found ?? null;
}

function filterCases(all: ResearchCase[], params: URLSearchParams, datasetId: string): ResearchCasesResponse {
  const split = (params.get("split") || "").toLowerCase();
  const label = (params.get("label") || "").toLowerCase();
  const plane = (params.get("plane") || "").toLowerCase();
  const q = (params.get("q") || "").trim().toLowerCase();
  const limit = Math.max(1, Math.min(200, Number(params.get("limit") || 24) || 24));
  const offset = Math.max(0, Number(params.get("offset") || 0) || 0);
  const filtered = all.filter((c) => {
    if (c.dataset_id !== datasetId) return false;
    if (split && split !== "all" && c.split !== split) return false;
    if (label && label !== "all" && !(c.labels && c.labels[label] === 1)) return false;
    if (plane && plane !== "all" && !c.planes_available.includes(plane)) return false;
    if (q && !c.exam_id.toLowerCase().includes(q) && !c.case_id.toLowerCase().includes(q)) return false;
    return true;
  });
  return {
    dataset_id: datasetId,
    synthetic: true,
    public_demo: true,
    total: filtered.length,
    limit,
    offset,
    access_note: "Static educational edition: only the exported synthetic cases are listed.",
    cases: filtered.slice(offset, offset + limit),
  } as ResearchCasesResponse;
}

function filterGallery(gallery: ExplanationsResponse, params: URLSearchParams): ExplanationsResponse {
  const split = params.get("split");
  const label = params.get("label");
  const caseId = params.get("case_id");
  const plane = params.get("plane");
  const examId = params.get("exam_id");
  const entries = (gallery.entries || []).filter((e) => {
    if (split && e.split !== split) return false;
    if (label && e.label !== label) return false;
    if (caseId && e.case_id !== caseId) return false;
    if (plane && e.plane !== plane.toLowerCase()) return false;
    if (examId && e.exam_id !== examId) return false;
    return true;
  });
  return {
    ...gallery,
    split: split || gallery.split,
    total: entries.length,
    entries,
  };
}

/**
 * Resolve one read-only API path from the static assets. Throws ApiError with a
 * plain-language message for anything the educational edition does not include.
 */
export async function staticApiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (init.method && init.method.toUpperCase() !== "GET") {
    throw new ApiError(403, "static_read_only", "This is a read-only educational edition. Feedback, sign-in and analytics writes are disabled.");
  }
  try {
    return await staticApiFetchOnce<T>(path, init);
  } catch (err) {
    // A stale in-memory manifest can point at assets that no longer exist after a
    // deployment. Refresh the manifest once and retry the same read.
    if (err instanceof ApiError && (err.code === "education_asset_missing" || err.code === "education_asset_unlisted")) {
      manifestPromise = null;
      assetCache.clear();
      return await staticApiFetchOnce<T>(path, init);
    }
    throw err;
  }
}

async function staticApiFetchOnce<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = new URL(path, "https://education.local");
  const p = url.pathname;
  const params = url.searchParams;
  const manifest = await fetchManifest();
  const c = manifest.content;

  if (p === "/api/health") return (await loadAsset<T>(manifest, c.health)) as T;
  if (p === "/api/capabilities") return (await loadAsset<T>(manifest, c.capabilities)) as T;
  if (p === "/api/datasets") return (await loadAsset<T>(manifest, c.datasets)) as T;
  if (p === "/api/models") return (await loadAsset<T>(manifest, c.models)) as T;
  if (p === "/api/anatomy") {
    if (!c.anatomy) throw new ApiError(404, "static_unavailable", "The anatomy registry is not included in this edition.");
    return (await loadAsset<T>(manifest, c.anatomy)) as T;
  }
  if (p === "/api/research-cases") {
    const cases = await loadAsset<ResearchCase[]>(manifest, c.cases);
    const datasetId = params.get("dataset_id") || (cases[0]?.dataset_id ?? "synthetic-mrnet-quick");
    return filterCases(cases, params, datasetId) as T;
  }

  let m = /^\/api\/research-cases\/([^/]+)\/slices$/.exec(p);
  if (m) {
    const caseId = decodeURIComponent(m[1]);
    const plane = (params.get("plane") || "").toLowerCase();
    const view = (params.get("view") || "raw").toLowerCase();
    const ref = c.slices?.[caseId]?.[plane]?.[view];
    if (!ref) throw new ApiError(404, "static_unavailable", "This plane or view is not included for the exported cases.");
    return (await loadAsset<T>(manifest, ref)) as T;
  }

  m = /^\/api\/models\/([^/]+)\/input$/.exec(p);
  if (m) {
    const modelId = decodeURIComponent(m[1]);
    const caseId = params.get("case_id") || "";
    const plane = (params.get("plane") || "").toLowerCase();
    const key = firstKeyFor(c.model_inputs || {}, modelId, params.get("version"));
    const ref = key ? c.model_inputs[key]?.[caseId]?.[plane] : null;
    if (!ref) throw new ApiError(404, "static_unavailable", "This model input is not included for the exported cases.");
    return (await loadAsset<T>(manifest, ref)) as T;
  }

  m = /^\/api\/models\/([^/]+)\/explanations$/.exec(p);
  if (m) {
    const modelId = decodeURIComponent(m[1]);
    const key = firstKeyFor(c.explanations || {}, modelId, params.get("version"));
    if (!key) throw new ApiError(404, "not_found", "No explanation gallery is available for this model in the educational edition.");
    const gallery = await loadAsset<ExplanationsResponse>(manifest, c.explanations[key]);
    return filterGallery(gallery, params) as T;
  }

  m = /^\/api\/models\/([^/]+)\/explanations\/([^/]+)\/overlay$/.exec(p);
  if (m) {
    const modelId = decodeURIComponent(m[1]);
    const explainId = decodeURIComponent(m[2]);
    const key = firstKeyFor(c.overlays || {}, modelId, params.get("version"));
    const ref = key ? c.overlays[key]?.[explainId] : null;
    if (!ref) throw new ApiError(404, "not_found", "This verified overlay is not included in the educational edition.");
    return (await loadAsset<T>(manifest, ref)) as T;
  }

  m = /^\/api\/models\/([^/]+)\/explanations\/([^/]+)\/input$/.exec(p);
  if (m) {
    const modelId = decodeURIComponent(m[1]);
    const explainId = decodeURIComponent(m[2]);
    const key = firstKeyFor(c.explanation_inputs || {}, modelId, params.get("version"));
    const ref = key ? c.explanation_inputs[key]?.[explainId] : null;
    if (!ref) throw new ApiError(404, "not_found", "This model input is not included in the educational edition.");
    return (await loadAsset<T>(manifest, ref)) as T;
  }

  if (p === "/api/experiments" && c.comparison) {
    return (await loadAsset<T>(manifest, c.comparison.experiments)) as T;
  }
  if (p === "/api/comparison/plan" || p === "/api/comparison" || p === "/api/comparison/disagreement") {
    if (!c.comparison) throw new ApiError(404, "static_unavailable", "No precomputed comparison is included in this edition.");
    const ids = new Set((params.get("ids") || "").split(",").map((x) => x.trim()).filter(Boolean));
    const expected = new Set(c.comparison.experiment_ids);
    const samePair = ids.size === expected.size && [...ids].every((id) => expected.has(id));
    if (!samePair && ids.size > 0) {
      throw new ApiError(404, "static_unavailable", "The educational edition includes one precomputed matched comparison.");
    }
    if (p === "/api/comparison/plan") return (await loadAsset<T>(manifest, c.comparison.plan)) as T;
    if (p === "/api/comparison") return (await loadAsset<T>(manifest, c.comparison.comparison)) as T;
    const wantedLabel = params.get("label");
    if (c.comparison.disagreement && (!wantedLabel || wantedLabel === c.comparison.disagreement_label)) {
      const stored = await loadAsset<T>(manifest, c.comparison.disagreement);
      if (wantedLabel && c.comparison.disagreement_label && params.get("split") === null) return stored;
      return stored;
    }
    return {
      found: false,
      label: wantedLabel || "",
      split: "test",
      rule: "Only one precomputed example is included in the static educational edition.",
      n_common_exams: 0,
      n_disagreements: 0,
      experiments: [],
      labels: [],
      synthetic: true,
      label_source: "synthetic",
      teaching_note: "",
      disclaimer: "Synthetic fixture; education only.",
      note: "Choose the label included in the precomputed comparison to see an example.",
    } as T;
  }

  throw new ApiError(404, "static_unavailable", "This feature needs the full OrthoScope Research app with its local API. The static educational edition is read-only.");
}

