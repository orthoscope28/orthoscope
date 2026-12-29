"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { clsx } from "clsx";
import {
  ATLAS_MANIFEST_URL,
  atlasErrorMessage,
  atlasMainCaption,
  atlasPackUrl,
  atlasViewerKindLine,
  fetchAtlasManifest,
  loadAtlasVolume,
  moveCursor,
  planeLabelsFor,
  screenToVoxel,
  sliceHasSignal,
  type AtlasAxis,
  type AtlasCursor,
  type AtlasEntry,
  type AtlasManifest,
  type AtlasSliceLayout,
} from "@/lib/atlas";
import { clearAtlasCanvas, drawAtlasSlice } from "@/lib/atlasDraw";
import { track } from "@/lib/analytics";
import { isStaticEducation } from "@/lib/api";

type ManifestState =
  | { status: "loading"; entries: AtlasEntry[]; manifest: AtlasManifest | null; error: string }
  | { status: "ready"; entries: AtlasEntry[]; manifest: AtlasManifest; error: string }
  | { status: "error"; entries: AtlasEntry[]; manifest: null; error: string };

type LoadStatus = "idle" | "loading" | "ready" | "error";

const AXES: AtlasAxis[] = [0, 1, 2];

export function AtlasExplorer() {
  const staticMode = isStaticEducation();
  const [manifestState, setManifestState] = useState<ManifestState>({ status: "loading", entries: [], manifest: null, error: "" });
  const [manifestNonce, setManifestNonce] = useState(0);
  const [studyId, setStudyId] = useState<string | null>(null);
  const [invalidStudy, setInvalidStudy] = useState<string | null>(null);
  const [volume, setVolume] = useState<Uint8Array | null>(null);
  const [loadStatus, setLoadStatus] = useState<LoadStatus>("idle");
  const [loadError, setLoadError] = useState("");
  const [cursor, setCursor] = useState<AtlasCursor>([0, 0, 0]);
  const [axis, setAxis] = useState<AtlasAxis>(0);
  const [guides, setGuides] = useState(true);

  const serialRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const initializedRef = useRef<AtlasManifest | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const railCanvasRefs = useRef<Array<HTMLCanvasElement | null>>([null, null]);
  const layoutRef = useRef<AtlasSliceLayout | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const viewTrackedRef = useRef<Set<string>>(new Set());
  const sliceTrackedRef = useRef<Set<string>>(new Set());

  const entries = manifestState.entries;
  const manifest = manifestState.manifest;
  const activeEntry = studyId ? entries.find((e) => e.id === studyId) ?? null : null;
  const labels = activeEntry ? planeLabelsFor(activeEntry.kind) : planeLabelsFor("ct");
  const railAxes = useMemo<AtlasAxis[]>(() => AXES.filter((a) => a !== axis), [axis]);
  const ready = Boolean(activeEntry && volume && loadStatus === "ready");
  const ctVolumes = entries.filter((e) => e.kind === "ct").length;
  const boneModels = entries.filter((e) => e.kind === "mesh").length;

  const clearPanes = useCallback(() => {
    layoutRef.current = null;
    clearAtlasCanvas(mainCanvasRef.current);
    railCanvasRefs.current.forEach((c) => clearAtlasCanvas(c));
  }, []);

  // Load the preview manifest from /atlas-data/manifest.json.
  useEffect(() => {
    const controller = new AbortController();
    setManifestState((prev) => ({ status: "loading", entries: prev.entries, manifest: null, error: "" }));
    fetchAtlasManifest(controller.signal)
      .then(({ manifest: loaded, entries: visible }) => {
        if (controller.signal.aborted) return;
        setManifestState({ status: "ready", entries: visible, manifest: loaded, error: "" });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message = atlasErrorMessage(err) || "The atlas preview could not be loaded.";
        setManifestState({ status: "error", entries: [], manifest: null, error: message });
      });
    return () => {
      controller.abort();
    };
  }, [manifestNonce]);

  const showInvalid = useCallback(
    (requested: string) => {
      serialRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      setStudyId(null);
      setInvalidStudy(requested);
      setVolume(null);
      setLoadStatus("idle");
      setLoadError("");
      setCursor([0, 0, 0]);
      setAxis(0);
      clearPanes();
    },
    [clearPanes],
  );

  const openStudy = useCallback(
    (id: string) => {
      const entry = entries.find((e) => e.id === id);
      if (!entry) return;
      const serial = (serialRef.current += 1);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setInvalidStudy(null);
      setStudyId(id);
      setVolume(null);
      setLoadStatus("loading");
      setLoadError("");
      setCursor([entry.cursor[0], entry.cursor[1], entry.cursor[2]]);
      setAxis(entry.axis);
      setGuides(true);
      clearPanes();
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("study", id);
        window.history.replaceState(null, "", url.toString());
      } catch {
        /* history is unavailable in some embedded views */
      }
      loadAtlasVolume(entry, controller.signal)
        .then((loaded) => {
          if (serial !== serialRef.current || controller.signal.aborted) return;
          setVolume(loaded);
          setLoadStatus("ready");
        })
        .catch((err: unknown) => {
          if (serial !== serialRef.current) return;
          if ((err as { name?: string } | null)?.name === "AbortError") return;
          setVolume(null);
          setLoadStatus("error");
          setLoadError(atlasErrorMessage(err) || "The example could not be opened. Try again.");
        });
    },
    [entries, clearPanes],
  );

  // Read the deep link once the manifest is ready. An invalid link never falls back to a knee or another study.
  useEffect(() => {
    if (manifestState.status !== "ready" || !manifestState.manifest) return;
    if (initializedRef.current === manifestState.manifest) return;
    initializedRef.current = manifestState.manifest;
    const requested = new URLSearchParams(window.location.search).get("study");
    if (requested) {
      if (manifestState.entries.some((e) => e.id === requested)) openStudy(requested);
      else showInvalid(requested);
    } else if (manifestState.entries.length > 0) {
      openStudy(manifestState.entries[0].id);
    }
  }, [manifestState, openStudy, showInvalid]);

  // Abort any in-flight pack request when the page unmounts.
  useEffect(() => {
    return () => {
      serialRef.current += 1;
      abortRef.current?.abort();
    };
  }, []);

  const entryRef = useRef<AtlasEntry | null>(null);
  entryRef.current = activeEntry;

  const trackSliceChange = useCallback((entry: AtlasEntry) => {
    if (sliceTrackedRef.current.has(entry.id)) return;
    sliceTrackedRef.current.add(entry.id);
    track("view_changed", "atlas", { kind: entry.kind, change: "slice" });
  }, []);

  const drawNow = useCallback(() => {
    const main = mainCanvasRef.current;
    const entry = entryRef.current;
    if (!main || !entry || !volume || loadStatus !== "ready") {
      clearAtlasCanvas(main);
      railCanvasRefs.current.forEach((c) => clearAtlasCanvas(c));
      layoutRef.current = null;
      return;
    }
    const result = drawAtlasSlice({ canvas: main, data: volume, kind: entry.kind, shape: entry.shape, cursor, axis, large: true, guides });
    layoutRef.current = result.layout;
    railAxes.forEach((railAxis, i) => {
      const canvas = railCanvasRefs.current[i];
      if (!canvas) return;
      drawAtlasSlice({ canvas, data: volume, kind: entry.kind, shape: entry.shape, cursor, axis: railAxis, large: false, guides });
    });
    // Count a view only after pixels have rendered; once per study per page session.
    if (!viewTrackedRef.current.has(entry.id)) {
      viewTrackedRef.current.add(entry.id);
      track("image_rendered", "atlas", { kind: entry.kind, surface_detail: "atlas_viewer" });
    }
  }, [volume, cursor, axis, guides, railAxes, loadStatus]);

  useEffect(() => {
    drawNow();
  }, [drawNow, activeEntry]);

  // Redraw on container or viewport size changes without refetching any pack.
  useEffect(() => {
    const el = viewerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(drawNow);
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [drawNow]);

  const setPlane = useCallback((next: AtlasAxis) => {
    if (!activeEntry || !volume || loadStatus !== "ready") return;
    setAxis(next);
  }, [activeEntry, volume, loadStatus]);

  const setSlice = useCallback(
    (value: number) => {
      const entry = entryRef.current;
      if (!entry || !volume || loadStatus !== "ready") return;
      setCursor((prev) => {
        const next = moveCursor(prev, entry.shape, axis, value);
        if (next[axis] !== prev[axis]) trackSliceChange(entry);
        return next;
      });
    },
    [volume, loadStatus, axis, trackSliceChange],
  );

  const stepSlice = useCallback(
    (delta: number) => {
      const entry = entryRef.current;
      if (!entry) return;
      setSlice(cursor[axis] + delta);
    },
    [cursor, axis, setSlice],
  );

  const resetView = useCallback(() => {
    const entry = entryRef.current;
    if (!entry) return;
    if (loadStatus === "error") {
      openStudy(entry.id);
      return;
    }
    if (!volume || loadStatus !== "ready") return;
    setCursor([entry.cursor[0], entry.cursor[1], entry.cursor[2]]);
    setAxis(entry.axis);
    setGuides(true);
  }, [loadStatus, volume, openStudy]);

  // Keyboard arrows move the shared cursor inside the active axis bounds.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
      if (e.metaKey || e.altKey || e.ctrlKey || e.defaultPrevented) return;
      // Keep normal page keys (Home/End on a link or button, arrows on the slider) for
      // interactive controls. Only the viewer canvas, body and other non-interactive
      // targets drive slice changes from the keyboard.
      const target = e.target as HTMLElement | null;
      if (
        target &&
        typeof target.closest === "function" &&
        (target.isContentEditable ||
          target.closest(
            "a, button, input, select, textarea, summary, [contenteditable='true'], [role='button'], [role='link'], [role='tab'], [role='checkbox'], [role='switch']",
          ))
      ) {
        return;
      }
      const entry = entryRef.current;
      if (!entry || !volume || loadStatus !== "ready") return;
      const max = entry.shape[axis] - 1;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSlice(cursor[axis] - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setSlice(cursor[axis] + 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        setSlice(0);
      } else {
        e.preventDefault();
        setSlice(max);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [axis, cursor, volume, loadStatus, setSlice]);

  const onMainClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!ready || !layoutRef.current) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const voxel = screenToVoxel(e.clientX - rect.left, e.clientY - rect.top, layoutRef.current);
      if (!voxel) return;
      const layout = layoutRef.current;
      setCursor((prev) => {
        const next: AtlasCursor = [prev[0], prev[1], prev[2]];
        next[layout.u] = voxel.u;
        next[layout.v] = voxel.v;
        return next;
      });
      setGuides(true);
    },
    [ready],
  );

  const emptySection = useMemo(() => {
    if (!ready || !activeEntry || !volume) return false;
    return !sliceHasSignal(volume, activeEntry.shape, cursor, axis);
  }, [ready, activeEntry, volume, cursor, axis]);

  const overlay = (() => {
    if (manifestState.status === "loading") return { kind: "loading" as const, title: "Opening atlas…", detail: "Loading the verified atlas manifest." };
    if (manifestState.status === "error") return { kind: "error" as const, title: "The atlas preview could not be opened.", detail: manifestState.error };
    if (invalidStudy) return { kind: "invalid" as const, title: "Example unavailable", detail: `No atlas example matches “${invalidStudy}”. Choose another example to continue.` };
    if (loadStatus === "loading") return { kind: "loading" as const, title: "Opening…", detail: "Verifying the file before display." };
    if (loadStatus === "error") return { kind: "error" as const, title: "Unable to open this example.", detail: loadError };
    if (ready && emptySection) return { kind: "empty" as const, title: "Empty section.", detail: "Move the slider or reset the view." };
    return null;
  })();

  const statusText = (() => {
    if (overlay) return `${overlay.title}${overlay.detail ? ` ${overlay.detail}` : ""}`;
    if (ready && activeEntry) return `${activeEntry.title}. ${atlasViewerKindLine(activeEntry.kind)}. ${labels[axis]} slice ${cursor[axis] + 1} of ${activeEntry.shape[axis]}.`;
    return "";
  })();

  const title = (() => {
    if (manifestState.status === "loading") return "Slice atlas";
    if (manifestState.status === "error") return "Slice atlas";
    if (invalidStudy) return "Example unavailable";
    return activeEntry?.title ?? "Slice atlas";
  })();

  const kindLine = activeEntry ? atlasViewerKindLine(activeEntry.kind) : "Slice atlas · owner preview";
  const mainCaption = ready && activeEntry ? atlasMainCaption(activeEntry.kind, axis) : "";
  const sourceHref = activeEntry?.source_url ?? "";
  const maxSlice = activeEntry ? activeEntry.shape[axis] : 1;
  const sliceNumber = activeEntry ? cursor[axis] + 1 : 0;
  const guidesId = "atlas-guides";
  const sliderId = "atlas-slider";

  const renderStudyButtons = (list: AtlasEntry[]) =>
    list.map((entry) => {
      const index = entries.findIndex((e) => e.id === entry.id) + 1;
      const active = entry.id === studyId;
      return (
        <li key={entry.id}>
          <button
            type="button"
            data-study={entry.id}
            onClick={() => openStudy(entry.id)}
            aria-pressed={active}
            className={clsx(
              "flex min-h-11 w-full items-center gap-2.5 border-b border-line px-3 py-2.5 text-left text-[13.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
              active ? "bg-teal text-white" : "text-ink hover:bg-surface2 hover:text-teal",
            )}
          >
            <span className={clsx("font-mono text-[11px]", active ? "text-white/75" : "text-faint")}>{String(index).padStart(2, "0")}</span>
            <span className="min-w-0 flex-1 font-medium leading-snug">{entry.title}</span>
          </button>
        </li>
      );
    });

  const ctEntries = entries.filter((e) => e.kind === "ct");
  const meshEntries = entries.filter((e) => e.kind === "mesh");

  return (
    <div className="mx-auto max-w-[1240px] space-y-4" data-atlas-page="1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/anatomy"
          className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          <ArrowLeft size={14} aria-hidden /> Back to Anatomy
        </Link>
        <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-faint">
          Owner preview · education only · not for diagnosis
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-7">
        {/* Study list (desktop) */}
        <aside aria-label="Atlas examples" className="hidden min-w-0 lg:block">
          <div className="rounded border border-line bg-surface" data-testid="atlas-sidebar">
            <div className="border-b border-line px-3 py-2.5">
              <div className="eyebrow">Slice atlas</div>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                {ctVolumes} CT volume{ctVolumes === 1 ? "" : "s"} · {boneModels} bone model{boneModels === 1 ? "" : "s"} · 1 simulated knee
                exercise (separate)
              </p>
            </div>
            <div className="border-b border-line bg-surface2 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">
              CT examples · {ctVolumes} volume{ctVolumes === 1 ? "" : "s"}
            </div>
            <ul>{renderStudyButtons(ctEntries)}</ul>
            <div className="border-b border-t border-line bg-surface2 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">
              Bone models · {boneModels} model{boneModels === 1 ? "" : "s"}
            </div>
            <ul>{renderStudyButtons(meshEntries)}</ul>
          </div>
          <p className="mt-3 px-1 text-[11.5px] leading-relaxed text-muted">
            One chest scan shows several bones; it counts as one volume. CT volumes are public reference scans. Bone models are
            cross-sections through a shape model, not patient scans.
          </p>
          <p className="mt-2 px-1 text-[11.5px] leading-relaxed text-muted">
            Counted separately: 1 simulated knee MRI exercise (synthetic phantom, with verified AI heatmaps) lives in{" "}
            <Link href="/workspace?tour=1" className="font-medium text-accent hover:underline">
              the guided knee lesson
            </Link>
            , not in this atlas.
          </p>
        </aside>

        <section className="min-w-0" aria-labelledby="atlas-title">
          <Link
            href="/anatomy"
            className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-accent hover:underline lg:hidden"
          >
            <ArrowLeft size={14} aria-hidden /> Back to Anatomy
          </Link>

          {/* Mobile / tablet chooser */}
          <div className="mb-3 lg:hidden">
            <label htmlFor="atlas-mobile-study" className="sr-only">
              Choose an example
            </label>
            <select
              id="atlas-mobile-study"
              className="min-h-11 w-full rounded border border-line-strong bg-surface px-3 text-[15px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              value={activeEntry?.id ?? ""}
              disabled={entries.length === 0}
              onChange={(e) => openStudy(e.target.value)}
            >
              {!activeEntry && <option value="">Example unavailable</option>}
              <optgroup label={`CT examples · ${ctVolumes}`}>
                {ctEntries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    CT · {entry.title}
                  </option>
                ))}
              </optgroup>
              <optgroup label={`Bone models · ${boneModels}`}>
                {meshEntries.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    Model · {entry.title}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <div id="atlas-kind" className="font-mono text-[11px] font-semibold tracking-[0.06em] text-teal">
                {kindLine}
              </div>
              <h1 id="atlas-title" className="mt-1 font-display text-[26px] font-semibold leading-[1.08] tracking-tight text-ink sm:text-[32px]">
                {title}
              </h1>
            </div>
            <button
              type="button"
              id="atlas-reset"
              onClick={resetView}
              disabled={!activeEntry || (!ready && loadStatus !== "error")}
              className="inline-flex min-h-11 items-center gap-2 rounded border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors hover:border-ink disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              <RotateCcw size={14} aria-hidden /> Reset view
            </button>
          </div>

          {/* Viewer */}
          <div ref={viewerRef} className="mt-3 overflow-hidden rounded-md border border-line-strong bg-[#081114] text-[#c1d4d1]">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 bg-[#132124] px-3 sm:px-4" role="group" aria-label="Plane">
              {AXES.map((a) => (
                <button
                  key={a}
                  type="button"
                  data-plane={a}
                  onClick={() => setPlane(a)}
                  disabled={!ready}
                  aria-pressed={ready && axis === a}
                  className={clsx(
                    "min-h-11 border-b-2 text-[13.5px] transition-colors disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#ecad42]",
                    ready && axis === a ? "border-[#8cebd4] text-[#8cebd4]" : "border-transparent text-[#c1d4d1] hover:text-white",
                  )}
                >
                  {labels[a]}
                </button>
              ))}
              <label htmlFor={guidesId} className="ml-auto inline-flex min-h-11 cursor-pointer items-center gap-2 text-[12px] text-[#c1d4d1]">
                <input
                  id={guidesId}
                  type="checkbox"
                  checked={guides}
                  disabled={!ready}
                  onChange={(e) => setGuides(e.target.checked)}
                  className="h-4 w-4 accent-[#81d7c6]"
                />
                Guides
              </label>
            </div>

            <div className="grid gap-px bg-[#344145] md:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
              <div className="relative min-h-[220px] bg-[#050b0e] md:h-[clamp(320px,48vh,560px)]">
                <canvas
                  ref={mainCanvasRef}
                  id="atlas-main"
                  width={1}
                  height={1}
                  tabIndex={0}
                  onClick={onMainClick}
                  aria-label={
                    ready && activeEntry
                      ? `Active ${labels[axis]} slice of ${activeEntry.title}, slice ${sliceNumber} of ${maxSlice}. Arrow keys move through slices. Click or tap to move the guides.`
                      : "No atlas image is loaded."
                  }
                  className={clsx(
                    "absolute inset-0 h-full w-full focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-[#ecad42]",
                    ready ? "cursor-crosshair touch-manipulation" : "cursor-default",
                  )}
                />
                <span
                  id="atlas-caption"
                  className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-[11px] uppercase tracking-[0.12em] text-[#a9ccca]"
                >
                  {mainCaption}
                </span>

                {overlay && (
                  <div className="absolute inset-0 flex items-center justify-center px-5">
                    <div
                      role={overlay.kind === "loading" ? "status" : "alert"}
                      className="max-w-md rounded border border-white/15 bg-[#081114]/95 px-4 py-3 text-center text-[12.5px] leading-relaxed text-[#c1d4d1]"
                    >
                      <div className="font-display text-[18px] font-semibold text-white">{overlay.title}</div>
                      <p className="mt-1">{overlay.detail}</p>
                      {overlay.kind === "error" && activeEntry && (
                        <button
                          type="button"
                          onClick={() => openStudy(activeEntry.id)}
                          className="mt-3 inline-flex min-h-11 items-center rounded border border-white/25 px-3 text-[12.5px] font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6cc4b6]"
                        >
                          Retry
                        </button>
                      )}
                      {overlay.kind === "error" && manifestState.status === "error" && (
                        <button
                          type="button"
                          onClick={() => setManifestNonce((n) => n + 1)}
                          className="mt-3 inline-flex min-h-11 items-center rounded border border-white/25 px-3 text-[12.5px] font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6cc4b6]"
                        >
                          Retry
                        </button>
                      )}
                      {overlay.kind === "invalid" && entries.length > 0 && (
                        <div className="mt-3 flex flex-wrap justify-center gap-2">
                          {entries.map((entry) => (
                            <button
                              key={entry.id}
                              type="button"
                              onClick={() => openStudy(entry.id)}
                              className="inline-flex min-h-11 items-center rounded border border-white/25 px-3 text-[12.5px] font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6cc4b6]"
                            >
                              {entry.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-px bg-[#344145] md:grid-cols-1 md:grid-rows-2" data-testid="atlas-rail">
                {railAxes.map((railAxis, i) => (
                  <button
                    key={railAxis}
                    type="button"
                    data-rail={railAxis}
                    onClick={() => setPlane(railAxis)}
                    disabled={!ready}
                    aria-label={
                      ready && activeEntry
                        ? `Switch to ${labels[railAxis]} view, slice ${cursor[railAxis] + 1} of ${activeEntry.shape[railAxis]}`
                        : `Switch to ${labels[railAxis]} view`
                    }
                    className="relative min-h-[112px] bg-[#050b0e] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#ecad42] enabled:hover:shadow-[inset_0_0_0_1px_#81d7c6] md:min-h-0"
                  >
                    <canvas
                      ref={(el) => {
                        railCanvasRefs.current[i] = el;
                      }}
                      width={1}
                      height={1}
                      aria-hidden
                      className="absolute inset-0 h-full w-full"
                    />
                    <span className="pointer-events-none absolute left-2 top-1.5 font-mono text-[10.5px] text-[#a9ccca]">
                      {ready && activeEntry ? `${labels[railAxis]} · ${cursor[railAxis] + 1}` : ""}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 bg-[#142326] px-2.5 py-2 sm:gap-2.5 sm:px-4">
              <button
                type="button"
                id="atlas-prev"
                onClick={() => stepSlice(-1)}
                disabled={!ready || cursor[axis] <= 0}
                aria-label="Previous slice"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#475954] text-[#d9e3df] hover:bg-white/10 disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecad42]"
              >
                <ChevronLeft size={18} aria-hidden />
              </button>
              <label htmlFor={sliderId} className="sr-only">
                Slice number in {labels[axis]} view
              </label>
              <input
                id={sliderId}
                type="range"
                min={1}
                max={maxSlice}
                step={1}
                value={ready ? sliceNumber : 1}
                disabled={!ready}
                onChange={(e) => setSlice(Number(e.target.value) - 1)}
                aria-valuetext={ready ? `Slice ${sliceNumber} of ${maxSlice}` : "No slice loaded"}
                className="h-11 min-w-0 flex-1 cursor-pointer accent-[#81d7c6] disabled:cursor-default"
              />
              <button
                type="button"
                id="atlas-next"
                onClick={() => stepSlice(1)}
                disabled={!ready || cursor[axis] >= maxSlice - 1}
                aria-label="Next slice"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[#475954] text-[#d9e3df] hover:bg-white/10 disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecad42]"
              >
                <ChevronRight size={18} aria-hidden />
              </button>
              <output
                id="atlas-num"
                htmlFor={sliderId}
                className="tnum w-[64px] shrink-0 text-right font-mono text-[11.5px] text-[#c1d4d1]"
              >
                {ready ? `${sliceNumber} / ${maxSlice}` : ""}
              </output>
            </div>
          </div>

          {/* Screen-reader and visible status */}
          <p role="status" aria-live="polite" className="sr-only" id="atlas-status">
            {statusText}
          </p>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[11.5px] leading-relaxed text-muted">
            <p>
              Drag the slider or use ← → to step through slices. Click or tap the main image to move the guides across all three views.
            </p>
            {ready && activeEntry && (
              <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-faint">
                {activeEntry.kind === "ct" ? "8-bit display only · no HU values" : "Shape model · no patient orientation"}
              </span>
            )}
          </div>

          {ready && activeEntry && (
            <article className="mt-3 rounded-md border border-line bg-surface px-4 py-3">
              <div className="eyebrow">Try this</div>
              <p id="atlas-tip" className="mt-1 text-[13.5px] leading-relaxed text-ink">
                {activeEntry.tip}
              </p>
            </article>
          )}

          {activeEntry && manifest && (
            <details className="mt-3 rounded-md border border-line bg-surface" id="atlas-provenance">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-[13px] font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                <span>Sources, processing &amp; limitations</span>
                <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-faint">Provenance</span>
              </summary>
              <div className="space-y-2.5 border-t border-line px-4 py-3 text-[12.5px] leading-relaxed text-muted">
                <p>
                  <strong className="text-ink">{activeEntry.title}</strong> · {activeEntry.attribution} ·{" "}
                  <a href={activeEntry.source_url} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
                    Original source file ↗
                  </a>{" "}
                  ·{" "}
                  <a href={activeEntry.attribution_url} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
                    Source repository ↗
                  </a>
                </p>
                {activeEntry.citation && <p>{activeEntry.citation}</p>}
                {activeEntry.mapping_note && (
                  <p>
                    <strong className="text-ink">What this shows:</strong> {activeEntry.mapping_note}
                  </p>
                )}
                <p>
                  <strong className="text-ink">Changes for display:</strong> {activeEntry.changes}
                </p>
                <p>{activeEntry.kind === "ct" ? manifest.processing?.ct : manifest.processing?.mesh}</p>
                <p>
                  <strong className="text-ink">Review state:</strong> {activeEntry.review.state.replaceAll("_", " ")} — {activeEntry.review.note}
                </p>
                <p>
                  <strong className="text-ink">License:</strong> {activeEntry.license.summary}{" "}
                  {activeEntry.license.evidence_url && (
                    <a href={activeEntry.license.evidence_url} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:underline">
                      Evidence ↗
                    </a>
                  )}
                </p>
                <p>
                  <strong className="text-ink">Public display:</strong>{" "}
                  {activeEntry.public_display === "approved_public"
                    ? "Approved for public display."
                    : "Private owner preview only. Public display is not approved for this entry."}
                </p>
                <p className="break-words font-mono text-[11px] uppercase tracking-normal text-faint normal-case">
                  Source file {activeEntry.source_file} · source SHA-256 {activeEntry.source_sha256} · pack SHA-256{" "}
                  {activeEntry.pack_sha256} · {activeEntry.pack_bytes.toLocaleString("en-US")} bytes · array{" "}
                  {activeEntry.shape.join(" × ")} · starting {labels[activeEntry.axis].toLowerCase()} slice {activeEntry.cursor[activeEntry.axis] + 1}
                </p>
                {activeEntry.license.evidence_files && activeEntry.license.evidence_files.length > 0 && (
                  <p className="flex flex-wrap gap-x-4 gap-y-1">
                    {activeEntry.license.evidence_files.map((rel) => (
                      <a
                        key={rel}
                        href={`/atlas-data/${rel}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-accent hover:underline"
                      >
                        {rel.split("/").pop()} ↗
                      </a>
                    ))}
                  </p>
                )}
                <p className="border-t border-line pt-2.5">
                  <strong className="text-ink">Limitations:</strong>{" "}
                  {activeEntry.kind === "ct"
                    ? "8-bit display slices only: no HU values, measurements or diagnosis. The three planes are reformats of one reference volume. Unreviewed private preview."
                    : "Bone model cross-sections show shape only: no tissue density, patient orientation, measurements or diagnosis. Unreviewed private preview."}{" "}
                  No patient uploads or AI overlays are shown in the atlas. The simulated
                  knee MRI lesson in{" "}
                  <Link href="/workspace?tour=1" className="font-medium text-accent hover:underline">
                    the workspace
                  </Link>{" "}
                  is a separate synthetic exercise and the only place with model heatmaps.
                </p>
                <p>
                  <strong className="text-ink">Analytics:</strong>{" "}
                  {staticMode
                    ? "Off in this static preview build. No analytics requests are sent and no visitor counts are inferred."
                    : "Anonymous aggregate counts only: one view after the image renders and one interaction after the first slice change. No search terms, case identifiers or personal data are recorded."}
                </p>
                <p className="text-[11.5px]">
                  Manifest: <code className="break-all">{ATLAS_MANIFEST_URL}</code> · Data: <code className="break-all">{atlasPackUrl(activeEntry)}</code>
                </p>
              </div>
            </details>
          )}

          {!activeEntry && manifestState.status === "ready" && (
            <p className="mt-3 text-[12.5px] text-muted">
              This preview includes {ctVolumes} CT volume{ctVolumes === 1 ? "" : "s"} and {boneModels} bone model
              {boneModels === 1 ? "" : "s"}. Select one from the list above.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
