/**
 * Privacy-conscious aggregate analytics.
 *
 * Events carry an anonymous per-tab session id (kept in sessionStorage, never linked
 * to a person) and a random event id for server-side deduplication. No cookies,
 * IP-derived identifiers, fingerprints or medical information are sent. The client
 * adds only a coarse device category (mobile / tablet / desktop) from viewport width.
 *
 * The static public build sends events ONLY when NEXT_PUBLIC_ANALYTICS_ENDPOINT is
 * configured at build time (see docs/analytics-access.md). Without it, nothing is
 * sent. Automated browsers (navigator.webdriver) and opted-out browsers never send.
 */
import { analyticsEndpointUrl } from "@/lib/contact";
import { SITE_VERSION } from "@/lib/site";

export type AnalyticsEvent =
  | "page_view"
  | "docs_view"
  | "workspace_interaction"
  | "demo_interaction"
  | "download"
  | "anatomy_view"
  | "dataset_view"
  | "model_view"
  | "feedback_view"
  | "feedback_submit"
  | "experiment_view"
  | "glossary_view"
  | "image_rendered"
  | "view_changed"
  | "exercise_answered"
  | "lesson_viewed"
  | "lesson_completed"
  | "lesson_bookmarked"
  | "practice_answered"
  | "worksheet_printed"
  | "mode_changed"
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
  | "tour_completed"
  | "session_end"
  | "app_error"
  // OrthoScope 2.0 educational interactions (anonymous aggregate counts only).
  | "structure_selected"
  | "first_structure_identified"
  | "onboarding_started"
  | "onboarding_completed"
  | "daily_challenge_started"
  | "daily_challenge_completed"
  | "compare_preset_changed"
  | "usefulness_answered";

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
  | "reference"
  | "search"
  | "educators"
  | "atlas"
  | "explore";

const SESSION_KEY = "orthoscope-analytics-session";
const CAMPAIGN_KEY = "orthoscope-analytics-campaign";
const SESSION_TS_KEY = "orthoscope-analytics-session-start";
const OPTOUT_KEY = "orthoscope-analytics-optout";

let sessionInteracted = false;

/** True when this browser has been told not to send analytics events (owner console toggle or privacy control). */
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

/** True when this build can send events (full app with API, or static build with a configured collector). */
export function analyticsActive(): boolean {
  if (typeof window === "undefined") return false;
  if (!analyticsEndpointUrl()) return false;
  if (isAnalyticsOptedOut()) return false;
  try {
    const nav = window.navigator as Navigator & { webdriver?: boolean };
    if (nav.webdriver === true) return false;
  } catch {
    /* ignore */
  }
  return true;
}

function analyticsDisabled(): boolean {
  return !analyticsActive();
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

/**
 * Referral source for this tab: an explicit campaign tag from `?ref=` or
 * `?utm_source=`, otherwise a coarse category from the referring page type.
 * The full referrer URL and hostname are never stored or sent.
 */
function getCampaign(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const existing = window.sessionStorage.getItem(CAMPAIGN_KEY);
    if (existing) return existing;
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get("ref") || params.get("utm_source") || "").trim().toLowerCase();
    let value = raw ? raw.replace(/[^a-z0-9_.-]/g, "-").slice(0, 40) : "";
    if (!value) {
      let ref = "";
      try {
        ref = document.referrer || "";
      } catch {
        ref = "";
      }
      if (!ref) {
        value = "direct";
      } else {
        try {
          const refUrl = new URL(ref);
          const here = window.location.hostname;
          if (refUrl.hostname === here) value = "internal";
          else if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia|baidu|yandex)\./.test(refUrl.hostname)) value = "search";
          else if (/(^|\.)(twitter|x|facebook|instagram|linkedin|reddit|mastodon|bsky|tiktok|youtube)\./.test(refUrl.hostname)) value = "social";
          else value = "external";
        } catch {
          value = "external";
        }
      }
    }
    if (value) window.sessionStorage.setItem(CAMPAIGN_KEY, value);
    return value || undefined;
  } catch {
    return undefined;
  }
}

/** Coarse device category from viewport size only. Not a fingerprint. */
function deviceCategory(): "mobile" | "tablet" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  try {
    const w = window.innerWidth || 1280;
    if (w < 640) return "mobile";
    if (w < 1024) return "tablet";
    return "desktop";
  } catch {
    return "desktop";
  }
}

export interface TrackExtra {
  path?: string;
  region?: string;
  dataset_id?: string;
  engaged?: boolean;
  duration_ms?: number;
  /** Synthetic case identifier only (for example synthetic-mrnet-quick:test:151 or its exam number). Never patient data. */
  case_key?: string;
}

function currentPath(): string {
  if (typeof window === "undefined") return "/";
  try {
    return window.location.pathname.slice(0, 180) || "/";
  } catch {
    return "/";
  }
}

const CASE_KEY_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

function send(event: AnalyticsEvent, surface: AnalyticsSurface, meta?: Record<string, string | number | boolean>, extra?: TrackExtra): void {
  if (analyticsDisabled()) return;
  const url = analyticsEndpointUrl();
  if (!url) return;
  if (event !== "page_view" && event !== "session_end" && event !== "app_error") sessionInteracted = true;
  try {
    // Keep meta flat, short and free of identifiers.
    const privateKeys = new Set(["answer", "answer_id", "answer_index", "case_id", "case", "case_key", "exam_id", "query", "referrer", "ip", "token", "email"]);
    const cleanMeta: Record<string, string | number | boolean> = { v: SITE_VERSION };
    if (meta) {
      for (const [k, v] of Object.entries(meta).slice(0, 7)) {
        const lower = k.toLowerCase();
        if (privateKeys.has(lower) || lower === "v") continue;
        // Keep only a boolean correctness flag for aggregate quiz accuracy; never answer text.
        if (lower === "correct") {
          if (typeof v === "boolean") cleanMeta.correct = v;
          continue;
        }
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
      device: deviceCategory(),
    };
    if (extra?.region) payload.region = extra.region.slice(0, 60);
    if (extra?.dataset_id) payload.dataset_id = extra.dataset_id.slice(0, 60);
    if (extra?.case_key && CASE_KEY_RE.test(extra.case_key)) payload.case_key = extra.case_key;
    if (typeof extra?.engaged === "boolean") payload.engaged = extra.engaged;
    if (typeof extra?.duration_ms === "number") payload.duration_ms = Math.max(0, Math.min(86_400_000, Math.round(extra.duration_ms)));
    void fetch(url, {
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

/** Send an engaged-session summary once when the page is hidden or unloaded. No page content is included. */
export function trackSessionEnd(surface: AnalyticsSurface, startedAt: number): void {
  if (analyticsDisabled()) return;
  const duration = Math.max(0, Date.now() - startedAt);
  send("session_end", surface, { interacted: sessionInteracted }, { engaged: sessionInteracted && duration >= 10_000, duration_ms: duration });
}

/** Send a privacy-safe application error notice (error family only, never the message or stack). */
export function trackAppError(surface: AnalyticsSurface, kind: "script_error" | "unhandled_rejection" | "chunk_load" | "offline"): void {
  send("app_error", surface, { kind });
}
