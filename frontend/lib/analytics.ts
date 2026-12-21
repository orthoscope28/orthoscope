/**
 * Privacy-conscious aggregate analytics. Events carry no identifiers, cookies
 * or IP-derived data; the backend only increments counters and never stores
 * personal or medical information.
 */
export type AnalyticsEvent = "page_view" | "docs_view" | "workspace_interaction" | "demo_interaction" | "download";
export type AnalyticsSurface = "overview" | "workspace" | "experiments" | "compare" | "datasets" | "validation" | "docs" | "about" | "download";

export function track(event: AnalyticsEvent, surface: AnalyticsSurface, meta?: Record<string, string | number | boolean>): void {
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
    void fetch("/api/analytics/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, surface, meta: cleanMeta }),
      keepalive: true,
    }).catch(() => {
      /* analytics must never break the UI */
    });
  } catch {
    /* ignore */
  }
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
