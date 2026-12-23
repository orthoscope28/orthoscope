"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { clsx } from "clsx";
import { HomeSlicePreview, type HomePreviewState } from "@/components/home/SlicePreview";
import {
  atlasErrorMessage,
  atlasKindText,
  fetchAtlasManifest,
  loadAtlasVolume,
  planeLabelsFor,
  type AtlasEntry,
} from "@/lib/atlas";
import { clearAtlasCanvas, drawAtlasPreview } from "@/lib/atlasDraw";
import type { ApiError } from "@/lib/api";
import type { CapabilitiesResponse } from "@/lib/releaseTypes";

export interface AtlasHomePreviewProps {
  caps: CapabilitiesResponse | null;
  capsLoading: boolean;
  capsError: ApiError | null;
  onRetry: () => void;
  onSliceStateChange?: (info: HomePreviewState | null) => void;
}

type TabId = "thorax" | "lumbar" | "finger" | "knee";
const OTHER_FINGERS = [
  { id: "middle", label: "Middle finger" },
  { id: "ring", label: "Ring finger" },
  { id: "little", label: "Little finger" },
];

const TABS: Array<{ id: TabId; label: string; study: string | null }> = [
  { id: "thorax", label: "Chest & shoulders · CT", study: "thorax" },
  { id: "lumbar", label: "Lower spine & pelvis · CT", study: "lumbar" },
  { id: "finger", label: "Finger · bone model", study: "index" },
  { id: "knee", label: "Knee · simulated MRI lesson", study: null },
];

/**
 * Home hero preview for the atlas-enabled build: one responsive image area with
 * simple text tabs. Atlas tabs draw the starting slice of the actual verified
 * pack; the knee tab reuses the existing synthetic MRI preview. No decorative
 * placeholder scan is ever shown.
 */
export function AtlasHomePreview({ caps, capsLoading, capsError, onRetry, onSliceStateChange }: AtlasHomePreviewProps) {
  const [activeTab, setActiveTab] = useState<TabId>("thorax");
  const [entries, setEntries] = useState<AtlasEntry[]>([]);
  const [manifestLoading, setManifestLoading] = useState(true);
  const [manifestError, setManifestError] = useState("");
  const [manifestNonce, setManifestNonce] = useState(0);
  const [volumes, setVolumes] = useState<Record<string, Uint8Array>>({});
  const [loadState, setLoadState] = useState<{ id: string | null; loading: boolean; error: string }>({ id: null, loading: false, error: "" });
  const [previewNonce, setPreviewNonce] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const entryRef = useRef<AtlasEntry | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setManifestLoading(true);
    setManifestError("");
    fetchAtlasManifest(controller.signal)
      .then(({ entries: visible }) => {
        if (controller.signal.aborted) return;
        setEntries(visible);
        setManifestLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setManifestError(atlasErrorMessage(err) || "The atlas preview could not be loaded.");
        setManifestLoading(false);
      });
    return () => controller.abort();
  }, [manifestNonce]);

  const tab = TABS.find((t) => t.id === activeTab) ?? TABS[0];
  const entry = tab.study ? entries.find((e) => e.id === tab.study) ?? null : null;
  entryRef.current = entry;
  const volume = entry ? volumes[entry.id] ?? null : null;
  const labels = entry ? planeLabelsFor(entry.kind) : planeLabelsFor("ct");

  // Load only the pack for the selected tab; verified and cached in memory.
  useEffect(() => {
    if (activeTab === "knee") return;
    if (manifestLoading || manifestError) return;
    if (!tab.study) return;
    const target = entries.find((e) => e.id === tab.study);
    if (!target) return;
    if (volumes[target.id]) {
      setLoadState({ id: target.id, loading: false, error: "" });
      return;
    }
    const controller = new AbortController();
    setLoadState({ id: target.id, loading: true, error: "" });
    loadAtlasVolume(target, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setVolumes((prev) => ({ ...prev, [target.id]: data }));
        setLoadState({ id: target.id, loading: false, error: "" });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err as { name?: string } | null)?.name === "AbortError") return;
        setLoadState({ id: target.id, loading: false, error: atlasErrorMessage(err) || "The preview could not be loaded." });
      });
    return () => controller.abort();
  }, [activeTab, tab.study, entries, manifestLoading, manifestError, volumes, previewNonce]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const target = entryRef.current;
    if (!canvas || !target || !volume) {
      clearAtlasCanvas(canvas);
      return;
    }
    drawAtlasPreview(canvas, volume, target);
  }, [volume]);

  useEffect(() => {
    if (activeTab !== "knee") draw();
  }, [draw, activeTab, entry, volume]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [draw, activeTab]);

  // Clear stale pixels the moment the selected tab changes.
  useEffect(() => {
    if (activeTab === "knee") return;
    if (!volume) clearAtlasCanvas(canvasRef.current);
  }, [activeTab, volume]);

  const selectedEntry = activeTab === "knee" ? null : entry;
  const loadingThis = activeTab !== "knee" && (manifestLoading || loadState.id === (entry?.id ?? "") && loadState.loading);
  const errorThis = activeTab === "knee" ? "" : manifestError || (loadState.id === (entry?.id ?? "") ? loadState.error : "");
  const previewCaption = selectedEntry && volume ? `${labels[selectedEntry.axis]} ${selectedEntry.cursor[selectedEntry.axis] + 1} / ${selectedEntry.shape[selectedEntry.axis]}` : "";
  const meta = useMemo(() => {
    if (!selectedEntry) return null;
    if (selectedEntry.id === "thorax") {
      return {
        kind: "CT slices · public reference volume",
        body: "Real CT slices of the chest and shoulders from a published research reference volume. Scroll through the volume or reformat it into three planes. One chest scan shows several bones; it counts as one scan.",
      };
    }
    if (selectedEntry.id === "lumbar") {
      return {
        kind: "CT slices · public reference volume",
        body: "Real CT slices from a lower-spine and pelvis reference volume. This volume is coarser than the chest example, so fine detail is limited; the three planes are reformats of the same scan.",
      };
    }
    return {
      kind: "Bone model · cross-sections only",
      body: "Slices through a statistical mean finger shape converted to a small voxel model. It shows three bone outlines and their gaps, not tissue density, a patient scan or an ankle study.",
    };
  }, [selectedEntry]);

  return (
    <div className="mt-5 min-w-0">
      <div role="tablist" aria-label="Choose an example" className="flex flex-wrap gap-1.5">
        {TABS.map((t) => {
          const selected = t.id === activeTab;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`home-tab-${t.id}`}
              aria-selected={selected}
              aria-controls="home-atlas-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(t.id)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                e.preventDefault();
                const i = TABS.findIndex((x) => x.id === activeTab);
                const next = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
                setActiveTab(next.id);
                requestAnimationFrame(() => document.getElementById(`home-tab-${next.id}`)?.focus());
              }}
              className={clsx(
                "inline-flex min-h-11 items-center rounded border px-3 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                selected ? "border-ink bg-ink text-bg" : "border-line-strong bg-surface text-ink hover:border-ink",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div id="home-atlas-panel" role="tabpanel" aria-labelledby={`home-tab-${activeTab}`} className="mt-3 min-w-0">
        {activeTab === "knee" ? (
          <div className="space-y-3">
            <HomeSlicePreview
              caps={caps}
              capsLoading={capsLoading}
              capsError={capsError}
              onRetry={onRetry}
              onSliceStateChange={onSliceStateChange}
            />
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/workspace?tour=1"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-ink px-4 text-[13.5px] font-semibold text-bg transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                Start the knee tour <ArrowRight size={14} aria-hidden />
              </Link>
              <Link
                href="/workspace"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-4 text-[13.5px] font-semibold text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                Open the knee workspace <ArrowRight size={14} aria-hidden />
              </Link>
            </div>
            <p className="text-[11.5px] leading-relaxed text-muted">
              Simulated MRI · a computer-generated knee phantom with verified heatmaps and model inputs. This is the only part of
              OrthoScope with AI overlays; it is not real patient data.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border border-line-strong bg-[#081114] text-[#c1d4d1]">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-white/10 px-3 py-2 font-mono text-[10.5px] tracking-[0.04em] sm:px-4">
              <span className="text-[#6cc4b6]">{meta?.kind ?? "Slice atlas"}</span>
              <span className="text-[#c1d4d1]/65">{selectedEntry ? selectedEntry.title : "Atlas preview"}</span>
            </div>
            <div
              ref={wrapRef}
              role="img"
              aria-label={
                selectedEntry && volume
                  ? `${selectedEntry.title} actual preview: ${atlasKindText(selectedEntry.kind)}, ${labels[selectedEntry.axis]} slice ${selectedEntry.cursor[selectedEntry.axis] + 1} of ${selectedEntry.shape[selectedEntry.axis]}.`
                  : selectedEntry
                    ? `${selectedEntry.title} preview is loading.`
                    : "Atlas preview is loading."
              }
              className="relative h-[232px] w-full sm:h-[300px] lg:h-[350px]"
            >
              <canvas ref={canvasRef} width={1} height={1} aria-hidden className="absolute inset-0 h-full w-full" />
              {volume && previewCaption && (
                <span className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#a9ccca]">
                  {selectedEntry && selectedEntry.kind === "mesh" ? "Bone model / " : "CT / "}
                  {previewCaption}
                </span>
              )}
              {!volume && (
                <div className="absolute inset-0 flex items-center justify-center px-6 text-center">
                  <div role={errorThis ? "alert" : "status"} className="max-w-sm text-[12px] leading-relaxed text-[#c1d4d1]/80">
                    {errorThis ? (
                      <>
                        <div className="font-display text-[17px] font-semibold text-white">Preview unavailable</div>
                        <p className="mt-1">{errorThis}</p>
                        <button
                          type="button"
                          onClick={() => (manifestError ? setManifestNonce((n) => n + 1) : setPreviewNonce((n) => n + 1))}
                          className="mt-2 inline-flex min-h-11 items-center rounded border border-white/25 px-3 text-[12px] font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6cc4b6]"
                        >
                          Retry
                        </button>
                      </>
                    ) : (
                      <span>{loadingThis || !entry ? "Loading an actual preview slice…" : "Preparing the preview…"}</span>
                    )}
                  </div>
                </div>
              )}
            </div>
            {selectedEntry && (
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-white/10 px-3 py-3 sm:px-4">
                <p className="max-w-xl text-[12.5px] leading-relaxed text-[#c1d4d1]/80">{meta?.body}</p>
                <Link
                  href={`/atlas/?study=${encodeURIComponent(selectedEntry.id)}`}
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded border border-[#6cc4b6]/60 px-3.5 text-[13px] font-semibold text-[#8cebd4] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ecad42]"
                >
                  Open {selectedEntry.title} <ArrowRight size={14} aria-hidden />
                </Link>
              </div>
            )}
          </div>
        )}

        {activeTab === "finger" && (
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
            <span>Also try a bone model:</span>
            {OTHER_FINGERS.map((f) => (
              <Link key={f.id} href={`/atlas/?study=${f.id}`} className="inline-flex min-h-11 items-center font-medium text-accent hover:underline">
                {f.label}
              </Link>
            ))}
          </p>
        )}
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-muted">
        Previews draw actual stored data: public reference CT volumes, shape-model cross-sections and a synthetic knee MRI.
        Education only · not a diagnosis · no patient uploads.
      </p>
    </div>
  );
}
