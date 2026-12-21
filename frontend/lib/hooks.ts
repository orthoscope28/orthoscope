"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiFetch } from "@/lib/api";

export interface UseApiState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  reload: () => void;
}

/**
 * Fetch JSON from the research API with loading/error states.
 * Passing `null` as path disables the request (useful for dependent queries).
 * Re-fetches automatically when the research token changes.
 */
export function useApi<T>(path: string | null): UseApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(path));
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    const onChange = () => setNonce((n) => n + 1);
    window.addEventListener("orthoscope-token-change", onChange);
    return () => window.removeEventListener("orthoscope-token-change", onChange);
  }, []);

  useEffect(() => {
    if (!path) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    setData(null); // never show a previous resource while a new one loads
    apiFetch<T>(path)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const apiErr = err instanceof ApiError ? err : new ApiError(0, "unknown_error", err instanceof Error ? err.message : "Unexpected error");
        setError(apiErr);
        setData(null);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, nonce]);

  return { data, error, loading, reload };
}

export interface UseApiListState<T> {
  data: Array<T | null>;
  error: ApiError | null;
  loading: boolean;
  reload: () => void;
}

/**
 * Fetch several JSON resources in parallel (fixed list of paths).
 * Result indexes match the input paths; `null` paths resolve to `null` without a request.
 */
export function useApiList<T>(paths: Array<string | null>): UseApiListState<T> {
  const [data, setData] = useState<Array<T | null>>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(paths.some((p) => Boolean(p)));
  const [nonce, setNonce] = useState(0);
  const key = JSON.stringify(paths);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    const onChange = () => setNonce((n) => n + 1);
    window.addEventListener("orthoscope-token-change", onChange);
    return () => window.removeEventListener("orthoscope-token-change", onChange);
  }, []);

  useEffect(() => {
    const current = JSON.parse(key) as Array<string | null>;
    if (current.length === 0 || current.every((p) => !p)) {
      setData(current.map(() => null));
      setError(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    setData([]);
    Promise.all(
      current.map(async (p, i) => {
        if (!p) return { index: i, value: null as T | null, error: null as ApiError | null };
        try {
          const value = await apiFetch<T>(p);
          return { index: i, value, error: null as ApiError | null };
        } catch (err: unknown) {
          const apiErr = err instanceof ApiError ? err : new ApiError(0, "unknown_error", err instanceof Error ? err.message : "Unexpected error");
          return { index: i, value: null as T | null, error: apiErr };
        }
      }),
    ).then((results) => {
      if (!active) return;
      const out: Array<T | null> = current.map(() => null);
      let firstError: ApiError | null = null;
      for (const r of results) {
        out[r.index] = r.value;
        if (r.error && !firstError) firstError = r.error;
      }
      setData(out);
      setError(firstError);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [key, nonce]);

  return { data, error, loading, reload };
}

/** Track one page_view analytics event per mount (aggregate counter only, no identifiers). */
export function usePageView(surface: string): void {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void import("@/lib/analytics").then((m) => m.track("page_view", surface as never));
  }, [surface]);
}
