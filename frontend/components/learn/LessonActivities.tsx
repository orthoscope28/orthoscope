"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, RotateCcw, XCircle } from "lucide-react";
import { clsx } from "clsx";
import { ErrorPanel } from "@/components/ui/States";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { SliceCanvas } from "@/components/learn/SliceCanvas";
import { BodyMap, type BodyView } from "@/components/anatomy/BodyMap";
import { useApi } from "@/lib/hooks";
import { track, trackOnce } from "@/lib/analytics";
import { decodeOverlay, decodeSlices, type DecodedOverlay, type DecodedVolume } from "@/lib/decode";
import type {
  AnatomyResponse,
  ApiError,
  ComparisonResponse,
  ExplanationsResponse,
  ModelInputResponse,
  OverlayResponse,
  ResearchCasesResponse,
  SlicesResponse,
} from "@/lib/api";
import type { CapabilitiesResponse } from "@/lib/releaseTypes";
import { labelName, planeName } from "@/lib/labels";
import { modelSliceLabel, verifyPair } from "@/lib/alignment";
import { overlayMatchesVolume } from "@/lib/viewerGeometry";
import { educationFor } from "@/lib/anatomyEducation";
import type { LessonId } from "@/lib/learnProgress";

/* ------------------------------------------------------------------ helpers */

/** Mirror of research/preprocessing/transforms.py select_slices() for display only. */
export function retainedRawIndices(n: number, k: number): number[] | null {
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 1 || k < 1) return null;
  if (k >= n) return Array.from({ length: n }, (_, i) => i);
  if (k === 1) return [0];
  const out: number[] = [];
  for (let j = 0; j < k; j += 1) {
    const x = ((n - 1) * j) / (k - 1);
    const floor = Math.floor(x);
    const frac = x - floor;
    let r: number;
    if (Math.abs(frac - 0.5) < 1e-9) r = 2 * Math.round(x / 2);
    else r = Math.round(x);
    if (r < 0) r = 0;
    if (r > n - 1) r = n - 1;
    if (!out.includes(r)) out.push(r);
  }
  return out.length === k ? out : null;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function safeDecodeSlices(resp: SlicesResponse | null): { volume: DecodedVolume | null; error: string | null } {
  if (!resp) return { volume: null, error: null };
  try {
    return { volume: decodeSlices(resp), error: null };
  } catch {
    return { volume: null, error: "The slice data could not be decoded in this browser." };
  }
}

export interface ActivityProps {
  caps: CapabilitiesResponse;
  lessonId: LessonId;
  technical: boolean;
}

function SliceSlider({
  id,
  label,
  value,
  max,
  disabled,
  onChange,
  ariaValueText,
}: {
  id: string;
  label: string;
  value: number;
  max: number;
  disabled: boolean;
  onChange: (next: number) => void;
  ariaValueText: string;
}) {
  return (
    <div className="mt-2.5 flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        disabled={disabled || value <= 0}
        aria-label="Previous slice"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:pointer-events-none disabled:opacity-35"
      >
        <ChevronLeft size={17} aria-hidden />
      </button>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={max}
        step={1}
        value={clampInt(value, 0, Math.max(0, max))}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled || max === 0}
        aria-valuetext={ariaValueText}
        className="h-2 min-w-0 flex-1 cursor-pointer"
        style={{ accentColor: "var(--teal)" }}
      />
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={disabled || value >= max}
        aria-label="Next slice"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:pointer-events-none disabled:opacity-35"
      >
        <ChevronRight size={17} aria-hidden />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ slices / planes */

export function SlicesActivity({ caps, lessonId, technical }: ActivityProps) {
  const sample = caps.sample_case;
  const casesRes = useApi<ResearchCasesResponse>("/api/research-cases?limit=24");
  const cases = useMemo(() => {
    const list = casesRes.data?.cases ?? [];
    return list.length > 0 ? list : sample ? [] : [];
  }, [casesRes.data, sample]);
  const [caseId, setCaseId] = useState(sample?.case_id ?? "");
  useEffect(() => {
    if (!caseId && sample?.case_id) setCaseId(sample.case_id);
  }, [caseId, sample]);
  const [plane, setPlane] = useState("sagittal");
  const [slice, setSlice] = useState(0);
  const rawPath = caseId ? `/api/research-cases/${encodeURIComponent(caseId)}/slices?plane=${encodeURIComponent(plane)}&view=raw` : null;
  const rawRes = useApi<SlicesResponse>(rawPath);
  const rawData = useMemo(() => {
    if (!rawRes.data) return null;
    const d = rawRes.data;
    if (d.case_id !== caseId || d.plane !== plane || d.view !== "raw") return null;
    return d;
  }, [rawRes.data, caseId, plane]);
  const decoded = useMemo(() => safeDecodeSlices(rawData), [rawData]);
  const volume = decoded.volume;
  const maxSlice = volume ? Math.max(0, volume.nSlices - 1) : 0;
  const safeSlice = clampInt(slice, 0, maxSlice);
  const volumeKey = volume && rawData ? `${rawData.case_id}|${plane}|${volume.nSlices}` : "none";
  const lastKeyRef = useRef("");

  useEffect(() => {
    if (!volume || !rawData) return;
    if (lastKeyRef.current !== volumeKey) {
      lastKeyRef.current = volumeKey;
      setSlice(Math.floor(volume.nSlices / 2));
    }
  }, [volume, rawData, volumeKey]);

  const planes = rawData?.planes_available?.length ? rawData.planes_available : (sample?.planes_available ?? ["sagittal", "coronal", "axial"]);
  useEffect(() => {
    if (planes.length > 0 && !planes.includes(plane)) setPlane(planes[0]);
  }, [planes, plane]);

  const surfaceDetail = `lesson_${lessonId}`;
  const drawnKeyRef = useRef("");
  const handleDrawn = useCallback(() => {
    if (!rawData || !volume) return;
    const key = `${volumeKey}|${safeSlice}`;
    if (drawnKeyRef.current === key) return;
    drawnKeyRef.current = key;
    trackOnce("first_image", "first_image_rendered", "learn", { plane, view: "raw", surface_detail: surfaceDetail }, { case_key: rawData.case_id });
    track("image_rendered", "learn", { plane, view: "raw" }, { case_key: rawData.case_id });
  }, [rawData, volume, volumeKey, safeSlice, plane, surfaceDetail]);

  const changeSliceByUser = useCallback(
    (next: number) => {
      if (!volume) return;
      const target = clampInt(next, 0, maxSlice);
      if (target === safeSlice) return;
      setSlice(target);
      trackOnce("first_slice", "first_slice_changed", "learn", { surface_detail: surfaceDetail });
      track("view_changed", "learn", { view: "slice", surface_detail: surfaceDetail }, { case_key: caseId });
    },
    [volume, maxSlice, safeSlice, surfaceDetail, caseId],
  );

  const planeTabs = planes.map((p) => ({ id: p, label: planeName(p), disabled: planes.length < 2 }));
  const dims = rawData ? `${rawData.shape[0]} slices stored · ${rawData.shape[2]}×${rawData.shape[1]} px per slice` : "";
  const examLabel = rawData?.exam_id ?? sample?.exam_id ?? "simulated exam";

  return (
    <div className="overflow-hidden rounded-md border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <SegmentedTabs
          tabs={planeTabs}
          value={plane}
          onChange={(p) => {
            setPlane(p);
            track("view_changed", "learn", { view: "plane", surface_detail: surfaceDetail }, { case_key: caseId });
          }}
          ariaLabel="Choose an anatomical plane"
          size="sm"
        />
        <div className="flex flex-wrap items-center gap-2">
          {cases.length > 1 && (
            <>
              <label htmlFor={`lesson-case-${lessonId}`} className="sr-only">
                Simulated examination
              </label>
              <select
                id={`lesson-case-${lessonId}`}
                value={caseId}
                onChange={(e) => {
                  setCaseId(e.target.value);
                  setSlice(0);
                  track("workspace_interaction", "learn", { action: "lesson_case_changed", surface_detail: surfaceDetail });
                }}
                className="h-8 rounded border border-line bg-surface px-2 text-[11.5px] text-ink focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-accent"
              >
                {cases.map((c) => (
                  <option key={c.case_id} value={c.case_id}>
                    Synthetic exam {c.exam_id}
                  </option>
                ))}
              </select>
            </>
          )}
          <span className="font-mono text-[10px] text-faint">Exam {examLabel} · simulated MRI</span>
        </div>
      </div>
      <div className="p-2.5">
        {rawRes.error && !rawData ? (
          <ErrorPanel error={rawRes.error} onRetry={rawRes.reload} title="This lesson image could not be loaded" />
        ) : (
          <SliceCanvas
            volume={volume}
            slice={safeSlice}
            onDrawn={handleDrawn}
            ariaLabel={
              volume && rawData
                ? `Simulated knee MRI, ${planeName(plane)} plane, slice ${safeSlice + 1} of ${volume.nSlices}. Original stored slices.`
                : "Simulated knee MRI lesson image loading."
            }
            placeholder={
              !caseId
                ? "No simulated scan is available in this deployment."
                : rawRes.loading || decoded.error
                  ? "Loading the simulated knee series…"
                  : "No slice loaded."
            }
            className="max-h-[min(70vw,420px)] sm:max-h-none"
          />
        )}
        <SliceSlider
          id={`lesson-${lessonId}-range`}
          label="Slice"
          value={safeSlice}
          max={maxSlice}
          disabled={!volume}
          onChange={changeSliceByUser}
          ariaValueText={volume ? `${planeName(plane)} plane, slice ${safeSlice + 1} of ${volume.nSlices}` : "No series loaded"}
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] leading-snug text-muted" aria-live="polite">
            <span className="font-medium text-ink">
              {rawData ? `${planeName(plane)} plane · slice ${safeSlice + 1} of ${rawData.shape[0]}` : "Waiting for the series"}
            </span>
            {technical && dims && <span className="ml-2 font-mono text-[10px] text-faint">{dims}</span>}
          </p>
          <span className="font-mono text-[11px] text-muted">{volume ? `${safeSlice + 1} / ${volume.nSlices}` : "—"}</span>
        </div>
        {!technical && (
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            Use the slider or the arrow buttons to move one slice at a time. The plane stays the same. Choose another plane to load a
            different series of the same simulated exam.
          </p>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
          <Link href="/workspace" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
            Open the full workspace to try more views <ArrowRight size={12} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ preprocessing */

export function PreprocessingActivity({ caps, lessonId, technical }: ActivityProps) {
  const sample = caps.sample_case;
  const planes = sample?.planes_available ?? [];
  const initialPlane = planes.includes("sagittal") ? "sagittal" : (planes[0] ?? "sagittal");
  const [plane, setPlane] = useState(initialPlane);
  const [view, setView] = useState<"raw" | "preprocessed">("raw");
  const [sourceSlice, setSourceSlice] = useState(0);
  const rawPath = sample ? `/api/research-cases/${encodeURIComponent(sample.case_id)}/slices?plane=${encodeURIComponent(plane)}&view=raw` : null;
  const procPath = sample ? `/api/research-cases/${encodeURIComponent(sample.case_id)}/slices?plane=${encodeURIComponent(plane)}&view=preprocessed` : null;
  const rawRes = useApi<SlicesResponse>(rawPath);
  const procRes = useApi<SlicesResponse>(procPath);
  const rawData = useMemo(() => {
    if (!sample || !rawRes.data) return null;
    const d = rawRes.data;
    if (d.case_id !== sample.case_id || d.plane !== plane || d.view !== "raw") return null;
    return d;
  }, [sample, rawRes.data, plane]);
  const procData = useMemo(() => {
    if (!sample || !procRes.data) return null;
    const d = procRes.data;
    if (d.case_id !== sample.case_id || d.plane !== plane || d.view !== "preprocessed") return null;
    return d;
  }, [sample, procRes.data, plane]);
  const rawDecoded = useMemo(() => safeDecodeSlices(rawData), [rawData]);
  const procDecoded = useMemo(() => safeDecodeSlices(procData), [procData]);
  const rawVol = rawDecoded.volume;
  const procVol = procDecoded.volume;
  const rawN = rawVol?.nSlices ?? 0;
  const procN = procVol?.nSlices ?? 0;

  const processingMap = useMemo(() => {
    if (rawN < 1 || procN < 1) return null;
    return retainedRawIndices(rawN, procN);
  }, [rawN, procN]);

  const rawToProcIndex = useCallback(
    (rawIndex: number): number => {
      if (procN < 1) return 0;
      if (rawN < 1) return clampInt(rawIndex, 0, Math.max(0, procN - 1));
      if (processingMap) {
        let best = 0;
        let bestDist = Infinity;
        for (let j = 0; j < processingMap.length; j += 1) {
          const dist = Math.abs(processingMap[j] - rawIndex);
          if (dist < bestDist) {
            bestDist = dist;
            best = j;
          }
        }
        return best;
      }
      return clampInt(Math.round((rawIndex / Math.max(1, rawN - 1)) * (procN - 1)), 0, procN - 1);
    },
    [processingMap, rawN, procN],
  );

  const procToRawIndex = useCallback(
    (procIndex: number): number => {
      if (rawN < 1) return 0;
      if (processingMap && processingMap[procIndex] !== undefined) return processingMap[procIndex];
      if (procN < 1) return clampInt(procIndex, 0, Math.max(0, rawN - 1));
      return clampInt(Math.round((procIndex / Math.max(1, procN - 1)) * (rawN - 1)), 0, rawN - 1);
    },
    [processingMap, rawN, procN],
  );

  const safeSource = clampInt(sourceSlice, 0, Math.max(0, rawN - 1 || procN - 1));
  const displayedProcIndex = rawToProcIndex(safeSource);
  const displayedProcRaw =
    view === "preprocessed"
      ? processingMap
        ? (processingMap[displayedProcIndex] ?? procToRawIndex(displayedProcIndex))
        : safeSource
      : safeSource;

  const switchView = (nextView: "raw" | "preprocessed") => {
    if (nextView === view) return;
    if (nextView === "preprocessed") {
      const j = rawToProcIndex(safeSource);
      setSourceSlice(processingMap ? (processingMap[j] ?? procToRawIndex(j)) : procToRawIndex(j));
    } else {
      setSourceSlice(displayedProcRaw);
    }
    setView(nextView);
    track("view_changed", "learn", { view: nextView, surface_detail: `lesson_${lessonId}` }, { case_key: sample?.case_id ?? "" });
  };

  const lastVolumeKeyRef = useRef("");
  useEffect(() => {
    const key = `${sample?.case_id ?? ""}|${plane}|${rawN}|${procN}`;
    if (rawN < 1 && procN < 1) return;
    if (lastVolumeKeyRef.current === key) return;
    lastVolumeKeyRef.current = key;
    setSourceSlice(Math.floor(Math.max(1, rawN || procN) / 2));
  }, [sample, plane, rawN, procN]);

  const shownVolume = view === "raw" ? rawVol : procVol;
  const shownSlice = view === "raw" ? safeSource : displayedProcIndex;
  const shownMax = view === "raw" ? Math.max(0, rawN - 1) : Math.max(0, procN - 1);
  const shownData = view === "raw" ? rawData : procData;

  const changeShownSlice = useCallback(
    (nextShown: number) => {
      if (view === "raw") {
        if (rawN < 1) return;
        const target = clampInt(nextShown, 0, Math.max(0, rawN - 1));
        if (target === safeSource) return;
        setSourceSlice(target);
      } else {
        if (procN < 1) return;
        const targetProc = clampInt(nextShown, 0, Math.max(0, procN - 1));
        if (targetProc === displayedProcIndex) return;
        setSourceSlice(procToRawIndex(targetProc));
      }
      trackOnce("first_slice", "first_slice_changed", "learn", { surface_detail: `lesson_${lessonId}` });
      track("view_changed", "learn", { view: "slice", surface_detail: `lesson_${lessonId}` }, { case_key: sample?.case_id ?? "" });
    },
    [view, rawN, procN, safeSource, displayedProcIndex, procToRawIndex, lessonId, sample],
  );

  const drawnKeyRef = useRef("");
  const handleDrawn = useCallback(() => {
    if (!shownData || !shownVolume) return;
    const key = `${sample?.case_id ?? ""}|${plane}|${view}|${shownSlice}|${shownVolume.nSlices}`;
    if (drawnKeyRef.current === key) return;
    drawnKeyRef.current = key;
    trackOnce("first_image", "first_image_rendered", "learn", { plane, view, surface_detail: `lesson_${lessonId}` }, { case_key: sample?.case_id ?? "" });
    track("image_rendered", "learn", { plane, view }, { case_key: sample?.case_id ?? "" });
  }, [shownData, shownVolume, sample, plane, view, shownSlice, lessonId]);

  const loading = rawRes.loading || procRes.loading || (!rawVol && !rawRes.error) || (!procVol && !procRes.error);
  const error = (rawRes.error ?? procRes.error) as ApiError | null;
  const planeTabs = planes.map((p) => ({ id: p, label: planeName(p), disabled: planes.length < 2 }));
  const viewTabs = [
    { id: "raw", label: "Original" },
    { id: "preprocessed", label: "Processed preview" },
  ];
  const dimsLine =
    rawData && procData
      ? `Original ${rawData.shape[0]}×${rawData.shape[1]}×${rawData.shape[2]} (${rawData.shape[2]}×${rawData.shape[1]} px) → Processed preview ${procData.shape[0]}×${procData.shape[1]}×${procData.shape[2]} (${procData.shape[2]}×${procData.shape[1]} px)`
      : "";
  const meta = procData?.preprocessing ?? rawData?.preprocessing ?? null;
  const metaLine = meta
    ? [
        meta.intensity ? `Intensity: ${String(meta.intensity)}` : null,
        Array.isArray(meta.percentile) ? `Percentiles p${meta.percentile.join("–p")}` : null,
        meta.max_slices ? `At most ${String(meta.max_slices)} slices` : null,
        meta.applied_input_size || meta.input_size ? `Input size ${String(meta.applied_input_size ?? meta.input_size)} px` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const caption =
    view === "raw"
      ? rawData
        ? `Original · slice ${safeSource + 1} of ${rawN}`
        : "Waiting for the original series"
      : procData
        ? `Processed preview · slice ${displayedProcIndex + 1} of ${procN}${rawN > 0 ? ` · from original slice ${displayedProcRaw + 1} of ${rawN}` : ""}`
        : "Waiting for the processed preview";

  return (
    <div className="overflow-hidden rounded-md border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <SegmentedTabs tabs={viewTabs} value={view} onChange={(v) => switchView(v as "raw" | "preprocessed")} ariaLabel="Lesson view" size="sm" />
        <SegmentedTabs tabs={planeTabs} value={plane} onChange={(p) => setPlane(p)} ariaLabel="Lesson plane" size="sm" />
      </div>
      <div className="p-2.5">
        {error && !rawVol && !procVol ? (
          <ErrorPanel
            error={error}
            onRetry={() => {
              rawRes.reload();
              procRes.reload();
            }}
            title="This lesson image could not be loaded"
          />
        ) : (
          <SliceCanvas
            volume={loading && !shownVolume ? null : shownVolume}
            slice={shownSlice}
            onDrawn={handleDrawn}
            ariaLabel={
              shownVolume && shownData
                ? `Simulated knee MRI, ${planeName(plane)} plane, ${view === "raw" ? "original stored slices" : "processed preview"}, slice ${shownSlice + 1} of ${shownVolume.nSlices}.`
                : "Simulated knee MRI preprocessing lesson image loading."
            }
            placeholder={!sample ? "No simulated scan is available in this deployment." : "Loading original and processed previews…"}
            className="max-h-[min(70vw,420px)] sm:max-h-none"
          />
        )}
        <SliceSlider
          id="lesson-preprocessing-range"
          label="Slice"
          value={shownSlice}
          max={shownMax}
          disabled={!shownVolume}
          onChange={changeShownSlice}
          ariaValueText={caption}
        />
        <p className="mt-2 text-[12px] leading-snug text-muted" aria-live="polite">
          <span className="font-medium text-ink">{caption}</span>
          {technical && (
            <span className="ml-1.5 font-mono text-[10px] text-faint">
              {view === "raw" ? "stored raw slices" : "generic preview, not the exact model input"}
            </span>
          )}
        </p>
        {technical && (dimsLine || metaLine) && (
          <div className="mt-2 rounded border border-line bg-surface2/50 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-muted">
            {dimsLine && <p>{dimsLine}</p>}
            {metaLine && <p className="mt-0.5">{metaLine}</p>}
          </div>
        )}
        {!technical && (
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            Resizing changes the pixel detail. Intensity scaling changes brightness and contrast. Keeping fewer slices removes some of the
            stack. The preview is a generic demonstration; the exact model input is shown in the workspace.
          </p>
        )}
        <div className="mt-2.5">
          <Link href="/workspace?view=model" className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline">
            Open the workspace to see Model input <ArrowRight size={12} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ explanation example hook */

function useExplanationExample(caps: CapabilitiesResponse) {
  const ex = caps.explanations.example;
  const galleryPath =
    ex && ex.case_id
      ? `/api/models/${encodeURIComponent(ex.model_id)}/explanations?version=${encodeURIComponent(ex.version)}&case_id=${encodeURIComponent(ex.case_id)}&label=${encodeURIComponent(ex.label)}&plane=${encodeURIComponent(ex.plane)}`
      : null;
  const galleryRes = useApi<ExplanationsResponse>(galleryPath);
  const galleryCurrent = Boolean(
    galleryRes.data && ex && galleryRes.data.model_id === ex.model_id && galleryRes.data.version === ex.version && galleryPath !== null,
  );
  const entryAny = useMemo(() => {
    if (!ex || !galleryRes.data) return null;
    const matches = galleryRes.data.entries.filter((e) => e.case_id === ex.case_id && e.label === ex.label && e.plane === ex.plane);
    return matches.find((e) => e.explain_id === ex.explain_id) ?? matches[0] ?? null;
  }, [ex, galleryRes.data]);
  const entry = entryAny && entryAny.verified === true && entryAny.overlay_available !== false ? entryAny : null;
  const inputPath =
    ex && entry ? `/api/models/${encodeURIComponent(ex.model_id)}/explanations/${encodeURIComponent(entry.explain_id)}/input?version=${encodeURIComponent(ex.version)}` : null;
  const overlayPath =
    ex && entry ? `/api/models/${encodeURIComponent(ex.model_id)}/explanations/${encodeURIComponent(entry.explain_id)}/overlay?version=${encodeURIComponent(ex.version)}` : null;
  const inputRes = useApi<ModelInputResponse>(inputPath);
  const inputData = useMemo(() => {
    if (!ex || !entry || !inputRes.data) return null;
    const d = inputRes.data;
    if (
      d.view !== "model" ||
      d.case_id !== ex.case_id ||
      d.plane !== ex.plane ||
      d.model_id !== ex.model_id ||
      d.version !== ex.version ||
      d.explain_id !== entry.explain_id
    )
      return null;
    return d;
  }, [ex, entry, inputRes.data]);
  return { ex, galleryRes, galleryCurrent, entryAny, entry, inputPath, overlayPath, inputRes, inputData };
}

/* ------------------------------------------------------------------ overlay */

export function OverlayActivity({ caps, lessonId, technical }: ActivityProps) {
  const { ex, galleryRes, galleryCurrent, entryAny, entry, overlayPath, inputRes, inputData } = useExplanationExample(caps);
  const overlayRes = useApi<OverlayResponse>(overlayPath);
  const overlayData = useMemo(() => {
    if (!ex || !entry || !overlayRes.data) return null;
    const d = overlayRes.data;
    if (d.explain_id !== entry.explain_id || d.case_id !== ex.case_id || d.plane !== ex.plane || d.model_id !== ex.model_id || d.version !== ex.version) return null;
    return d;
  }, [ex, entry, overlayRes.data]);

  const pairCheck = useMemo(
    () =>
      verifyPair(inputData, overlayData, {
        caseId: ex?.case_id,
        plane: ex?.plane,
        explainId: entry?.explain_id,
        modelId: ex?.model_id,
        version: ex?.version,
      }),
    [inputData, overlayData, ex, entry],
  );

  const decoded = useMemo(() => safeDecodeSlices(inputData), [inputData]);
  const volume = decoded.volume;
  const decodedOverlay = useMemo<{ overlay: DecodedOverlay | null; error: string | null }>(() => {
    if (!overlayData || !pairCheck.ok) return { overlay: null, error: null };
    try {
      return { overlay: decodeOverlay(overlayData), error: null };
    } catch {
      return { overlay: null, error: "The heatmap data could not be decoded in this browser." };
    }
  }, [overlayData, pairCheck.ok]);
  const verifiedOverlay = useMemo(() => {
    if (!pairCheck.ok || !decodedOverlay.overlay || !overlayMatchesVolume(volume, decodedOverlay.overlay)) return null;
    return decodedOverlay.overlay;
  }, [pairCheck.ok, decodedOverlay.overlay, volume]);
  const overlayReady = Boolean(verifiedOverlay);

  const [overlayOn, setOverlayOn] = useState(false);
  const [slice, setSlice] = useState(0);
  const maxSlice = volume ? Math.max(0, volume.nSlices - 1) : 0;
  const safeSlice = clampInt(slice, 0, maxSlice);
  const volumeKey = volume && inputData ? `${inputData.case_id}|${inputData.plane}|${entry?.explain_id ?? ""}|${volume.nSlices}` : "none";
  const lastKeyRef = useRef("");
  useEffect(() => {
    if (!volume || !inputData) return;
    if (lastKeyRef.current !== volumeKey) {
      lastKeyRef.current = volumeKey;
      const target = entryAny?.target_slice ?? Math.floor(volume.nSlices / 2);
      setSlice(clampInt(target, 0, Math.max(0, volume.nSlices - 1)));
    }
  }, [volume, inputData, volumeKey, entryAny]);

  useEffect(() => {
    if (!overlayReady) setOverlayOn(false);
  }, [overlayReady]);

  const changeSliceByUser = useCallback(
    (next: number) => {
      if (!volume) return;
      const target = clampInt(next, 0, maxSlice);
      if (target === safeSlice) return;
      setSlice(target);
      trackOnce("first_slice", "first_slice_changed", "learn", { surface_detail: `lesson_${lessonId}` });
      track("view_changed", "learn", { view: "slice", surface_detail: `lesson_${lessonId}` });
    },
    [volume, maxSlice, safeSlice, lessonId],
  );

  const drawnKeyRef = useRef("");
  const handleDrawn = useCallback(() => {
    if (!inputData || !volume) return;
    const key = `${volumeKey}|${safeSlice}|${overlayOn && Boolean(verifiedOverlay) ? "overlay" : "plain"}`;
    if (drawnKeyRef.current === key) return;
    drawnKeyRef.current = key;
    trackOnce("first_image", "first_image_rendered", "learn", { plane: inputData.plane, view: "model", surface_detail: `lesson_${lessonId}` });
    if (overlayOn && verifiedOverlay) {
      trackOnce("verified_overlay", "verified_overlay_viewed", "learn", { plane: inputData.plane, view: "model", surface_detail: `lesson_${lessonId}` });
      track("overlay_rendered", "learn", { plane: inputData.plane });
    } else {
      track("image_rendered", "learn", { plane: inputData.plane, view: "model" });
    }
  }, [inputData, volume, volumeKey, safeSlice, overlayOn, verifiedOverlay, lessonId]);

  const statusText = useMemo(() => {
    if (!ex) return "No verified explanation example is included in this deployment. The lesson text and exercise still work.";
    if (galleryRes.loading || (galleryRes.data && !galleryCurrent)) return "Checking that the example explanation is verified…";
    if (galleryRes.error) return `The example explanation could not be loaded: ${galleryRes.error.message}`;
    if (!entryAny) return "No stored heatmap exists for the example on this plane. Open the workspace to try another case.";
    if (entryAny.verified !== true || entryAny.overlay_available === false) {
      return `Heatmap hidden: ${entryAny.alignment_reason ?? "the stored map is not verified for this image."}`;
    }
    if (inputRes.loading || overlayRes.loading) return "Loading the exact model input and its stored heatmap…";
    if (inputRes.error) return `The model input could not be loaded: ${inputRes.error.message}`;
    if (overlayRes.error) return `Heatmap hidden: ${overlayRes.error.message}`;
    if (!inputData || !overlayData) return "Waiting for the exact model input and map for this explanation…";
    if (!pairCheck.ok) return `Heatmap hidden: ${pairCheck.reason}`;
    if (decodedOverlay.error) return `Heatmap hidden: ${decodedOverlay.error}`;
    if (!verifiedOverlay) return "Heatmap hidden: map dimensions do not match the model input.";
    return "Verified: heatmap, model input and slice mapping match.";
  }, [ex, galleryRes.loading, galleryRes.data, galleryCurrent, galleryRes.error, entryAny, entry, inputRes.loading, inputRes.error, overlayRes.loading, overlayRes.error, inputData, overlayData, pairCheck, decodedOverlay.error, verifiedOverlay]);

  const loadingImage = Boolean(ex && entry && (inputRes.loading || overlayRes.loading || (!inputData && !inputRes.error)));
  const retryAll = () => {
    galleryRes.reload();
    inputRes.reload();
    overlayRes.reload();
  };

  return (
    <div className="overflow-hidden rounded-md border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-teal">Exact model input · verified heatmap</span>
        {ex && (
          <span className="truncate font-mono text-[10px] text-faint">
            {ex.model_id} {ex.version}
          </span>
        )}
      </div>
      <div className="p-2.5">
        {(galleryRes.error || inputRes.error || overlayRes.error) && !volume && !galleryRes.loading ? (
          <ErrorPanel
            error={(galleryRes.error ?? inputRes.error ?? overlayRes.error) as ApiError}
            onRetry={retryAll}
            title="This lesson example could not be loaded"
          />
        ) : (
          <SliceCanvas
            volume={loadingImage && !volume ? null : volume}
            slice={safeSlice}
            overlay={overlayOn && verifiedOverlay ? verifiedOverlay : null}
            overlayOn={overlayOn && Boolean(verifiedOverlay)}
            overlayOpacity={0.58}
            onDrawn={handleDrawn}
            ariaLabel={
              volume && inputData
                ? `Exact model input for ${ex?.model_id ?? "model"} ${ex?.version ?? ""}, ${planeName(inputData.plane)} plane, ${modelSliceLabel(inputData.retained_indices, inputData.source_slices, safeSlice)}.${overlayOn && verifiedOverlay ? " Verified heatmap shown." : " Heatmap hidden."}`
                : "Simulated model input lesson image loading."
            }
            placeholder={
              !ex
                ? "No verified overlay example is loaded."
                : !entry && !galleryRes.loading && galleryRes.data
                  ? "No verified heatmap is available for this example."
                  : "Loading the exact model input and verified heatmap…"
            }
            className="max-h-[min(70vw,420px)] sm:max-h-none"
          />
        )}

        {volume && (
          <>
            <SliceSlider
              id="lesson-overlay-range"
              label="Slice"
              value={safeSlice}
              max={maxSlice}
              disabled={false}
              onChange={changeSliceByUser}
              ariaValueText={modelSliceLabel(inputData?.retained_indices, inputData?.source_slices, safeSlice)}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <label
                className={clsx(
                  "inline-flex h-9 items-center gap-1.5 rounded border border-line bg-surface px-2.5 text-[12px] font-medium text-ink",
                  !overlayReady && "cursor-not-allowed opacity-45",
                )}
                title={overlayReady ? "Show the verified heatmap on the exact model input" : "A verified heatmap is not available for this example"}
              >
                <input
                  type="checkbox"
                  checked={overlayOn && Boolean(verifiedOverlay)}
                  disabled={!overlayReady}
                  onChange={(e) => {
                    setOverlayOn(e.target.checked);
                    track("workspace_interaction", "learn", { action: e.target.checked ? "lesson_overlay_on" : "lesson_overlay_off" });
                  }}
                  className="h-4 w-4"
                  data-lesson-overlay-toggle
                />
                <span>Show heatmap</span>
              </label>
              {overlayOn && verifiedOverlay && (
                <div className="flex shrink-0 items-center gap-1.5 text-[10px] text-muted">
                  <span>Low</span>
                  <span
                    className="h-2 w-20 rounded-full border border-line"
                    style={{ background: "linear-gradient(90deg, #000080, #0000ff, #00ffff, #00ff00, #ffff00, #ff0000, #800000)" }}
                    aria-hidden
                  />
                  <span>High model influence</span>
                </div>
              )}
            </div>
            <p className="mt-2 text-[12px] leading-snug text-muted" aria-live="polite">
              <span className="font-medium text-ink">
                {inputData ? modelSliceLabel(inputData.retained_indices, inputData.source_slices, safeSlice) : "Exact model input"}
              </span>
              {technical && inputData && (
                <span className="ml-1.5 font-mono text-[10px] text-faint">
                  {inputData.shape[0]}×{inputData.shape[1]}×{inputData.shape[2]} · {labelName(ex?.label ?? "")}
                </span>
              )}
            </p>
          </>
        )}
        <p className={clsx("mt-2 rounded border px-2.5 py-1.5 text-[11.5px] leading-relaxed", statusText.startsWith("Verified") ? "border-teal/30 bg-teal-soft/40 text-ink" : "border-line bg-surface2/60 text-muted")}>
          {statusText}
        </p>
        {entry && overlayReady && (
          <p className="mt-2 rounded border border-line bg-surface2/50 px-2.5 py-2 text-[11.5px] leading-relaxed text-muted">
            Stored example: <span className="font-medium text-ink">{labelName(entry.label)}</span> on {planeName(entry.plane)} · model score{" "}
            <span className="font-mono text-ink">{(entry.prob * 100).toFixed(1)}%</span> (threshold {(entry.threshold * 100).toFixed(1)}%) · {entry.method} ·{" "}
            {entry.influence_source}
          </p>
        )}
        {!technical && (
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            Turn the heatmap on and move through the slices. Warm colours show regions that influenced the model score. They do not prove an
            injury or explain whether the model was right.
          </p>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ model basics */

export function ModelBasicsActivity({ caps, lessonId, technical }: ActivityProps) {
  const { ex, galleryRes, entryAny, entry, inputRes, inputData } = useExplanationExample(caps);
  const decoded = useMemo(() => safeDecodeSlices(inputData), [inputData]);
  const volume = decoded.volume;
  const [slice, setSlice] = useState(0);
  const maxSlice = volume ? Math.max(0, volume.nSlices - 1) : 0;
  const safeSlice = clampInt(slice, 0, maxSlice);
  const volumeKey = volume && inputData ? `${inputData.case_id}|${inputData.plane}|${entry?.explain_id ?? ""}|${volume.nSlices}` : "none";
  const lastKeyRef = useRef("");
  useEffect(() => {
    if (!volume || !inputData) return;
    if (lastKeyRef.current !== volumeKey) {
      lastKeyRef.current = volumeKey;
      const target = entryAny?.target_slice ?? Math.floor(volume.nSlices / 2);
      setSlice(clampInt(target, 0, Math.max(0, volume.nSlices - 1)));
    }
  }, [volume, inputData, volumeKey, entryAny]);

  const changeSliceByUser = useCallback(
    (next: number) => {
      if (!volume) return;
      const target = clampInt(next, 0, maxSlice);
      if (target === safeSlice) return;
      setSlice(target);
      trackOnce("first_slice", "first_slice_changed", "learn", { surface_detail: `lesson_${lessonId}` });
      track("view_changed", "learn", { view: "slice", surface_detail: `lesson_${lessonId}` });
    },
    [volume, maxSlice, safeSlice, lessonId],
  );

  const drawnKeyRef = useRef("");
  const handleDrawn = useCallback(() => {
    if (!inputData || !volume) return;
    const key = `${volumeKey}|${safeSlice}`;
    if (drawnKeyRef.current === key) return;
    drawnKeyRef.current = key;
    trackOnce("first_image", "first_image_rendered", "learn", { plane: inputData.plane, view: "model", surface_detail: `lesson_${lessonId}` });
    track("image_rendered", "learn", { plane: inputData.plane, view: "model" });
  }, [inputData, volume, volumeKey, safeSlice, lessonId]);

  const loadingImage = Boolean(ex && entry && (inputRes.loading || (!inputData && !inputRes.error)));

  return (
    <div className="overflow-hidden rounded-md border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-teal">One exam · exact model input</span>
        {ex && (
          <span className="truncate font-mono text-[10px] text-faint">
            {ex.model_id} {ex.version}
          </span>
        )}
      </div>
      <div className="grid gap-3 p-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(230px,320px)]">
        <div className="min-w-0">
          {(galleryRes.error || inputRes.error) && !volume && !galleryRes.loading ? (
            <ErrorPanel
              error={(galleryRes.error ?? inputRes.error) as ApiError}
              onRetry={() => {
                galleryRes.reload();
                inputRes.reload();
              }}
              title="This lesson example could not be loaded"
            />
          ) : (
            <SliceCanvas
              volume={loadingImage && !volume ? null : volume}
              slice={safeSlice}
              onDrawn={handleDrawn}
              ariaLabel={
                volume && inputData
                  ? `Exact model input for ${ex?.model_id ?? "model"}, ${planeName(inputData.plane)} plane, ${modelSliceLabel(inputData.retained_indices, inputData.source_slices, safeSlice)}.`
                  : "Simulated model input lesson image loading."
              }
              placeholder={
                !ex
                  ? "No stored model input is included in this deployment."
                  : !entry && !galleryRes.loading && galleryRes.data
                    ? "No verified stored input is available for this example."
                    : "Loading the exact model input…"
              }
              className="max-h-[min(70vw,400px)] sm:max-h-none"
            />
          )}
          {volume && (
            <SliceSlider
              id="lesson-model-range"
              label="Model slice"
              value={safeSlice}
              max={maxSlice}
              disabled={false}
              onChange={changeSliceByUser}
              ariaValueText={modelSliceLabel(inputData?.retained_indices, inputData?.source_slices, safeSlice)}
            />
          )}
          {inputData && (
            <p className="mt-2 text-[12px] leading-snug text-muted" aria-live="polite">
              <span className="font-medium text-ink">{modelSliceLabel(inputData.retained_indices, inputData.source_slices, safeSlice)}</span>
              {technical && (
                <span className="ml-1.5 font-mono text-[10px] text-faint">
                  {inputData.shape[0]}×{inputData.shape[1]}×{inputData.shape[2]} input tensor
                </span>
              )}
            </p>
          )}
        </div>
        <div className="min-w-0 space-y-2">
          <div className="rounded border border-line bg-surface2/50 p-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">Stored exam score</p>
            {entryAny && ex ? (
              <>
                <p className="mt-1 text-[12px] text-muted">
                  Label: <span className="font-medium text-ink">{labelName(entryAny.label)}</span>
                </p>
                <p className="mt-1 font-display text-[28px] font-semibold leading-none text-ink">{(entryAny.prob * 100).toFixed(1)}%</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                  Decision threshold: <span className="font-mono text-ink">{(entryAny.threshold * 100).toFixed(1)}%</span>. The score is for this
                  synthetic exam only.
                </p>
                <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                  The model looked at {volume?.nSlices ?? "the"} resized slices, made a prediction for each slice, then combined them into this
                  one exam-level number.
                </p>
              </>
            ) : (
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                {galleryRes.loading || inputRes.loading ? "Loading the stored example…" : "No stored exam score is available in this deployment."}
              </p>
            )}
          </div>
          {!technical && (
            <p className="text-[11.5px] leading-relaxed text-muted">
              The exam score is a number between 0 and 1. It is not a diagnosis. On this synthetic fixture, a higher score does not mean a real
              injury is present.
            </p>
          )}
          <Link href="/research/model-comparison" className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline">
            See both matched models side by side <ArrowRight size={12} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ aggregation */

const AGG_LABELS = ["abnormal", "acl", "meniscus"] as const;

export function AggregationActivity({ caps, lessonId }: ActivityProps) {
  const ids = caps.matched_comparison.experiment_ids ?? [];
  const path = caps.matched_comparison.available && ids.length > 0 ? `/api/comparison?ids=${encodeURIComponent(ids.join(","))}` : null;
  const res = useApi<ComparisonResponse>(path);
  const [label, setLabel] = useState<string>("abnormal");
  const rows = res.data?.rows ?? [];
  const first = rows[0];
  const second = rows[1];
  const labels = useMemo(() => {
    const keys = first?.per_label ? Object.keys(first.per_label) : [];
    return keys.length > 0 ? keys : [...AGG_LABELS];
  }, [first]);
  useEffect(() => {
    if (labels.length > 0 && !labels.includes(label)) setLabel(labels[0]);
  }, [labels, label]);

  const scoreOf = (row: typeof first | undefined, lbl: string): string => {
    const m = row?.per_label?.[lbl];
    if (!m || typeof m.auroc !== "number") return "—";
    return m.auroc.toFixed(3);
  };

  return (
    <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-[17px] font-semibold text-ink">Compare two exam-level aggregation methods</h3>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Choose a label">
          {labels.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLabel(l)}
              aria-pressed={label === l}
              className={clsx(
                "h-8 rounded border px-2.5 text-[12px] font-medium",
                label === l ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:bg-surface2",
              )}
            >
              {labelName(l)}
            </button>
          ))}
        </div>
      </div>
      {path === null ? (
        <p className="mt-2 text-[12.5px] text-muted">No matched comparison is included in this deployment.</p>
      ) : res.loading && !res.data ? (
        <p className="mt-2 text-[12.5px] text-muted">Loading the stored comparison…</p>
      ) : res.error && !res.data ? (
        <ErrorPanel error={res.error} onRetry={res.reload} title="The matched comparison could not be loaded" />
      ) : first && second ? (
        <>
          <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Stored comparison table, scroll horizontally if needed">
            <table className="w-full min-w-[460px] border-collapse text-left text-[12.5px]">
              <caption className="sr-only">Stored AUROC scores for the two matched synthetic runs</caption>
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
                  <th scope="col" className="py-1.5 pr-2 font-semibold">Method</th>
                  <th scope="col" className="py-1.5 pr-2 font-semibold">Aggregation</th>
                  <th scope="col" className="py-1.5 pr-2 font-semibold">{labelName(label)} AUROC</th>
                </tr>
              </thead>
              <tbody>
                {[first, second].map((r) => (
                  <tr key={r.run_id} className="border-b border-line/70">
                    <td className="py-2 pr-2 font-medium text-ink">{r.name}</td>
                    <td className="py-2 pr-2 font-mono text-[11.5px] text-muted">{r.aggregation ?? "—"}</td>
                    <td className="py-2 pr-2 font-mono text-ink">{scoreOf(r, label)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
            Source: stored matched comparison on the synthetic fixture ({first.n_eval_exams ?? "small"} evaluation exams, seed {first.seed ?? "—"}).
            AUROC near 0.5 means chance ranking. These numbers show that the software pipeline runs; they do not show clinical usefulness, and one
            seed on 12 synthetic exams cannot establish which method is better.
          </p>
        </>
      ) : (
        <p className="mt-2 text-[12.5px] text-muted">The stored comparison does not contain two rows for this deployment.</p>
      )}
      <Link href="/research/model-comparison" className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline">
        Open Model Comparison <ArrowRight size={12} aria-hidden />
      </Link>
    </div>
  );
}

/* ------------------------------------------------------------------ modality challenge */

const MODALITY_CARDS: Array<{ id: string; text: string; answer: "mri" | "ct" | "xray"; why: string }> = [
  { id: "magnet", text: "Uses a strong magnet and radiofrequency pulses, with no ionising radiation.", answer: "mri", why: "MRI uses magnetic fields and radio waves. It does not use X-rays." },
  { id: "hu", text: "Measures how strongly tissue attenuates X-rays and reports values in Hounsfield units.", answer: "ct", why: "CT reconstructs X-ray attenuation values. Water is about 0 HU and air about −1000 HU." },
  { id: "projection", text: "Produces one 2D projection image of a body part, where left and right or front and back overlap.", answer: "xray", why: "A plain X-ray is a 2D projection: structures along the beam path lie on top of each other." },
  { id: "rotate", text: "A scanner rotates around the body and reconstructs cross-sectional slices.", answer: "ct", why: "CT acquires projections from many angles and reconstructs axial slices." },
  { id: "weighting", text: "Tissue contrast depends on pulse settings such as T1 or T2 weighting.", answer: "mri", why: "T1 and T2 are MRI pulse-sequence settings. They change which tissues look bright or dark." },
  { id: "firstline", text: "Often the first quick image taken after a suspected fracture.", answer: "xray", why: "Plain X-ray is fast and widely used first for suspected fractures, though some fractures need CT or MRI." },
];

export function ModalityMatchActivity({ lessonId }: ActivityProps) {
  const answers = ["mri", "ct", "xray"] as const;
  const labels: Record<string, string> = { mri: "MRI", ct: "CT", xray: "X-ray" };
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const correctCount = MODALITY_CARDS.filter((c) => picked[c.id] === c.answer).length;
  const allAnswered = MODALITY_CARDS.every((c) => picked[c.id]);

  return (
    <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-[17px] font-semibold text-ink">Property challenge: which modality fits?</h3>
        <span className="text-[11.5px] text-muted">{Object.keys(picked).length} of {MODALITY_CARDS.length} answered</span>
      </div>
      <div className="mt-3 grid gap-2.5 md:grid-cols-2">
        {MODALITY_CARDS.map((card) => {
          const choice = picked[card.id];
          const good = checked && choice === card.answer;
          const bad = checked && choice && choice !== card.answer;
          return (
            <div
              key={card.id}
              className={clsx(
                "rounded border p-3",
                good ? "border-teal/60 bg-teal-soft/40" : bad ? "border-warn/60 bg-warn-soft/40" : "border-line bg-surface2/30",
              )}
            >
              <p className="text-[12.5px] leading-relaxed text-ink">{card.text}</p>
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={card.text}>
                {answers.map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={choice === a}
                    onClick={() => {
                      setPicked((p) => ({ ...p, [card.id]: a }));
                      setChecked(false);
                    }}
                    className={clsx(
                      "h-8 min-w-[58px] rounded border px-2.5 text-[12px] font-medium",
                      choice === a ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:bg-surface2",
                    )}
                  >
                    {labels[a]}
                  </button>
                ))}
              </div>
              {checked && (
                <p className="mt-2 text-[11.5px] leading-relaxed text-ink" aria-live="polite">
                  {good ? "Correct. " : choice ? `Not quite. The answer is ${labels[card.answer]}. ` : `Not answered. The answer is ${labels[card.answer]}. `}
                  {card.why}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setChecked(true);
            track("practice_answered", "learn", { lesson: lessonId, correct: correctCount === MODALITY_CARDS.length });
          }}
          disabled={!allAnswered}
          className="inline-flex h-9 items-center gap-1.5 rounded bg-ink px-3 text-[12.5px] font-medium text-bg disabled:opacity-40"
        >
          <CheckCircle2 size={14} aria-hidden /> Check answers
        </button>
        <button
          type="button"
          onClick={() => {
            setPicked({});
            setChecked(false);
          }}
          className="inline-flex h-9 items-center gap-1 rounded border border-line px-2.5 text-[12.5px] text-ink hover:bg-surface2"
        >
          <RotateCcw size={13} aria-hidden /> Try again
        </button>
        {checked && (
          <span className="text-[12px] font-medium text-ink" aria-live="polite">
            {correctCount} of {MODALITY_CARDS.length} correct
          </span>
        )}
      </div>
      <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
        This lesson uses simulated MRI-style images only; it does not use real CT, MRI or X-ray images as lesson inputs. Separate public normal-anatomy reference images are available on the Reference images page.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ evidence check */

const EVIDENCE_CLAIMS: Array<{ id: string; text: string; supported: boolean; why: string }> = [
  { id: "pipeline", text: "The software pipeline runs end to end on the synthetic fixture.", supported: true, why: "The stored experiments, scores and overlays come from real runs on the synthetic fixture." },
  { id: "clinical", text: "The models are ready for clinical diagnosis.", supported: false, why: "No real patient data, external validation, reader study or regulatory review has been done." },
  { id: "heatmap", text: "A heatmap proves where a tear is located.", supported: false, why: "A heatmap shows which input regions influenced a label score. It is not an injury map." },
  { id: "external", text: "External validation on real, licensed data is still needed before clinical claims.", supported: true, why: "Generalisation to real scans and other sites must be tested before any clinical claim." },
  { id: "generalise", text: "Scores on this small synthetic fixture generalise to real patients.", supported: false, why: "Synthetic phantoms are simpler than real anatomy and pathology. Scores do not transfer automatically." },
  { id: "shortcuts", text: "A heatmap can reflect a dataset artefact or shortcut rather than anatomy.", supported: true, why: "Models can learn spurious cues in the data. That is one reason external review is needed." },
];

export function EvidenceCheckActivity({ lessonId }: ActivityProps) {
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [checked, setChecked] = useState(false);
  const allAnswered = EVIDENCE_CLAIMS.every((c) => typeof picked[c.id] === "boolean");
  const correctCount = EVIDENCE_CLAIMS.filter((c) => picked[c.id] === c.supported).length;

  return (
    <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-[17px] font-semibold text-ink">Evidence check: supported or not supported?</h3>
        <span className="text-[11.5px] text-muted">{Object.keys(picked).length} of {EVIDENCE_CLAIMS.length} answered</span>
      </div>
      <div className="mt-3 grid gap-2.5 md:grid-cols-2">
        {EVIDENCE_CLAIMS.map((claim) => {
          const choice = picked[claim.id];
          const good = checked && choice === claim.supported;
          const bad = checked && typeof choice === "boolean" && choice !== claim.supported;
          return (
            <div
              key={claim.id}
              className={clsx(
                "rounded border p-3",
                good ? "border-teal/60 bg-teal-soft/40" : bad ? "border-warn/60 bg-warn-soft/40" : "border-line bg-surface2/30",
              )}
            >
              <p className="text-[12.5px] leading-relaxed text-ink">{claim.text}</p>
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={claim.text}>
                <button
                  type="button"
                  aria-pressed={choice === true}
                  onClick={() => {
                    setPicked((p) => ({ ...p, [claim.id]: true }));
                    setChecked(false);
                  }}
                  className={clsx(
                    "min-h-9 rounded border px-2.5 text-left text-[12px] font-medium",
                    choice === true ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:bg-surface2",
                  )}
                >
                  Supported by the synthetic demo
                </button>
                <button
                  type="button"
                  aria-pressed={choice === false}
                  onClick={() => {
                    setPicked((p) => ({ ...p, [claim.id]: false }));
                    setChecked(false);
                  }}
                  className={clsx(
                    "min-h-9 rounded border px-2.5 text-left text-[12px] font-medium",
                    choice === false ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:bg-surface2",
                  )}
                >
                  Not supported
                </button>
              </div>
              {checked && (
                <p className="mt-2 text-[11.5px] leading-relaxed text-ink" aria-live="polite">
                  {good ? "Correct. " : typeof choice === "boolean" ? `Not quite. This claim is ${claim.supported ? "supported" : "not supported"}. ` : `Not answered. This claim is ${claim.supported ? "supported" : "not supported"}. `}
                  {claim.why}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setChecked(true);
            track("practice_answered", "learn", { lesson: lessonId, correct: correctCount === EVIDENCE_CLAIMS.length });
          }}
          disabled={!allAnswered}
          className="inline-flex h-9 items-center gap-1.5 rounded bg-ink px-3 text-[12.5px] font-medium text-bg disabled:opacity-40"
        >
          <CheckCircle2 size={14} aria-hidden /> Check answers
        </button>
        <button
          type="button"
          onClick={() => {
            setPicked({});
            setChecked(false);
          }}
          className="inline-flex h-9 items-center gap-1 rounded border border-line px-2.5 text-[12.5px] text-ink hover:bg-surface2"
        >
          <RotateCcw size={13} aria-hidden /> Try again
        </button>
        {checked && (
          <span className="text-[12px] font-medium text-ink" aria-live="polite">
            {correctCount} of {EVIDENCE_CLAIMS.length} correct
          </span>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ anatomy activity */

const ANATOMY_PRESETS: Record<string, string[]> = {
  anatomy_basics: ["knee_joint", "patella", "wrist", "femur"],
  joints: ["knee_joint", "ligaments", "menisci", "cartilage", "tendons", "patella"],
};

export function AnatomyActivity({ lessonId }: ActivityProps) {
  const res = useApi<AnatomyResponse>("/api/anatomy");
  const structures = useMemo(() => res.data?.structures ?? [], [res.data]);
  const presets = ANATOMY_PRESETS[lessonId] ?? ANATOMY_PRESETS.anatomy_basics;
  const availablePresets = presets.filter((id) => structures.some((s) => s.id === id));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<BodyView>("anterior");
  const activeId = selectedId ?? availablePresets[0] ?? structures[0]?.id ?? null;
  const structure = useMemo(() => structures.find((s) => s.id === activeId) ?? null, [structures, activeId]);
  const edu = activeId ? educationFor(activeId) : null;

  const select = (id: string) => {
    setSelectedId(id);
    track("anatomy_view", "learn", { surface_detail: `lesson_${lessonId}` });
  };

  if (res.loading && !res.data) {
    return <p className="rounded-md border border-line bg-surface p-4 text-[12.5px] text-muted">Loading the anatomy explorer data…</p>;
  }
  if (res.error && !res.data) {
    return <ErrorPanel error={res.error} onRetry={res.reload} title="Anatomy data could not be loaded" />;
  }

  return (
    <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-[17px] font-semibold text-ink">Explore the structures on the body map</h3>
        <SegmentedTabs
          tabs={[
            { id: "anterior", label: "Anterior" },
            { id: "posterior", label: "Posterior" },
          ]}
          value={view}
          onChange={(v) => setView(v as BodyView)}
          ariaLabel="Body map view"
          size="sm"
        />
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-[minmax(200px,260px)_minmax(0,1fr)]">
        <div className="min-w-0">
          {structure && (
            <BodyMap
              structures={structures}
              selectedId={activeId}
              onSelect={(id) => select(id)}
              view={view}
              regionFilter="all"
            />
          )}
          <p className="mt-1 text-center text-[10.5px] leading-snug text-faint">Schematic map for navigation only. Not an anatomical atlas.</p>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Choose a structure to inspect">
            {availablePresets.map((id) => {
              const s = structures.find((x) => x.id === id);
              if (!s) return null;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={activeId === id}
                  onClick={() => select(id)}
                  className={clsx(
                    "h-9 rounded border px-2.5 text-[12px] font-medium",
                    activeId === id ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:bg-surface2",
                  )}
                >
                  {s.name}
                </button>
              );
            })}
          </div>
          {structure ? (
            <div className="mt-2.5 space-y-2 text-[12.5px] leading-relaxed">
              <div>
                <h4 className="font-display text-[18px] font-semibold leading-snug text-ink">{structure.name}</h4>
                <p className="text-[11.5px] text-muted">
                  {structure.latin_name ? <span className="italic">{structure.latin_name}</span> : null}
                  {structure.latin_name ? " · " : ""}
                  {structure.coverage.label}
                </p>
              </div>
              {edu ? (
                <>
                  <p><span className="font-medium text-ink">Common name:</span> {edu.common_name}</p>
                  <p><span className="font-medium text-ink">Location:</span> {edu.location}</p>
                  <p><span className="font-medium text-ink">Function:</span> {edu.function}</p>
                  {edu.articulations.length > 0 && (
                    <p><span className="font-medium text-ink">Articulates with:</span> {edu.articulations.join(", ").replace(/_/g, " ")}</p>
                  )}
                  <p><span className="font-medium text-ink">Biomechanics:</span> {edu.biomechanics}</p>
                  <p><span className="font-medium text-ink">Imaging:</span> {edu.imaging_examples}</p>
                </>
              ) : (
                <p className="text-muted">{structure.description}</p>
              )}
              {structure.related.length > 0 && (
                <div>
                  <p className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">Related structures</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {structure.related
                      .map((rid) => structures.find((s) => s.id === rid))
                      .filter((s): s is NonNullable<typeof s> => Boolean(s))
                      .slice(0, 6)
                      .map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => select(s.id)}
                          className="rounded border border-line bg-surface px-2 py-1 text-[11.5px] text-ink hover:border-line-strong hover:bg-surface2"
                        >
                          {s.name}
                        </button>
                      ))}
                  </div>
                </div>
              )}
              <p className="text-[11px] leading-relaxed text-muted">
                Educational notes are general summaries and have not been medically reviewed.
              </p>
              <Link
                href={`/anatomy?structure=${encodeURIComponent(structure.id)}`}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
              >
                Open {structure.name} in the Anatomy Explorer <ArrowRight size={12} aria-hidden />
              </Link>
            </div>
          ) : (
            <p className="mt-2 text-[12.5px] text-muted">Select a structure on the map.</p>
          )}
        </div>
      </div>
      {res.data && (
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
          {res.data.stats.structures} structures are indexed. Only structures marked with an available view have a viewable image in this
          deployment.
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ no-activity fallback */

export function NoActivity({ text }: { text: string }) {
  return (
    <div className="rounded-md border border-line bg-surface p-4 text-[12.5px] leading-relaxed text-muted">
      <XCircle size={14} className="mr-1.5 inline text-muted" aria-hidden />
      {text}
    </div>
  );
}
