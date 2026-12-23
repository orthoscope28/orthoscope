"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { RefreshCw, WifiOff } from "lucide-react";
import { trackAppError, trackSessionEnd, type AnalyticsSurface } from "@/lib/analytics";

const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID || "";

function surfaceForPath(pathname: string): AnalyticsSurface {
  if (pathname === "/") return "overview";
  for (const key of ["workspace", "learn", "anatomy", "compare", "about", "feedback", "docs", "datasets", "experiments", "validation", "registry", "glossary", "admin", "atlas"]) {
    if (pathname === `/${key}` || pathname.startsWith(`/${key}/`)) return key as AnalyticsSurface;
  }
  return "overview";
}

/**
 * Reliability helpers shared by every page:
 *  - offline notice (pages already loaded keep working; new images need a connection),
 *  - new-version notice when /version.json differs from the build id baked into this bundle,
 *  - privacy-safe error notices (error family only, never messages, stacks or inputs),
 *  - engaged-session summary on page hide/unload.
 */
export function Reliability() {
  const pathname = usePathname() || "/";
  const surfaceRef = useRef<AnalyticsSurface>("overview");
  const startedRef = useRef<number>(Date.now());
  const sentEndRef = useRef(false);
  const [offline, setOffline] = useState(false);
  const [newVersion, setNewVersion] = useState(false);

  useEffect(() => {
    surfaceRef.current = surfaceForPath(pathname);
    startedRef.current = Date.now();
    sentEndRef.current = false;
  }, [pathname]);

  const checkVersion = useCallback(async () => {
    if (!BUILD_ID) return;
    try {
      const res = await fetch("/version.json", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { build_id?: unknown };
      if (typeof data.build_id === "string" && data.build_id && data.build_id !== BUILD_ID) setNewVersion(true);
    } catch {
      /* offline or missing file: ignore */
    }
  }, []);

  useEffect(() => {
    const updateOnline = () => setOffline(typeof navigator !== "undefined" && navigator.onLine === false);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  useEffect(() => {
    void checkVersion();
    const onVisible = () => {
      if (document.visibilityState === "visible") void checkVersion();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [checkVersion]);

  useEffect(() => {
    const sentKinds = new Set<string>();
    const report = (kind: "script_error" | "unhandled_rejection" | "chunk_load") => {
      if (sentKinds.has(kind)) return;
      sentKinds.add(kind);
      trackAppError(surfaceRef.current, kind);
    };
    const onError = (event: ErrorEvent) => {
      const text = `${event.message || ""} ${String(event.error?.name || "")}`.toLowerCase();
      report(/chunk|loading css|importing a module/i.test(text) ? "chunk_load" : "script_error");
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const text = String((event.reason && (event.reason.name || event.reason.message)) || "").toLowerCase();
      report(/chunk|dynamically imported module/i.test(text) ? "chunk_load" : "unhandled_rejection");
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  useEffect(() => {
    const finish = () => {
      if (sentEndRef.current) return;
      sentEndRef.current = true;
      trackSessionEnd(surfaceRef.current, startedRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") finish();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", finish);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", finish);
    };
  }, []);

  return (
    <>
      {offline && (
        <div role="status" className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-[12.5px] text-ink">
          <WifiOff size={14} className="shrink-0 text-warn" aria-hidden />
          <span>
            You are offline. Pages already loaded still work, but new images and lessons need a connection.
          </span>
        </div>
      )}
      {newVersion && (
        <div role="status" className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-teal/40 bg-teal-soft px-3 py-2 text-[12.5px] text-ink">
          <RefreshCw size={14} className="shrink-0 text-teal" aria-hidden />
          <span>A newer version of OrthoScope is available.</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-8 items-center rounded border border-teal px-2.5 text-[12px] font-medium text-ink hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            Reload to update
          </button>
        </div>
      )}
    </>
  );
}
