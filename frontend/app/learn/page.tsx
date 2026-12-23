"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Lightbulb, RotateCcw, TriangleAlert } from "lucide-react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { ErrorPanel, LoadingBlock } from "@/components/ui/States";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { SliceCanvas } from "@/components/learn/SliceCanvas";
import { useApi, usePageView } from "@/lib/hooks";
import { track, trackOnce } from "@/lib/analytics";
import { decodeOverlay, decodeSlices, type DecodedOverlay, type DecodedVolume } from "@/lib/decode";
import type { ApiError, ExplanationsResponse, ModelInputResponse, OverlayResponse, SlicesResponse } from "@/lib/api";
import type { CapabilitiesResponse } from "@/lib/releaseTypes";
import { labelName, planeName } from "@/lib/labels";
import { verifyPair } from "@/lib/alignment";
import { modelSliceLabel } from "@/lib/alignment";
import { overlayMatchesVolume } from "@/lib/viewerGeometry";
import {
  ANSWER_IDS,
  EMPTY_PROGRESS,
  LEARN_STORAGE_KEY,
  LEARN_PROGRESS_VERSION,
  LESSON_IDS,
  isLessonCorrect,
  sanitizeProgress,
  withAnswer,
  withCompleted,
  type LearnProgress,
  type LessonId,
} from "@/lib/learnProgress";

// Inlined at build time so the default public static build drops the atlas wording.
const ATLAS_PREVIEW_ENABLED =
  process.env.NEXT_PUBLIC_ATLAS_PREVIEW === "1" || process.env.NEXT_PUBLIC_EDUCATION_STATIC !== "1";

/* ------------------------------------------------------------------ lesson content */

const LESSON_TITLES: Record<LessonId, string> = {
  slices: "What changes between slices?",
  preprocessing: "What did preprocessing change?",
  overlay: "What does the overlay tell you?",
};

const LESSON_SHORT: Record<LessonId, string> = {
  slices: "Slices",
  preprocessing: "Preprocessing",
  overlay: "Heatmap",
};

const LESSON_GOALS: Record<LessonId, string> = {
  slices: "Move through one knee series and switch plane. See the difference between moving through a stack and loading another series.",
  preprocessing: "Compare the same source slice before and after preprocessing, read the real dimensions, and ask what information may be lost.",
  overlay: "Show a verified heatmap on the exact model input, then decide what the highlighted region can and cannot establish.",
};

interface QuizOption {
  id: string;
  label: string;
}

interface LessonQuizContent {
  question: string;
  options: QuizOption[];
  correct: string;
  feedback: Record<string, string>;
  success: string;
}

/**
 * Options are listed in ANSWER_IDS order, so the correct answer sits at a
 * different position in each lesson (0, 2, 3). IDs are semantic and stable.
 */
const QUIZZES: Record<LessonId, LessonQuizContent> = {
  slices: {
    question: "You moved the slice slider. What changed?",
    options: [
      { id: "same-plane", label: "The same plane stayed open and the slice position moved." },
      { id: "new-plane", label: "The scan switched to a different anatomical plane." },
      { id: "both-same-stack", label: "Both the plane and the slice position stayed the same." },
      { id: "other-patient", label: "A different examination was loaded." },
    ],
    correct: "same-plane",
    feedback: {
      "same-plane": "Yes. The slider moves through slices of one series. Switching plane loads a different series, and a different exam is a different case.",
      "new-plane": "Not quite. Plane buttons change the series. The slice slider stays inside the current plane.",
      "both-same-stack": "Not quite. The slice position did change while the plane stayed the same.",
      "other-patient": "Not quite. The examination stayed the same. Only the slice position moved.",
    },
    success: "The slider moves inside one series; changing plane loads another series.",
  },
  preprocessing: {
    question: "What can preprocessing change about the same source slice?",
    options: [
      { id: "format-only", label: "Only the file format changes; the image is otherwise identical." },
      { id: "diagnosis-removed", label: "It removes any diagnosis information from the scan." },
      { id: "detail-intensity-slices", label: "Spatial detail, intensity range and the number of slices can all change." },
      { id: "brighter-only", label: "It only makes the image brighter." },
    ],
    correct: "detail-intensity-slices",
    feedback: {
      "format-only": "Not quite. Preprocessing resizes, rescales intensities and can keep fewer slices, not just change the format.",
      "diagnosis-removed": "Not quite. Preprocessing is arithmetic on pixels. It does not know or remove a diagnosis.",
      "detail-intensity-slices": "Yes. Resizing changes spatial detail, percentile scaling changes intensity, and even subsampling keeps fewer slices.",
      "brighter-only": "Not quite. Intensity scaling is only one of several changes; resizing and slice subsampling also happen.",
    },
    success: "Preprocessing changes spatial detail, intensity range and the number of slices.",
  },
  overlay: {
    question: "What does the heatmap tell you?",
    options: [
      { id: "injury-location", label: "It marks the exact location of an injury." },
      { id: "brightest-pixel", label: "It marks the brightest pixel in the original scan." },
      { id: "score-above-half", label: "It marks every region that pushed the score above 0.5." },
      { id: "sensitivity-not-injury", label: "It shows which regions influenced this score; it does not confirm an injury." },
    ],
    correct: "sensitivity-not-injury",
    feedback: {
      "injury-location": "Not quite. A heatmap shows model sensitivity, not a verified injury location.",
      "brightest-pixel": "Not quite. Heatmap values come from the model's gradient signal, not raw pixel brightness.",
      "score-above-half": "Not quite. It does not trace a decision boundary. It shows which image regions most influenced the score for this label.",
      "sensitivity-not-injury": "Yes. The colors show what influenced this model's score. They cannot confirm an injury or make a diagnosis.",
    },
    success: "A heatmap shows what influenced this model's score, not where an injury is.",
  },
};

/** Mirror of research/preprocessing/transforms.py select_slices() for display only. */
function retainedRawIndices(n: number, k: number): number[] | null {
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

function loadStoredProgress(): LearnProgress {
  if (typeof window === "undefined") return EMPTY_PROGRESS;
  try {
    const raw = window.localStorage.getItem(LEARN_STORAGE_KEY);
    if (!raw) return EMPTY_PROGRESS;
    return sanitizeProgress(JSON.parse(raw));
  } catch {
    return EMPTY_PROGRESS;
  }
}

function storeProgress(progress: LearnProgress): void {
  try {
    window.localStorage.setItem(LEARN_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage may be blocked; progress still works for this page view */
  }
}

function safeDecodeSlices(resp: SlicesResponse | null): { volume: DecodedVolume | null; error: string | null } {
  if (!resp) return { volume: null, error: null };
  try {
    return { volume: decodeSlices(resp), error: null };
  } catch {
    return { volume: null, error: "The slice data could not be decoded in this browser." };
  }
}

/* ------------------------------------------------------------------ shared quiz */

function LessonQuiz({ lesson, progress, onAnswer }: { lesson: LessonId; progress: LearnProgress; onAnswer: (answerId: string) => void }) {
  const quiz = QUIZZES[lesson];
  const selected = progress.answers[lesson] ?? null;
  const completed = Boolean(progress.completed[lesson]);
  const selectedCorrect = selected ? isLessonCorrect(lesson, selected) : false;
  const feedback = selected ? quiz.feedback[selected] : null;

  return (
    <section aria-label={`Exercise: ${quiz.question}`} className="rounded-md border border-line bg-surface p-3.5 sm:p-4" data-lesson-quiz={lesson}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">One active exercise</span>
        {completed && (
          <span className="inline-flex items-center gap-1 rounded-full border border-teal/40 bg-teal-soft/60 px-2 py-0.5 text-[10.5px] font-medium text-ink">
            <CheckCircle2 size={11} aria-hidden /> Completed
          </span>
        )}
      </div>
      <h3 className="mt-1.5 font-display text-[17px] font-semibold leading-snug text-ink">{quiz.question}</h3>
      <div className="mt-2.5 grid gap-1.5" role="radiogroup" aria-label={quiz.question}>
        {quiz.options.map((opt) => {
          const chosen = selected === opt.id;
          const good = chosen && selectedCorrect;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={chosen}
              data-answer-id={opt.id}
              onClick={() => onAnswer(opt.id)}
              className={clsx(
                "rounded border px-3 py-2 text-left text-[12.5px] leading-snug transition-colors",
                good
                  ? "border-teal bg-teal-soft/70 text-ink"
                  : chosen
                    ? "border-warn bg-warn-soft/60 text-ink"
                    : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface2/50",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="min-h-[1px]">
        {feedback && (
          <p className={clsx("mt-2.5 rounded border-l-2 px-3 py-2 text-[12.5px] leading-relaxed", selectedCorrect ? "border-l-success bg-success-soft/50" : "border-l-warn bg-warn-soft/50")}>
            {feedback}
            {selectedCorrect && completed && <span className="mt-1 block font-medium text-ink">Lesson complete — saved in this browser.</span>}
            {!selectedCorrect && <span className="mt-1 block font-medium text-ink">Try another option.</span>}
          </p>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ lesson 1: slices */

function SlicesLesson({
  caps,
  progress,
  onAnswer,
}: {
  caps: CapabilitiesResponse;
  progress: LearnProgress;
  onAnswer: (answerId: string) => void;
}) {
  const sample = caps.sample_case;
  const planes = sample?.planes_available ?? [];
  const initialPlane = planes.includes("sagittal") ? "sagittal" : (planes[0] ?? "sagittal");
  const [plane, setPlane] = useState(initialPlane);
  const [slice, setSlice] = useState(0);
  const rawPath = sample ? `/api/research-cases/${encodeURIComponent(sample.case_id)}/slices?plane=${encodeURIComponent(plane)}&view=raw` : null;
  const rawRes = useApi<SlicesResponse>(rawPath);
  const rawData = useMemo(() => {
    if (!sample || !rawRes.data) return null;
    const d = rawRes.data;
    if (d.case_id !== sample.case_id || d.plane !== plane || d.view !== "raw") return null;
    return d;
  }, [sample, rawRes.data, plane]);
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

  const drawnKeyRef = useRef("");
  const handleDrawn = useCallback(() => {
    if (!rawData || !volume) return;
    const key = `${volumeKey}|${safeSlice}`;
    if (drawnKeyRef.current === key) return;
    drawnKeyRef.current = key;
    trackOnce("first_image", "first_image_rendered", "learn", { plane, view: "raw", surface_detail: "lesson_slices" });
    track("image_rendered", "learn", { plane, view: "raw" });
  }, [rawData, volume, volumeKey, safeSlice, plane]);

  const changeSliceByUser = useCallback(
    (next: number) => {
      if (!volume) return;
      const target = clampInt(next, 0, maxSlice);
      if (target === safeSlice) return;
      setSlice(target);
      trackOnce("first_slice", "first_slice_changed", "learn", { surface_detail: "lesson_slices" });
      track("view_changed", "learn", { view: "slice", surface_detail: "lesson_slices" });
    },
    [volume, maxSlice, safeSlice],
  );

  const planeTabs = planes.map((p) => ({ id: p, label: planeName(p), disabled: planes.length < 2 }));
  const dims = rawData ? `${rawData.shape[0]} slices · ${rawData.shape[2]}×${rawData.shape[1]} px` : "";

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)] lg:gap-6">
      <div className="min-w-0">
        <div className="overflow-hidden rounded-md border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
            <SegmentedTabs tabs={planeTabs} value={plane} onChange={(p) => setPlane(p)} ariaLabel="Lesson plane" size="sm" />
            <span className="font-mono text-[10px] text-faint">{sample ? `Exam ${sample.exam_id} · simulated scan` : "simulated scan"}</span>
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
                placeholder={!sample ? "No simulated scan is available in this deployment." : rawRes.loading || decoded.error ? "Loading the simulated knee series…" : "No slice loaded."}
                className="max-h-[min(74vw,430px)] sm:max-h-none"
              />
            )}
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => changeSliceByUser(safeSlice - 1)}
                disabled={!volume || safeSlice <= 0}
                aria-label="Previous slice"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:pointer-events-none disabled:opacity-35"
              >
                <ChevronLeft size={16} aria-hidden />
              </button>
              <label htmlFor="lesson-slices-range" className="sr-only">
                Slice
              </label>
              <input
                id="lesson-slices-range"
                type="range"
                min={0}
                max={maxSlice}
                step={1}
                value={safeSlice}
                onChange={(e) => changeSliceByUser(Number(e.target.value))}
                disabled={!volume || maxSlice === 0}
                aria-valuetext={`Slice ${safeSlice + 1} of ${volume?.nSlices ?? 0}`}
                className="h-1.5 min-w-0 flex-1 cursor-pointer"
                style={{ accentColor: "var(--teal)" }}
              />
              <button
                type="button"
                onClick={() => changeSliceByUser(safeSlice + 1)}
                disabled={!volume || safeSlice >= maxSlice}
                aria-label="Next slice"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:pointer-events-none disabled:opacity-35"
              >
                <ChevronRight size={16} aria-hidden />
              </button>
              <span className="tnum w-[70px] shrink-0 text-right font-mono text-[11px] text-ink">{volume ? `${safeSlice + 1} / ${volume.nSlices}` : "—"}</span>
            </div>
            <p className="mt-2 text-[11.5px] leading-snug text-muted" aria-live="polite">
              <span className="font-medium text-ink">
                {rawData ? `${planeName(plane)} · slice ${safeSlice + 1} of ${rawData.shape[0]}` : "Waiting for the series"}
              </span>
              {dims && <span className="ml-1.5 font-mono text-[10px] text-faint">{dims} · stored raw slices</span>}
            </p>
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-3">
        <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
          <h2 className="font-display text-[20px] font-semibold leading-snug text-ink">{LESSON_TITLES.slices}</h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{LESSON_GOALS.slices}</p>
          <ul className="mt-2.5 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
            <li className="flex items-start gap-2">
              <Lightbulb size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
              <span>Drag the slider or use the arrow buttons. The image stays in the same plane and shows the next slice of the same stack.</span>
            </li>
            <li className="flex items-start gap-2">
              <Lightbulb size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
              <span>Choose <span className="font-medium text-ink">Coronal</span> or <span className="font-medium text-ink">Axial</span> to load a different series of the same examination. The slice counter starts again.</span>
            </li>
            <li className="flex items-start gap-2">
              <Lightbulb size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
              <span>This is a computer-generated phantom, not a patient scan. The dark background and bright shapes are synthetic.</span>
            </li>
          </ul>
        </div>
        <LessonQuiz lesson="slices" progress={progress} onAnswer={onAnswer} />
        <LessonNotes>
          Background reading: Bien N, Rajpurkar P, Ball RL, et al. Deep-learning-assisted diagnosis for knee magnetic resonance imaging:
          development and retrospective validation of MRNet. <em>PLoS Medicine</em> 2018;15(11):e1002699. All images here come from the
          project&apos;s computer-generated synthetic fixture, not from MRNet.
        </LessonNotes>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ lesson 2: preprocessing */

function PreprocessingLesson({
  caps,
  progress,
  onAnswer,
}: {
  caps: CapabilitiesResponse;
  progress: LearnProgress;
  onAnswer: (answerId: string) => void;
}) {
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
  // The processed slice shown may be the nearest retained source slice when the raw slice was subsampled away.
  const displayedProcRaw = view === "preprocessed" ? (processingMap ? (processingMap[displayedProcIndex] ?? procToRawIndex(displayedProcIndex)) : safeSource) : safeSource;
  const switchView = (nextView: "raw" | "preprocessed") => {
    if (nextView === view) return;
    if (nextView === "preprocessed") {
      const j = rawToProcIndex(safeSource);
      setSourceSlice(processingMap ? (processingMap[j] ?? procToRawIndex(j)) : procToRawIndex(j));
    } else {
      setSourceSlice(displayedProcRaw);
    }
    setView(nextView);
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
      trackOnce("first_slice", "first_slice_changed", "learn", { surface_detail: "lesson_preprocessing" });
      track("view_changed", "learn", { view: "slice", surface_detail: "lesson_preprocessing" });
    },
    [view, rawN, procN, safeSource, displayedProcIndex, procToRawIndex],
  );

  const drawnKeyRef = useRef("");
  const handleDrawn = useCallback(() => {
    if (!shownData || !shownVolume) return;
    const key = `${sample?.case_id ?? ""}|${plane}|${view}|${shownSlice}|${shownVolume.nSlices}`;
    if (drawnKeyRef.current === key) return;
    drawnKeyRef.current = key;
    trackOnce("first_image", "first_image_rendered", "learn", { plane, view, surface_detail: "lesson_preprocessing" });
    track("image_rendered", "learn", { plane, view });
  }, [shownData, shownVolume, sample, plane, view, shownSlice]);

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
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)] lg:gap-6">
      <div className="min-w-0">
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
                className="max-h-[min(74vw,430px)] sm:max-h-none"
              />
            )}
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => changeShownSlice(shownSlice - 1)}
                disabled={!shownVolume || shownSlice <= 0}
                aria-label="Previous slice"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:pointer-events-none disabled:opacity-35"
              >
                <ChevronLeft size={16} aria-hidden />
              </button>
              <label htmlFor="lesson-preprocessing-range" className="sr-only">
                Slice
              </label>
              <input
                id="lesson-preprocessing-range"
                type="range"
                min={0}
                max={shownMax}
                step={1}
                value={clampInt(shownSlice, 0, Math.max(0, shownMax))}
                onChange={(e) => changeShownSlice(Number(e.target.value))}
                disabled={!shownVolume || shownMax === 0}
                aria-valuetext={`${caption}`}
                className="h-1.5 min-w-0 flex-1 cursor-pointer"
                style={{ accentColor: "var(--teal)" }}
              />
              <button
                type="button"
                onClick={() => changeShownSlice(shownSlice + 1)}
                disabled={!shownVolume || shownSlice >= shownMax}
                aria-label="Next slice"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:pointer-events-none disabled:opacity-35"
              >
                <ChevronRight size={16} aria-hidden />
              </button>
              <span className="tnum w-[70px] shrink-0 text-right font-mono text-[11px] text-ink">
                {shownVolume ? `${shownSlice + 1} / ${shownVolume.nSlices}` : "—"}
              </span>
            </div>
            <p className="mt-2 text-[11.5px] leading-snug text-muted" aria-live="polite">
              <span className="font-medium text-ink">{caption}</span>
              <span className="ml-1.5 hidden font-mono text-[10px] text-faint sm:inline">{view === "raw" ? "stored raw slices" : "generic preview, not the exact model input"}</span>
            </p>
            {(dimsLine || metaLine) && (
              <div className="mt-2 rounded border border-line bg-surface2/50 px-2.5 py-1.5 font-mono text-[10px] leading-relaxed text-muted">
                {dimsLine && <p>{dimsLine}</p>}
                {metaLine && <p className="mt-0.5">{metaLine}</p>}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-3">
        <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
          <h2 className="font-display text-[20px] font-semibold leading-snug text-ink">{LESSON_TITLES.preprocessing}</h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{LESSON_GOALS.preprocessing}</p>
          <ul className="mt-2.5 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
            <li className="flex items-start gap-2">
              <Lightbulb size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
              <span>Switch between <span className="font-medium text-ink">Original</span> and <span className="font-medium text-ink">Processed preview</span>. Both stay on the same source slice: the preview keeps fewer slices, so its counter and dimensions differ.</span>
            </li>
            <li className="flex items-start gap-2">
              <Lightbulb size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
              <span>Preprocessing can change spatial detail (resize), intensity range (clipping and scaling) and the number of slices kept (even subsampling).</span>
            </li>
            <li className="flex items-start gap-2">
              <Lightbulb size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
              <span>This preview is generic. The exact stack used by a model is shown as <span className="font-medium text-ink">Model input</span> in the workspace.</span>
            </li>
          </ul>
        </div>
        <LessonQuiz lesson="preprocessing" progress={progress} onAnswer={onAnswer} />
        <LessonNotes>
          Data: project synthetic fixture (computer-generated; not patient data). The numbers come from the stored slice payload returned by the
          server. Pipeline reference: <code className="rounded bg-surface2 px-1">research/preprocessing/transforms.py</code> and{" "}
          <code className="rounded bg-surface2 px-1">configs/preprocessing.yaml</code> (per-slice percentile clipping, scaling to [0, 1], bilinear
          resize to a square input, even slice subsampling).
        </LessonNotes>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ lesson 3: overlay */

function OverlayLesson({
  caps,
  progress,
  onAnswer,
}: {
  caps: CapabilitiesResponse;
  progress: LearnProgress;
  onAnswer: (answerId: string) => void;
}) {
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
  const overlayRes = useApi<OverlayResponse>(overlayPath);

  const inputData = useMemo(() => {
    if (!ex || !entry || !inputRes.data) return null;
    const d = inputRes.data;
    if (d.view !== "model" || d.case_id !== ex.case_id || d.plane !== ex.plane || d.model_id !== ex.model_id || d.version !== ex.version || d.explain_id !== entry.explain_id) return null;
    return d;
  }, [ex, entry, inputRes.data]);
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
      trackOnce("first_slice", "first_slice_changed", "learn", { surface_detail: "lesson_overlay" });
      track("view_changed", "learn", { view: "slice", surface_detail: "lesson_overlay" });
    },
    [volume, maxSlice, safeSlice],
  );

  const drawnKeyRef = useRef("");
  const handleDrawn = useCallback(() => {
    if (!inputData || !volume) return;
    const key = `${volumeKey}|${safeSlice}|${overlayOn && Boolean(verifiedOverlay) ? "overlay" : "plain"}`;
    if (drawnKeyRef.current === key) return;
    drawnKeyRef.current = key;
    trackOnce("first_image", "first_image_rendered", "learn", { plane: inputData.plane, view: "model", surface_detail: "lesson_overlay" });
    if (overlayOn && verifiedOverlay) {
      trackOnce("verified_overlay", "verified_overlay_viewed", "learn", { plane: inputData.plane, view: "model", surface_detail: "lesson_overlay" });
      track("overlay_rendered", "learn", { plane: inputData.plane });
    } else {
      track("image_rendered", "learn", { plane: inputData.plane, view: "model" });
    }
  }, [inputData, volume, volumeKey, safeSlice, overlayOn, verifiedOverlay]);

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
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)] lg:gap-6">
      <div className="min-w-0">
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
                className="max-h-[min(74vw,430px)] sm:max-h-none"
              />
            )}

            {volume && (
              <>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => changeSliceByUser(safeSlice - 1)}
                    disabled={safeSlice <= 0}
                    aria-label="Previous slice"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:pointer-events-none disabled:opacity-35"
                  >
                    <ChevronLeft size={16} aria-hidden />
                  </button>
                  <label htmlFor="lesson-overlay-range" className="sr-only">
                    Slice
                  </label>
                  <input
                    id="lesson-overlay-range"
                    type="range"
                    min={0}
                    max={maxSlice}
                    step={1}
                    value={safeSlice}
                    onChange={(e) => changeSliceByUser(Number(e.target.value))}
                    disabled={maxSlice === 0}
                    aria-valuetext={modelSliceLabel(inputData?.retained_indices, inputData?.source_slices, safeSlice)}
                    className="h-1.5 min-w-0 flex-1 cursor-pointer"
                    style={{ accentColor: "var(--teal)" }}
                  />
                  <button
                    type="button"
                    onClick={() => changeSliceByUser(safeSlice + 1)}
                    disabled={safeSlice >= maxSlice}
                    aria-label="Next slice"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-line bg-surface text-ink hover:bg-surface2 disabled:pointer-events-none disabled:opacity-35"
                  >
                    <ChevronRight size={16} aria-hidden />
                  </button>
                  <span className="tnum w-[70px] shrink-0 text-right font-mono text-[11px] text-ink">{`${safeSlice + 1} / ${volume.nSlices}`}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <label
                    className={clsx(
                      "inline-flex h-8 items-center gap-1.5 rounded border border-line bg-surface px-2.5 text-[12px] font-medium text-ink",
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
                      className="h-3.5 w-3.5"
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
                <p className="mt-2 text-[11.5px] leading-snug text-muted" aria-live="polite">
                  <span className="font-medium text-ink">
                    {inputData ? modelSliceLabel(inputData.retained_indices, inputData.source_slices, safeSlice) : "Exact model input"}
                  </span>
                  {inputData && (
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
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-3">
        <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
          <h2 className="font-display text-[20px] font-semibold leading-snug text-ink">{LESSON_TITLES.overlay}</h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{LESSON_GOALS.overlay}</p>
          <ul className="mt-2.5 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
            <li className="flex items-start gap-2">
              <Lightbulb size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
              <span>This image is the <span className="font-medium text-ink">exact model input</span>: only the slices and transform the selected run used. The slice label maps each model slice back to its original slice number.</span>
            </li>
            <li className="flex items-start gap-2">
              <Lightbulb size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
              <span>Tick <span className="font-medium text-ink">Show heatmap</span> to overlay the stored Grad-CAM map. It is drawn only after the image, transform, slice indices and map pass verification together.</span>
            </li>
            <li className="flex items-start gap-2">
              <Lightbulb size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
              <span>Warmer colors mark regions that influenced the model&apos;s score for the chosen label. They do not prove an injury or explain why the model was right or wrong.</span>
            </li>
          </ul>
          {entry && overlayReady && (
            <p className="mt-2.5 rounded border border-line bg-surface2/50 px-2.5 py-2 text-[11.5px] leading-relaxed text-muted">
              Stored example: <span className="font-medium text-ink">{labelName(entry.label)}</span> on {planeName(entry.plane)} · model score{" "}
              <span className="font-mono text-ink">{(entry.prob * 100).toFixed(1)}%</span> (threshold {(entry.threshold * 100).toFixed(1)}%) · {entry.method} ·{" "}
              {entry.influence_source}
            </p>
          )}
        </div>
        <LessonQuiz lesson="overlay" progress={progress} onAnswer={onAnswer} />
        <LessonNotes>
          Method: Selvaraju RR, Cogswell M, Das A, Vedantam R, Parikh D, Batra D. Grad-CAM: Visual Explanations from Deep Networks via
          Gradient-based Localization. <em>ICCV</em> 2017. doi:10.1109/ICCV.2017.74. Data: project synthetic fixture (computer-generated;
          labels come from the generator, not from radiologists).
        </LessonNotes>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ shared notes */

function LessonNotes({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md border border-line bg-surface2/40 px-3 py-2 text-[10.5px] leading-relaxed text-faint">{children}</p>;
}

/* ------------------------------------------------------------------ page */

export default function LearnPage() {
  usePageView("learn");
  const capsRes = useApi<CapabilitiesResponse>("/api/capabilities");
  const [progress, setProgress] = useState<LearnProgress>(EMPTY_PROGRESS);
  const progressRef = useRef<LearnProgress>(EMPTY_PROGRESS);
  const [storageReady, setStorageReady] = useState(false);
  const [activeLesson, setActiveLesson] = useState<LessonId>("slices");
  const hashApplied = useRef(false);
  const viewedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const stored = loadStoredProgress();
    progressRef.current = stored;
    setProgress(stored);
    setStorageReady(true);
    if (!hashApplied.current) {
      hashApplied.current = true;
      const hash = window.location.hash.replace(/^#/, "") as LessonId;
      if (LESSON_IDS.includes(hash)) setActiveLesson(hash);
    }
  }, []);

  const availableLessons = useMemo<LessonId[]>(() => {
    const items = capsRes.data?.lessons?.items;
    if (!capsRes.data || !Array.isArray(items)) return LESSON_IDS;
    const ids = items.map((i) => i.id).filter((id): id is LessonId => (LESSON_IDS as string[]).includes(id));
    return ids.length > 0 ? ids : LESSON_IDS;
  }, [capsRes.data]);

  useEffect(() => {
    if (availableLessons.length > 0 && !availableLessons.includes(activeLesson)) {
      setActiveLesson(availableLessons[0]);
    }
  }, [availableLessons, activeLesson]);

  useEffect(() => {
    if (!storageReady) return;
    if (viewedRef.current.has(activeLesson)) return;
    viewedRef.current.add(activeLesson);
    track("lesson_viewed", "learn", { lesson: activeLesson });
    try {
      window.history.replaceState(null, "", `/learn#${activeLesson}`);
    } catch {
      /* ignore */
    }
  }, [activeLesson, storageReady]);

  const handleAnswer = useCallback(
    (answerId: string) => {
      if (!ANSWER_IDS[activeLesson].includes(answerId)) return;
      const prev = progressRef.current;
      const wasCompleted = Boolean(prev.completed[activeLesson]);
      let next = withAnswer(prev, activeLesson, answerId);
      const correct = isLessonCorrect(activeLesson, answerId);
      if (correct) next = withCompleted(next, activeLesson);
      progressRef.current = next;
      setProgress(next);
      storeProgress(next);
      // No correctness, answer id, answer index or case identifier leaves the browser.
      track("exercise_answered", "learn", { lesson: activeLesson });
      if (correct && !wasCompleted) {
        trackOnce(`exercise_${activeLesson}`, "exercise_completed", "learn", { lesson: activeLesson });
        track("lesson_completed", "learn", { lesson: activeLesson });
      }
    },
    [activeLesson],
  );

  const completedCount = availableLessons.filter((id) => progress.completed[id]).length;
  const nextLesson = useMemo(() => {
    const idx = availableLessons.indexOf(activeLesson);
    if (idx < 0) return null;
    for (let i = 1; i <= availableLessons.length; i += 1) {
      const cand = availableLessons[(idx + i) % availableLessons.length];
      if (cand !== activeLesson && !progress.completed[cand]) return cand;
    }
    return availableLessons.length > 1 ? availableLessons[(idx + 1) % availableLessons.length] : null;
  }, [availableLessons, activeLesson, progress.completed]);

  const lessonsNote = capsRes.data?.lessons?.note ?? "";
  const activeTitle = LESSON_TITLES[activeLesson];

  return (
    <div className="mx-auto max-w-[1240px]">
      <div className="mb-2.5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-teal">Learn · simulated scan · education only</p>
          <h1 className="mt-1 font-display text-[24px] font-semibold leading-tight tracking-tight text-ink sm:text-[28px]">Learn a knee MRI by trying it</h1>
        </div>
        <p className="text-[11.5px] text-muted" aria-live="polite">
          {completedCount} of {availableLessons.length} lesson{availableLessons.length === 1 ? "" : "s"} completed in this browser
        </p>
      </div>

      {capsRes.loading && !capsRes.data ? (
        <div className="rounded-md border border-line bg-surface p-4">
          <LoadingBlock label="Loading lessons" rows={4} />
        </div>
      ) : capsRes.error && !capsRes.data ? (
        <ErrorPanel error={capsRes.error} onRetry={capsRes.reload} title="Lessons could not be loaded" />
      ) : capsRes.data ? (
        <>
          <div role="tablist" aria-label="Choose a lesson" className="mb-3 flex flex-wrap items-center gap-1.5">
            {availableLessons.map((id, i) => {
              const selected = id === activeLesson;
              const done = Boolean(progress.completed[id]);
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-lesson-tab={id}
                  onClick={() => setActiveLesson(id)}
                  className={clsx(
                    "inline-flex h-9 items-center gap-1.5 rounded border px-2.5 text-left text-[12px] font-medium transition-colors",
                    selected ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface2/60",
                  )}
                >
                  <span className={clsx("font-mono text-[10px]", selected ? "text-bg/70" : "text-faint")}>{String(i + 1).padStart(2, "0")}</span>
                  <span>{LESSON_SHORT[id]}</span>
                  {done && <CheckCircle2 size={13} className={selected ? "text-bg" : "text-teal"} aria-label="Completed" />}
                </button>
              );
            })}
            <span className="ml-auto hidden font-mono text-[10px] text-faint sm:inline">Progress stays on this device · v{LEARN_PROGRESS_VERSION}</span>
          </div>

          <div aria-label={`Active lesson: ${activeTitle}`}>
            {activeLesson === "slices" && <SlicesLesson caps={capsRes.data} progress={progress} onAnswer={handleAnswer} />}
            {activeLesson === "preprocessing" && <PreprocessingLesson caps={capsRes.data} progress={progress} onAnswer={handleAnswer} />}
            {activeLesson === "overlay" && <OverlayLesson caps={capsRes.data} progress={progress} onAnswer={handleAnswer} />}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-3">
            <p className="max-w-2xl text-[11px] leading-relaxed text-muted">
              {lessonsNote || "Synthetic fixture · education and research only. Not a diagnosis."} Progress is stored in this browser only
              (version {LEARN_PROGRESS_VERSION}); no answers or case identifiers are sent in analytics.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {progress.completed[activeLesson] && nextLesson && (
                <Button size="sm" variant="primary" onClick={() => setActiveLesson(nextLesson)}>
                  Next lesson: {LESSON_SHORT[nextLesson]} <ArrowRight size={12} aria-hidden />
                </Button>
              )}
              {progress.completed[activeLesson] && (
                <Link href="/workspace" className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline">
                  Open the workspace <ArrowRight size={12} aria-hidden />
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  const reset = { ...EMPTY_PROGRESS, completed: {}, answers: {} };
                  progressRef.current = reset;
                  setProgress(reset);
                  storeProgress(reset);
                  track("workspace_interaction", "learn", { action: "progress_reset" });
                }}
                className="inline-flex items-center gap-1 text-[11.5px] text-muted hover:text-ink hover:underline"
              >
                <RotateCcw size={12} aria-hidden /> Reset progress on this device
              </button>
            </div>
          </div>
        </>
      ) : null}

      <div className="mt-5 flex items-start gap-2 rounded border border-line bg-surface2/50 px-3 py-2 text-[11px] leading-relaxed text-muted">
        <TriangleAlert size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden />
        <span>
          {ATLAS_PREVIEW_ENABLED
            ? "The knee MRI scans used in these lessons are computer-generated synthetic phantoms. The separate Slice atlas holds public reference CT volumes and bone shape models, not patient scans of yours. Lessons explain how the viewer and model inputs work; they are not clinical training and do not replace a radiologist or a medical device."
            : "All public scans here are computer-generated synthetic phantoms. Lessons explain how the viewer and model inputs work; they are not clinical training and do not replace a radiologist or a medical device."}
        </span>
      </div>
      {!capsRes.data && capsRes.error && (
        <p className="mt-2 text-[11.5px] text-muted">
          <Link href="/workspace" className="font-medium text-accent hover:underline">
            Open the workspace
          </Link>{" "}
          instead.
        </p>
      )}
    </div>
  );
}
