"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, CheckCircle2, Printer, RotateCcw, TriangleAlert } from "lucide-react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { AnatomyChallenge } from "@/components/learn/AnatomyChallenge";
import { ExploreActivity } from "@/components/learn/ExploreActivity";
import { ErrorPanel, LoadingBlock } from "@/components/ui/States";
import {
  AggregationActivity,
  AnatomyActivity,
  EvidenceCheckActivity,
  ModalityMatchActivity,
  ModelBasicsActivity,
  NoActivity,
  OverlayActivity,
  PreprocessingActivity,
  SlicesActivity,
} from "@/components/learn/LessonActivities";
import { useApi, usePageView } from "@/lib/hooks";
import { useUiMode } from "@/lib/uiMode";
import { track, trackOnce } from "@/lib/analytics";
import type { CapabilitiesResponse } from "@/lib/releaseTypes";
import { LESSON_CATALOG, LESSON_CONTENT, type LessonContent } from "@/lib/lessons.data";
import { PATHWAYS, pathwayById, pathwayForLesson, pathwayMinutes } from "@/lib/pathways";
import UsefulnessPrompt from "@/components/learn/UsefulnessPrompt";
import {
  ANSWER_IDS,
  EMPTY_PROGRESS,
  LEARN_PROGRESS_VERSION,
  LEARN_STORAGE_KEY,
  LESSON_IDS,
  isLessonCorrect,
  markViewed,
  recordPractice,
  sanitizeProgress,
  toggleBookmark,
  withAnswer,
  withCompleted,
  type LearnProgress,
  type LessonId,
} from "@/lib/learnProgress";

/* ------------------------------------------------------------------ storage */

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

const LEARN_LAST_KEY = "orthoscope-learn-last";

const LEVELS = [
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
] as const;

function levelOf(lesson: LessonContent): string {
  return String(lesson.level).toLowerCase();
}

/* ------------------------------------------------------------------ quiz */

function QuizPanel({
  lesson,
  progress,
  onAnswer,
}: {
  lesson: LessonContent;
  progress: LearnProgress;
  onAnswer: (answerId: string) => void;
}) {
  const quiz = lesson.quiz;
  const selected = progress.answers[lesson.id] ?? null;
  const completed = Boolean(progress.completed[lesson.id]);
  const selectedCorrect = selected ? isLessonCorrect(lesson.id, selected) : false;
  const feedback = selected ? quiz.feedback[selected] : null;

  return (
    <section aria-label={`Knowledge check: ${quiz.question}`} className="rounded-md border border-line bg-surface p-3.5 sm:p-4" data-lesson-quiz={lesson.id}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">Knowledge check</span>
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
                "min-h-10 rounded border px-3 py-2 text-left text-[12.5px] leading-snug transition-colors",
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
            {selectedCorrect && completed && <span className="mt-1 block font-medium text-ink">{quiz.success} Saved in this browser.</span>}
            {!selectedCorrect && <span className="mt-1 block font-medium text-ink">Try another option.</span>}
          </p>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ activity switch */

function LessonActivity({ lesson, caps, technical }: { lesson: LessonContent; caps: CapabilitiesResponse; technical: boolean }) {
  const props = { caps, lessonId: lesson.id, technical };
  switch (lesson.id) {
    case "mri_basics":
    case "planes":
    case "slices":
    case "perspectives":
      return <SlicesActivity {...props} />;
    case "modalities":
      return <ModalityMatchActivity {...props} />;
    case "anatomy_basics":
    case "joints":
      return <AnatomyActivity {...props} />;
    case "preprocessing":
      return <PreprocessingActivity {...props} />;
    case "model_basics":
      return <ModelBasicsActivity {...props} />;
    case "aggregation":
      return <AggregationActivity {...props} />;
    case "overlay":
      return <OverlayActivity {...props} />;
    case "validation":
      return <EvidenceCheckActivity {...props} />;
    case "shoulder_labrum":
    case "mri_weighting":
    case "knee_ligaments":
    case "fracture_xray_ct":
    case "volumetric_planes":
    case "normal_abnormal":
    case "xray_basics":
    case "ct_basics":
    case "upper_limb":
    case "lower_limb":
    case "trunk_anatomy":
    case "head_neck":
      return <ExploreActivity lessonId={lesson.id} />;
    default:
      return <NoActivity text="No interactive activity is available for this lesson in this deployment." />;
  }
}

/* ------------------------------------------------------------------ practice */

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function PracticePanel({
  progress,
  progressRef,
  setProgress,
}: {
  progress: LearnProgress;
  progressRef: React.MutableRefObject<LearnProgress>;
  setProgress: (next: LearnProgress) => void;
}) {
  const [queue, setQueue] = useState<LessonId[]>(() => shuffle([...LESSON_IDS]));
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState({ correct: 0, answered: 0 });
  const [worksheetOpen, setWorksheetOpen] = useState(false);

  const missedIds = useMemo(
    () =>
      Object.keys(progress.practiceMissed)
        .filter((key) => key.startsWith("practice:"))
        .map((key) => key.slice("practice:".length))
        .filter((id): id is LessonId => (LESSON_IDS as string[]).includes(id)),
    [progress.practiceMissed],
  );
  const missedLessons = missedIds.map((id) => LESSON_CONTENT[id]).filter(Boolean);

  const currentId = queue[index] ?? null;
  const current = currentId ? LESSON_CONTENT[currentId] : null;
  const done = currentId === null;
  const correct = current ? selected === current.quiz.correct : false;

  const restart = (ids?: LessonId[]) => {
    setQueue(shuffle(ids && ids.length > 0 ? ids : [...LESSON_IDS]));
    setIndex(0);
    setSelected(null);
    setScore({ correct: 0, answered: 0 });
  };

  const choose = (optionId: string) => {
    if (!current || selected !== null) return;
    setSelected(optionId);
    const ok = optionId === current.quiz.correct;
    setScore((s) => ({ correct: s.correct + (ok ? 1 : 0), answered: s.answered + 1 }));
    const nextProgress = recordPractice(progressRef.current, `practice:${current.id}`, ok);
    progressRef.current = nextProgress;
    setProgress(nextProgress);
    storeProgress(nextProgress);
    track("practice_answered", "learn", { lesson: current.id, correct: ok });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">Randomized practice</p>
            <h2 className="mt-1 font-display text-[20px] font-semibold text-ink">Mixed questions from all lessons</h2>
          </div>
          {!done && (
            <span className="text-[11.5px] text-muted" aria-live="polite">
              Question {index + 1} of {queue.length} · {score.correct} correct so far
            </span>
          )}
        </div>

        {done ? (
          <div className="mt-3 space-y-2">
            <p className="text-[13px] text-ink">
              You answered {score.answered} question{score.answered === 1 ? "" : "s"} and got {score.correct} correct.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" onClick={() => restart()}>
                Start a new practice set <RotateCcw size={12} aria-hidden />
              </Button>
              {missedIds.length > 0 && (
                <Button size="sm" variant="secondary" onClick={() => restart(missedIds)}>
                  Practice {missedIds.length} missed question{missedIds.length === 1 ? "" : "s"}
                </Button>
              )}
            </div>
          </div>
        ) : current ? (
          <div className="mt-3" data-practice-question={current.id}>
            <p className="text-[11.5px] text-muted">From lesson {current.order}: {current.shortTitle}</p>
            <h3 className="mt-1 font-display text-[17px] font-semibold leading-snug text-ink">{current.quiz.question}</h3>
            <div className="mt-2.5 grid gap-1.5" role="radiogroup" aria-label={current.quiz.question}>
              {current.quiz.options.map((opt) => {
                const chosen = selected === opt.id;
                const good = chosen && opt.id === current.quiz.correct;
                const bad = chosen && opt.id !== current.quiz.correct;
                const revealGood = selected !== null && opt.id === current.quiz.correct;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    disabled={selected !== null}
                    onClick={() => choose(opt.id)}
                    className={clsx(
                      "min-h-10 rounded border px-3 py-2 text-left text-[12.5px] leading-snug transition-colors",
                      good || revealGood
                        ? "border-teal bg-teal-soft/70 text-ink"
                        : bad
                          ? "border-warn bg-warn-soft/60 text-ink"
                          : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface2/50",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div aria-live="polite">
              {selected !== null && (
                <div className="mt-2.5 space-y-2">
                  <p className={clsx("rounded border-l-2 px-3 py-2 text-[12.5px] leading-relaxed", correct ? "border-l-success bg-success-soft/50" : "border-l-warn bg-warn-soft/50")}>
                    {correct ? "Correct. " : "Not quite. "}
                    {current.quiz.feedback[selected]} {correct ? current.quiz.success : `The correct answer is: ${current.quiz.options.find((o) => o.id === current.quiz.correct)?.label ?? ""}`}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        setIndex((i) => i + 1);
                        setSelected(null);
                      }}
                    >
                      {index + 1 >= queue.length ? "See results" : "Next question"} <ArrowRight size={12} aria-hidden />
                    </Button>
                    <Link href={`/learn#${current.id}`} className="text-[12px] font-medium text-accent hover:underline">
                      Read lesson {current.order}: {current.shortTitle}
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
        <h2 className="font-display text-[18px] font-semibold text-ink">Review missed questions</h2>
        {missedLessons.length === 0 ? (
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
            No missed questions are saved. Questions you get wrong in practice appear here so you can try them again. This list stays in this
            browser.
          </p>
        ) : (
          <>
            <ul className="mt-2 space-y-2.5">
              {missedLessons.map((l) => (
                <li key={l.id} className="rounded border border-line bg-surface2/40 p-2.5">
                  <p className="text-[12.5px] font-medium text-ink">{l.quiz.question}</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    Correct answer: <span className="text-ink">{l.quiz.options.find((o) => o.id === l.quiz.correct)?.label}</span>
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{l.quiz.feedback[l.quiz.correct]}</p>
                  <Link href={`/learn#${l.id}`} className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-medium text-accent hover:underline">
                    Open lesson {l.order}: {l.shortTitle}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => restart(missedIds)}>
                Practice missed questions
              </Button>
              <button
                type="button"
                onClick={() => {
                  const next = { ...progressRef.current, practiceMissed: {} };
                  progressRef.current = next;
                  setProgress(next);
                  storeProgress(next);
                }}
                className="inline-flex h-8 items-center gap-1 text-[11.5px] text-muted hover:text-ink hover:underline"
              >
                Clear review list
              </button>
            </div>
          </>
        )}
      </div>

      <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[18px] font-semibold text-ink">Printable worksheet</h2>
            <p className="mt-0.5 text-[12px] text-muted">All {LESSON_CATALOG.length} knowledge-check questions with space for written answers.</p>
          </div>
          <div className="flex flex-wrap gap-2 no-print">
            <Button size="sm" variant="secondary" onClick={() => setWorksheetOpen((v) => !v)}>
              {worksheetOpen ? "Hide worksheet" : "Show worksheet"}
            </Button>
            {worksheetOpen && (
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  track("worksheet_printed", "learn", {});
                  window.print();
                }}
              >
                <Printer size={13} aria-hidden /> Print or save as PDF
              </Button>
            )}
          </div>
        </div>
        {worksheetOpen && (
          <div className="print-sheet mt-3 space-y-4" data-print-worksheet>
            <div>
              <p className="font-display text-[18px] font-semibold text-ink">OrthoScope — Musculoskeletal Imaging Worksheet</p>
              <p className="text-[11.5px] text-muted">Name: ______________________________  Date: ______________</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Answer each question in your own words, then use the lesson on OrthoScope to check your understanding. Real public images and
                clearly labeled simulated research images are used. Education only; not for diagnosis.
              </p>
            </div>
            {LESSON_CATALOG.map((l) => (
              <div key={l.id} className="break-inside-avoid border-t border-line pt-2.5">
                <p className="text-[12.5px] font-semibold text-ink">
                  {l.order}. {l.title} <span className="font-normal text-muted">({l.level}, about {l.minutes} min)</span>
                </p>
                <p className="mt-0.5 text-[12.5px] text-ink">{l.quiz.question}</p>
                <ul className="mt-1 grid gap-0.5 text-[12px] text-muted sm:grid-cols-2">
                  {l.quiz.options.map((o, i) => (
                    <li key={o.id}>
                      {String.fromCharCode(65 + i)}. {o.label}
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-[12px] text-muted">Answer and reason: ______________________________________________________________________</p>
                <p className="mt-1 text-[12px] text-muted">__________________________________________________________________________________________</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ page */

export default function LearnPage() {
  usePageView("learn");
  const capsRes = useApi<CapabilitiesResponse>("/api/capabilities");
  const [mode] = useUiMode();
  const [progress, setProgress] = useState<LearnProgress>(EMPTY_PROGRESS);
  const progressRef = useRef<LearnProgress>(EMPTY_PROGRESS);
  const [storageReady, setStorageReady] = useState(false);
  const [activeLesson, setActiveLesson] = useState<LessonId>("mri_basics");
  const [pathwayId, setPathwayId] = useState<string>("getting-started");
  const [lastLessonId, setLastLessonId] = useState<LessonId | null>(null);
  const [view, setView] = useState<"lessons" | "practice">("lessons");
  const [hashApplied, setHashApplied] = useState(false);
  const viewedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const stored = loadStoredProgress();
    progressRef.current = stored;
    setProgress(stored);
    setStorageReady(true);
    const applyHash = () => {
      const hash = window.location.hash.replace(/^#/, "") as LessonId;
      if ((LESSON_IDS as string[]).includes(hash)) {
        setActiveLesson(hash);
        setView("lessons");
      }
    };
    applyHash();
    try {
      const saved = window.localStorage.getItem(LEARN_LAST_KEY) as LessonId | null;
      if (saved && (LESSON_IDS as string[]).includes(saved)) {
        setLastLessonId(saved);
        const hash = window.location.hash.replace(/^#/, "");
        if (!hash) {
          setActiveLesson(saved);
          const path = pathwayForLesson(saved)[0];
          if (path) setPathwayId(path.id);
        }
      }
    } catch {
      /* storage may be blocked */
    }
    setHashApplied(true);
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  const active = LESSON_CONTENT[activeLesson] ?? LESSON_CATALOG[0];
  const technical = mode === "research";

  useEffect(() => {
    if (!storageReady) return;
    if (viewedRef.current.has(activeLesson)) return;
    viewedRef.current.add(activeLesson);
    const next = markViewed(progressRef.current, activeLesson);
    if (next !== progressRef.current) {
      progressRef.current = next;
      setProgress(next);
      storeProgress(next);
    }
    track("lesson_viewed", "learn", { lesson: activeLesson });
  }, [activeLesson, storageReady]);

  useEffect(() => {
    if (!hashApplied || view !== "lessons") return;
    try {
      window.history.replaceState(null, "", `/learn#${activeLesson}`);
    } catch {
      /* ignore */
    }
  }, [activeLesson, hashApplied, view]);

  const selectLesson = useCallback((id: LessonId) => {
    setView("lessons");
    setActiveLesson(id);
    setLastLessonId(id);
    try {
      window.localStorage.setItem(LEARN_LAST_KEY, id);
    } catch {
      /* storage may be blocked */
    }
  }, []);

  const handleAnswer = useCallback(
    (answerId: string) => {
      if (!ANSWER_IDS[activeLesson]?.includes(answerId)) return;
      const prev = progressRef.current;
      const wasCompleted = Boolean(prev.completed[activeLesson]);
      let next = withAnswer(prev, activeLesson, answerId);
      const correct = isLessonCorrect(activeLesson, answerId);
      if (correct) next = withCompleted(next, activeLesson);
      progressRef.current = next;
      setProgress(next);
      storeProgress(next);
      // Only a boolean correctness flag and lesson id leave the browser; never the answer text or index.
      track("exercise_answered", "learn", { lesson: activeLesson, correct });
      if (correct && !wasCompleted) {
        trackOnce(`exercise_${activeLesson}`, "exercise_completed", "learn", { lesson: activeLesson });
        track("lesson_completed", "learn", { lesson: activeLesson });
      }
    },
    [activeLesson],
  );

  const handleBookmark = useCallback(() => {
    const next = toggleBookmark(progressRef.current, activeLesson);
    progressRef.current = next;
    setProgress(next);
    storeProgress(next);
    track("lesson_bookmarked", "learn", { lesson: activeLesson });
  }, [activeLesson]);

  const completedCount = LESSON_IDS.filter((id) => progress.completed[id]).length;
  const bookmarkCount = LESSON_IDS.filter((id) => progress.bookmarks[id]).length;
  const totalMinutes = useMemo(() => LESSON_CATALOG.reduce((sum, l) => sum + (Number(l.minutes) || 0), 0), []);
  const nextId = active.next && (LESSON_IDS as string[]).includes(active.next) ? active.next : null;
  const nextLesson = nextId ? LESSON_CONTENT[nextId] : null;
  const lessonsNote = capsRes.data?.lessons?.note ?? "";
  const activeDone = Boolean(progress.completed[active.id]);
  const bookmarked = Boolean(progress.bookmarks[active.id]);
  const activePathway = pathwayId === "all" ? null : (pathwayById(pathwayId) ?? PATHWAYS[0]);
  const pathwayLessons = useMemo(
    () => (activePathway ? activePathway.lessonIds.map((id) => LESSON_CONTENT[id]).filter(Boolean) : LESSON_CATALOG),
    [activePathway],
  );
  const pathwayDone = activePathway ? activePathway.lessonIds.filter((id) => progress.completed[id]).length : completedCount;
  const resumeLesson =
    lastLessonId && !progress.completed[lastLessonId] && lastLessonId !== activeLesson ? LESSON_CONTENT[lastLessonId] : null;
  const activePaths = pathwayForLesson(active.id);

  const choosePathway = (id: string) => {
    setPathwayId(id);
    setView("lessons");
    const path = pathwayById(id);
    if (path && !path.lessonIds.includes(activeLesson)) selectLesson(path.lessonIds[0]);
  };

  const renderLessonButton = (l: LessonContent) => {
    const selected = l.id === active.id;
    const done = Boolean(progress.completed[l.id]);
    const marked = Boolean(progress.bookmarks[l.id]);
    return (
      <button
        key={l.id}
        type="button"
        data-lesson-tab={l.id}
        aria-current={selected ? "page" : undefined}
        onClick={() => selectLesson(l.id)}
        className={clsx(
          "flex min-h-9 items-center gap-1.5 rounded border px-2 py-1.5 text-left text-[12px] font-medium leading-snug transition-colors lg:w-full",
          selected ? "border-ink bg-ink text-bg" : "border-transparent text-ink hover:border-line hover:bg-surface2/60",
        )}
      >
        <span className={clsx("w-4 shrink-0 font-mono text-[10px]", selected ? "text-bg/70" : "text-faint")}>{String(l.order).padStart(2, "0")}</span>
        <span className="min-w-0 flex-1">{l.shortTitle}</span>
        <span className="flex shrink-0 items-center gap-1">
          {marked && <BookmarkCheck size={12} className={selected ? "text-bg" : "text-teal"} aria-label="Bookmarked" />}
          {done && <CheckCircle2 size={13} className={selected ? "text-bg" : "text-teal"} aria-label="Completed" />}
        </span>
      </button>
    );
  };

  return (
    <div className="mx-auto max-w-[1280px]">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-teal">Learn · interactive lessons · education only</p>
          <h1 className="mt-1 font-display text-[25px] font-semibold leading-tight tracking-tight text-ink sm:text-[30px]">
            Learn musculoskeletal imaging by trying it
          </h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-muted">
            {LESSON_CATALOG.length} lessons across beginner, intermediate and advanced levels. Each one has a short explanation, a hands-on
            activity with the real viewer, and a knowledge check. About {totalMinutes} minutes in total.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          {resumeLesson ? (
            <button
              type="button"
              onClick={() => selectLesson(resumeLesson.id)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-ink px-3.5 text-[12.5px] font-semibold text-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              Resume lesson {resumeLesson.order}: {resumeLesson.shortTitle} <ArrowRight size={12} aria-hidden />
            </button>
          ) : null}
          <p className="text-[12px] text-muted" aria-live="polite">
            {completedCount} of {LESSON_IDS.length} lessons completed
          </p>
          <p className="text-[11px] text-faint">
            {bookmarkCount} bookmark{bookmarkCount === 1 ? "" : "s"} · progress stays in this browser
          </p>
        </div>
      </div>

      <div className="mb-5">
        <AnatomyChallenge />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Learn view" className="inline-flex rounded border border-line bg-surface p-0.5">
          {(
            [
              { id: "lessons", label: "Lessons" },
              { id: "practice", label: "Practice & worksheet" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={view === t.id}
              data-learn-view={t.id}
              onClick={() => setView(t.id)}
              className={clsx(
                "h-8 rounded px-3 text-[12px] font-medium",
                view === t.id ? "bg-ink text-bg" : "text-ink hover:bg-surface2",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="text-[11.5px] text-muted">
          Mode: <span className="font-medium text-ink">{technical ? "Advanced" : "Simple"}</span>
          {technical ? " — extra dimensions and metadata are shown." : " — simple labels and short hints are shown."} Switch mode in the top bar.
        </span>
      </div>

      {view === "lessons" ? (
        <section aria-label="Learning pathways" className="mb-4">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <div>
              <div className="eyebrow">Learning pathways</div>
              <h2 className="mt-1 font-display text-[20px] font-semibold text-ink">Choose a route through the lessons</h2>
            </div>
            <button
              type="button"
              onClick={() => setPathwayId("all")}
              className={clsx(
                "inline-flex min-h-9 items-center rounded border px-2.5 text-[11.5px] font-medium",
                pathwayId === "all" ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:border-line-strong",
              )}
            >
              All {LESSON_CATALOG.length} lessons
            </button>
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {PATHWAYS.map((pathway) => {
              const selected = pathwayId === pathway.id;
              const done = pathway.lessonIds.filter((id) => progress.completed[id]).length;
              const total = pathway.lessonIds.length;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;
              return (
                <button
                  key={pathway.id}
                  type="button"
                  onClick={() => choosePathway(pathway.id)}
                  aria-pressed={selected}
                  className={clsx(
                    "flex min-h-[112px] flex-col rounded-md border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                    selected ? "border-ink bg-surface shadow-[inset_0_0_0_1px_var(--ink)]" : "border-line bg-surface hover:border-line-strong hover:bg-surface2/50",
                  )}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-display text-[16px] font-semibold leading-snug text-ink">{pathway.shortTitle}</span>
                    <span className="shrink-0 font-mono text-[10px] font-medium text-faint">
                      {done}/{total}
                    </span>
                  </span>
                  <span className="mt-0.5 text-[11px] leading-snug text-muted">{pathway.audience}</span>
                  <span className="mt-auto pt-2">
                    <span className="block h-1 w-full rounded-full bg-surface3" aria-hidden>
                      <span className="block h-1 rounded-full bg-teal" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.08em] text-faint">
                      {total} lessons · about {pathwayMinutes(pathway)} min
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {activePathway ? (
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              <span className="font-medium text-ink">{activePathway.title}.</span> {activePathway.description} Recommended order is shown in the lesson list.
            </p>
          ) : null}
        </section>
      ) : null}

      {view === "practice" ? (
        <PracticePanel progress={progress} progressRef={progressRef} setProgress={(next) => setProgress(next)} />
      ) : capsRes.loading && !capsRes.data ? (
        <div className="rounded-md border border-line bg-surface p-4">
          <LoadingBlock label="Loading lessons" rows={4} />
        </div>
      ) : capsRes.error && !capsRes.data ? (
        <ErrorPanel error={capsRes.error} onRetry={capsRes.reload} title="Lessons could not be loaded" />
      ) : capsRes.data ? (
        <div className="grid items-start gap-4 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-5">
          <nav aria-label="Lesson curriculum" className="rounded-md border border-line bg-surface p-2 lg:sticky lg:top-3">
            {activePathway ? (
              <>
                <div className="flex items-center justify-between gap-2 px-1.5 pb-1.5">
                  <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-teal">{activePathway.shortTitle}</p>
                  <span className="font-mono text-[10px] text-faint">{pathwayDone}/{pathwayLessons.length}</span>
                </div>
                <div className="flex flex-wrap gap-1 lg:flex-col lg:flex-nowrap">
                  {pathwayLessons.map((l) => renderLessonButton(l))}
                </div>
                <div className="mt-2 border-t border-line px-1.5 pt-2">
                  <p className="text-[11px] leading-relaxed text-muted">
                    {pathwayDone} of {pathwayLessons.length} complete in this pathway.
                  </p>
                  <button
                    type="button"
                    onClick={() => setPathwayId("all")}
                    className="mt-1 inline-flex min-h-8 items-center text-[11.5px] font-medium text-accent hover:underline"
                  >
                    Browse all {LESSON_CATALOG.length} lessons by level
                  </button>
                </div>
              </>
            ) : (
              <>
                {LEVELS.map((level) => {
                  const lessons = LESSON_CATALOG.filter((l) => levelOf(l) === level.id);
                  if (lessons.length === 0) return null;
                  return (
                    <div key={level.id} className="mb-2.5 last:mb-0">
                      <p className="px-1.5 pb-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-faint">{level.label}</p>
                      <div className="flex flex-wrap gap-1 lg:flex-col lg:flex-nowrap">{lessons.map((l) => renderLessonButton(l))}</div>
                    </div>
                  );
                })}
                <div className="mt-2 border-t border-line px-1.5 pt-2">
                  <button
                    type="button"
                    onClick={() => choosePathway("getting-started")}
                    className="inline-flex min-h-8 items-center text-[11.5px] font-medium text-accent hover:underline"
                  >
                    Back to learning pathways
                  </button>
                </div>
              </>
            )}
          </nav>

          <div aria-label={`Active lesson: ${active.title}`} className="min-w-0">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">
                  Lesson {active.order} of {LESSON_CATALOG.length} · {active.level} · about {active.minutes} min
                </p>
                <h2 className="mt-1 font-display text-[23px] font-semibold leading-snug text-ink sm:text-[26px]">{active.title}</h2>
                <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-muted">
                  <span className="font-medium text-ink">Objective:</span> {active.objective}
                </p>
              </div>
              <button
                type="button"
                onClick={handleBookmark}
                aria-pressed={bookmarked}
                className={clsx(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded border px-2.5 text-[12px] font-medium",
                  bookmarked ? "border-teal/60 bg-teal-soft/60 text-ink" : "border-line bg-surface text-ink hover:bg-surface2",
                )}
              >
                {bookmarked ? <BookmarkCheck size={14} aria-hidden /> : <Bookmark size={14} aria-hidden />}
                {bookmarked ? "Bookmarked" : "Bookmark lesson"}
              </button>
            </div>

            <section aria-label="Hands-on activity" className="space-y-1.5">
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Hands-on activity · {active.activityTitle}</h3>
              <LessonActivity lesson={active} caps={capsRes.data} technical={technical} />
            </section>

            <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
              <div className="min-w-0 space-y-3">
                <section className="rounded-md border border-line bg-surface p-3.5 sm:p-4" aria-label="Explanation">
                  <h3 className="font-display text-[18px] font-semibold text-ink">Explanation</h3>
                  <div className="mt-1.5 space-y-2.5 text-[13px] leading-relaxed text-ink/90">
                    {active.explanation.map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>
                </section>
                <QuizPanel lesson={active} progress={progress} onAnswer={handleAnswer} />
                {activeDone ? (
                  <UsefulnessPrompt context="lesson" id={active.id} surface="learn" prompt="Was this lesson useful?" />
                ) : null}
                <p className="text-[11.5px] text-muted">
                  Found a mistake or unclear sentence?{" "}
                  <Link
                    href={`/feedback?from=learn&lesson=${encodeURIComponent(active.id)}&category=confusing_explanation`}
                    className="font-medium text-accent hover:underline"
                  >
                    Report it on the feedback form
                  </Link>
                  .
                </p>
              </div>

              <aside className="min-w-0 space-y-3">
                <section className="rounded-md border border-line bg-surface p-3.5" aria-label="Activity steps">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">Try this</h3>
                  <ol className="mt-2 space-y-2 text-[12.5px] leading-relaxed text-ink/90">
                    {active.activitySteps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface2 font-mono text-[9.5px] font-semibold text-muted">
                          {i + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </section>

                {activePaths.length > 0 ? (
                  <section className="rounded-md border border-line bg-surface p-3.5" aria-label="Learning pathway and related resources">
                    <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">In these pathways</h3>
                    <div className="mt-2 space-y-2.5">
                      {activePaths.map((path) => (
                        <div key={path.id}>
                          <button
                            type="button"
                            onClick={() => choosePathway(path.id)}
                            className="text-[12.5px] font-medium text-ink hover:text-accent hover:underline"
                          >
                            {path.title}
                          </button>
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                            {path.resources.map((res) => (
                              <Link key={res.href} href={res.href} className="inline-flex min-h-8 items-center gap-1 text-[11.5px] font-medium text-accent hover:underline">
                                {res.label} <ArrowRight size={11} aria-hidden />
                              </Link>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ) : null}

                <section className="rounded-md border border-line bg-surface p-3.5" aria-label="References">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">References and data</h3>
                  <ul className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
                    {active.references.map((ref) => (
                      <li key={ref.label}>
                        {ref.url ? (
                          <a href={ref.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                            {ref.label}
                          </a>
                        ) : (
                          <span>{ref.label}</span>
                        )}
                      </li>
                    ))}
                    <li>This lesson links to real public teaching images where shown. The Research workspace uses clearly labeled simulated knee MRI images. Educational notes are not medically reviewed.</li>
                  </ul>
                </section>

                {nextLesson && (
                  <section className="rounded-md border border-line bg-surface p-3.5" aria-label="Recommended next lesson">
                    <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">Recommended next</h3>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                      {activeDone ? "Lesson complete. " : "When you finish this knowledge check, continue with "}
                      <button type="button" onClick={() => selectLesson(nextLesson.id)} className="font-medium text-accent hover:underline">
                        Lesson {nextLesson.order}: {nextLesson.title}
                      </button>
                      .
                    </p>
                    {activeDone && (
                      <Button size="sm" variant="primary" className="mt-2" onClick={() => selectLesson(nextLesson.id)}>
                        Next lesson: {nextLesson.shortTitle} <ArrowRight size={12} aria-hidden />
                      </Button>
                    )}
                  </section>
                )}

                <div className="rounded-md border border-line bg-surface2/40 p-3 text-[11px] leading-relaxed text-muted">
                  <p>
                    <span className="font-medium text-ink">Lesson link:</span>{" "}
                    <Link href={`/learn#${active.id}`} className="font-mono text-accent hover:underline">
                      /learn#{active.id}
                    </Link>
                  </p>
                  <p className="mt-1">Bookmarks, answers and practice history stay in this browser only. Only aggregate events such as “lesson completed” are counted when analytics is enabled.</p>
                </div>
              </aside>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-3 no-print">
              <p className="max-w-2xl text-[11px] leading-relaxed text-muted">
                {lessonsNote || "Education only. Not a diagnosis."} Progress is stored in this browser only
                (version {LEARN_PROGRESS_VERSION}); answers and case identifiers are never sent in analytics.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {active.order > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const prev = LESSON_CATALOG.find((l) => l.order === active.order - 1);
                      if (prev) selectLesson(prev.id);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded border border-line px-2.5 text-[12px] font-medium text-ink hover:bg-surface2"
                  >
                    <ArrowLeft size={12} aria-hidden /> Previous
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const reset = { ...EMPTY_PROGRESS, completed: {}, answers: {}, bookmarks: {}, practiceMissed: {}, lessonsViewed: {} };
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
          </div>
        </div>
      ) : null}

      <div className="mt-5 flex items-start gap-2 rounded border border-line bg-surface2/50 px-3 py-2 text-[11px] leading-relaxed text-muted">
        <TriangleAlert size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden />
        <span>
          Public images here are real X-rays, CT and MRI; the Research workspace uses clearly labeled simulated knee MRI images. Lessons
          explain the viewer, imaging concepts and model inputs. They are not clinical training and do not replace a radiologist, a medical
          physicist or a medical device. Educational notes have not been medically reviewed.
        </span>
      </div>
    </div>
  );
}
