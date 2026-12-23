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
  | "experiment_view"
  | "glossary_view"
  | "image_rendered"
  | "view_changed"
  | "exercise_answered"
  | "lesson_viewed"
  | "lesson_completed"
  | "overlay_rendered"
  | "comparison_viewed"
  | "first_image_rendered"
  | "first_slice_changed"
  | "exercise_completed"
  | "verified_overlay_viewed"
  | "comparison_opened"
  | "tour_started"
  | "step_performed"
  | "step_skipped"
  | "tour_exited"
  | "tour_completed";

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
  | "admin"
  | "learn"
  | "atlas";

const SESSION_KEY = "orthoscope-analytics-session";
const CAMPAIGN_KEY = "orthoscope-analytics-campaign";
const SESSION_TS_KEY = "orthoscope-analytics-session-start";
const OPTOUT_KEY = "orthoscope-analytics-optout";

/** True when this browser has been told not to send analytics events (owner console toggle). */
export function isAnalyticsOptedOut(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(OPTOUT_KEY) === "1";
  } catch {
    return false;
  }
}

/** Store the per-browser analytics opt-out preference. No events are sent while it is on. */
export function setAnalyticsOptOut(on: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (on) window.localStorage.setItem(OPTOUT_KEY, "1");
    else window.localStorage.removeItem(OPTOUT_KEY);
  } catch {
    /* storage unavailable */
  }
}

/**
 * Automated browsers (navigator.webdriver) and opted-out browsers do not send events.
 * This keeps scripted tests and the owner's own visits out of the counts without
 * collecting any identifier: the check runs on the client before a session id exists.
 */
function analyticsDisabled(): boolean {
  if (typeof window === "undefined") return true;
  // The static educational build has no write service; it relies on Freebuff visit reporting instead.
  if (process.env.NEXT_PUBLIC_EDUCATION_STATIC === "1") return true;
  if (isAnalyticsOptedOut()) return true;
  try {
    const nav = window.navigator as Navigator & { webdriver?: boolean };
    if (nav.webdriver === true) return true;
  } catch {
    /* ignore */
  }
  return false;
}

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
  if (analyticsDisabled()) return;
  try {
    // Keep meta flat, short and free of identifiers.
    const privateKeys = new Set(["correct", "answer", "answer_id", "answer_index", "case_id", "case", "exam_id", "query", "referrer", "ip", "token", "email"]);
    const cleanMeta: Record<string, string | number | boolean> = {};
    if (meta) {
      for (const [k, v] of Object.entries(meta).slice(0, 8)) {
        if (privateKeys.has(k.toLowerCase())) continue;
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

/**
 * Send a funnel event at most once per browser tab/session. Used for first image,
 * first intentional slice change, exercise completed, verified overlay and
 * comparison opened. Falls back to an in-memory marker when storage is blocked.
 */
const onceMemory = new Set<string>();

export function trackOnce(key: string, event: AnalyticsEvent, surface: AnalyticsSurface, meta?: Record<string, string | number | boolean>, extra?: TrackExtra): void {
  if (analyticsDisabled()) return;
  const storageKey = `orthoscope-once-${key}`;
  try {
    if (window.sessionStorage.getItem(storageKey) === "1") return;
    window.sessionStorage.setItem(storageKey, "1");
  } catch {
    if (onceMemory.has(storageKey)) return;
    onceMemory.add(storageKey);
  }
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
