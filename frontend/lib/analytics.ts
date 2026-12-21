/**
 * Privacy-conscious aggregate analytics. Events carry an anonymous,
 * per-tab session id (kept in sessionStorage, never linked to a person) and a
 * random event id for server-side deduplication. No cookies, IP-derived data,
 * fingerprints or medical information are sent.
 */
export type AnalyticsEvent =
  | "page_view"
  | "docs_view"
  | "workspace_interaction"
  | "demo_interaction"
  | "download"
  | "anatomy_view"
  | "dataset_view"
  | "model_view"
  | "feedback_submit"
  | "demo_step"
  | "demo_completed"
  | "experiment_view"
  | "glossary_view";

export type AnalyticsSurface =
  | "overview"
  | "workspace"
  | "experiments"
  | "compare"
  | "datasets"
  | "validation"
  | "docs"
  | "about"
  | "download"
  | "anatomy"
  | "registry"
  | "feedback"
  | "glossary"
  | "admin";

const SESSION_KEY = "orthoscope-analytics-session";
const CAMPAIGN_KEY = "orthoscope-analytics-campaign";
const SESSION_TS_KEY = "orthoscope-analytics-session-start";

function randomId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID().replace(/-/g, "").slice(0, 24);
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    /* fall through */
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

/** Anonymous per-tab session id. Cleared when the tab closes. */
export function getSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    let sid = window.sessionStorage.getItem(SESSION_KEY);
    if (!sid) {
      sid = randomId();
      window.sessionStorage.setItem(SESSION_KEY, sid);
      window.sessionStorage.setItem(SESSION_TS_KEY, String(Date.now()));
    }
    return sid;
  } catch {
    return null;
  }
}

/** Optional campaign tag from `?ref=` or `?utm_source=`; kept for this tab only. */
function getCampaign(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const existing = window.sessionStorage.getItem(CAMPAIGN_KEY);
    if (existing) return existing;
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get("ref") || params.get("utm_source") || "").trim().toLowerCase();
    if (!raw) return undefined;
    const clean = raw.replace(/[^a-z0-9_.-]/g, "-").slice(0, 40);
    if (clean) window.sessionStorage.setItem(CAMPAIGN_KEY, clean);
    return clean || undefined;
  } catch {
    return undefined;
  }
}

export interface TrackExtra {
  path?: string;
  region?: string;
  dataset_id?: string;
  engaged?: boolean;
  duration_ms?: number;
}

function currentPath(): string {
  if (typeof window === "undefined") return "/";
  try {
    return window.location.pathname.slice(0, 180) || "/";
  } catch {
    return "/";
  }
}

function send(event: AnalyticsEvent, surface: AnalyticsSurface, meta?: Record<string, string | number | boolean>, extra?: TrackExtra): void {
  if (typeof window === "undefined") return;
  try {
    // Keep meta flat, short and free of identifiers.
    const cleanMeta: Record<string, string | number | boolean> = {};
    if (meta) {
      for (const [k, v] of Object.entries(meta).slice(0, 8)) {
        if (typeof v === "string") cleanMeta[k] = v.slice(0, 80);
        else if (typeof v === "number" || typeof v === "boolean") cleanMeta[k] = v;
      }
    }
    const payload: Record<string, unknown> = {
      event,
      surface,
      meta: cleanMeta,
      session_id: getSessionId(),
      event_id: randomId(),
      path: (extra?.path ?? currentPath()).slice(0, 180),
      campaign: getCampaign() ?? null,
    };
    if (extra?.region) payload.region = extra.region.slice(0, 60);
    if (extra?.dataset_id) payload.dataset_id = extra.dataset_id.slice(0, 60);
    if (typeof extra?.engaged === "boolean") payload.engaged = extra.engaged;
    if (typeof extra?.duration_ms === "number") payload.duration_ms = Math.max(0, Math.min(86_400_000, Math.round(extra.duration_ms)));
    void fetch("/api/analytics/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      /* analytics must never break the UI */
    });
  } catch {
    /* ignore */
  }
}

export function track(event: AnalyticsEvent, surface: AnalyticsSurface, meta?: Record<string, string | number | boolean>, extra?: TrackExtra): void {
  send(event, surface, meta, extra);
}

/** Trailing throttle for high-frequency interactions (e.g. slice scrolling). */
export function createThrottledTracker(event: AnalyticsEvent, surface: AnalyticsSurface, intervalMs = 3000): (meta?: Record<string, string | number | boolean>) => void {
  let last = 0;
  let pending: Record<string, string | number | boolean> | undefined;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (pending !== undefined) {
      const meta = pending;
      pending = undefined;
      track(event, surface, meta);
    }
  };
  return (meta) => {
    const now = Date.now();
    if (now - last >= intervalMs) {
      last = now;
      track(event, surface, meta);
    } else {
      pending = meta;
      if (!timer) {
        timer = setTimeout(() => {
          timer = null;
          last = Date.now();
          flush();
        }, intervalMs - (now - last));
      }
    }
  };
}
