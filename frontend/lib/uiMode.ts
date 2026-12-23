"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Two interface modes:
 *  - "explore": plain wording, guided explanations, simplified panels (default).
 *  - "research": all technical details visible (dataset ids, preprocessing, model
 *    inputs, explanations, provenance).
 * Switching mode never changes the selected case, slice, plane or view.
 */
export type UiMode = "explore" | "research";

export const UI_MODE_KEY = "orthoscope-ui-mode";
const MODE_EVENT = "orthoscope-mode-change";

export function readUiMode(): UiMode {
  if (typeof window === "undefined") return "explore";
  try {
    return window.localStorage.getItem(UI_MODE_KEY) === "research" ? "research" : "explore";
  } catch {
    return "explore";
  }
}

export function writeUiMode(mode: UiMode): void {
  try {
    window.localStorage.setItem(UI_MODE_KEY, mode);
  } catch {
    /* storage unavailable: the in-memory state still switches for this page view */
  }
  try {
    window.dispatchEvent(new CustomEvent(MODE_EVENT, { detail: mode }));
  } catch {
    /* ignore */
  }
}

/** Read and update the mode. Syncs across toggle buttons and browser tabs. */
export function useUiMode(): [UiMode, (mode: UiMode) => void] {
  const [mode, setMode] = useState<UiMode>("explore");

  useEffect(() => {
    setMode(readUiMode());
    const sync = () => setMode(readUiMode());
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail === "explore" || detail === "research") setMode(detail);
      else sync();
    };
    window.addEventListener(MODE_EVENT, onCustom);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(MODE_EVENT, onCustom);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = useCallback((next: UiMode) => {
    writeUiMode(next);
    setMode(next);
  }, []);

  return [mode, update];
}
