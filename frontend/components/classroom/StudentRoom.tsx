"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { ApiError } from "@/lib/api";
import { getStudentState, submitClassroomAnswer } from "@/lib/classroomApi";
import {
  CLASSROOM_MODE_LABELS,
  classroomQuestionById,
  formatElapsed,
  formatPercent,
  type ClassroomMode,
  type ClassroomQuestionContent,
  type ClassroomStudentState,
} from "@/lib/classroom";
import { QuestionCard } from "./QuestionCard";

export interface StudentRoomProps {
  classroomId: string;
  token: string;
  initialState: ClassroomStudentState;
  onLeave: (info?: { message?: string; fresh?: boolean }) => void;
}

interface FeedbackState {
  questionId: string;
  correct: boolean;
}

function validQuestionsFor(state: ClassroomStudentState): ClassroomQuestionContent[] {
  return state.classroom.questions
    .map((meta) => classroomQuestionById(meta.id))
    .filter((question): question is ClassroomQuestionContent => Boolean(question));
}

function activeForMode(state: ClassroomStudentState, questions: ClassroomQuestionContent[], mode: ClassroomMode): string | null {
  if (mode === "class") return questions.find((q) => !state.progress.class_answers[q.id])?.id ?? null;
  if (mode === "adaptive") {
    return questions.find((q) => state.progress.missed_question_ids.includes(q.id))?.id ?? null;
  }
  return questions[0]?.id ?? null;
}

export function StudentRoom({ classroomId, token, initialState, onLeave }: StudentRoomProps) {
  const [state, setState] = useState<ClassroomStudentState>(initialState);
  const [mode, setMode] = useState<ClassroomMode>("class");
  const [activeId, setActiveId] = useState<string | null>(() =>
    activeForMode(initialState, validQuestionsFor(initialState), "class"),
  );
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionNote, setConnectionNote] = useState<string | null>(null);
  const questionStartedAt = useRef<number>(Date.now());
  const submitLock = useRef(false);
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;

  const questions = useMemo(() => validQuestionsFor(state), [state]);
  const question = activeId ? questions.find((q) => q.id === activeId) : undefined;
  const classAnswers = state.progress.class_answers;
  const missedQuestions = questions.filter((q) => state.progress.missed_question_ids.includes(q.id));
  const unansweredCount = questions.filter((q) => !classAnswers[q.id]).length;
  const currentIndex = question ? questions.findIndex((q) => q.id === question.id) : -1;
  const answeredCurrent = Boolean(question && feedback?.questionId === question.id);
  const currentCorrect = answeredCurrent ? feedback!.correct : null;
  const closed = state.classroom.closed;
  const liveState = state.classroom.live_state;
  const classLocked = liveState === "ended";
  const classModeLocked = mode === "class" && classLocked;

  // Reset the per-question timer whenever the visible question changes.
  useEffect(() => {
    questionStartedAt.current = Date.now();
  }, [activeId]);

  // Poll classroom state for live status, leaderboard and teacher setting changes.
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const next = await getStudentState(classroomId, token);
        if (cancelled) return;
        setState(next);
        setConnectionNote(null);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
          onLeaveRef.current({ message: err.message });
          return;
        }
        setConnectionNote("Connection interrupted. Retrying…");
      }
    };
    const timer = window.setInterval(() => void tick(), 3000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void tick();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [classroomId, token]);

  function switchMode(nextMode: ClassroomMode) {
    setError(null);
    setFeedback(null);
    setSelectedOptionId(null);
    setMode(nextMode);
    setActiveId(nextMode === "class" && classLocked ? null : activeForMode(state, questions, nextMode));
    questionStartedAt.current = Date.now();
  }

  async function refreshAfterConflict(message: string) {
    try {
      const next = await getStudentState(classroomId, token);
      setState(next);
      const nextQuestions = validQuestionsFor(next);
      setFeedback(null);
      setSelectedOptionId(null);
      setActiveId(mode === "class" && next.classroom.live_state === "ended" ? null : activeForMode(next, nextQuestions, mode));
      setError(message);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        onLeaveRef.current({ message: err.message });
      } else {
        setError(message);
      }
    }
  }

  async function handleSelect(optionId: string) {
    if (!question || submitting || submitLock.current || answeredCurrent || closed || classModeLocked) return;
    submitLock.current = true;
    const isCorrect = optionId === question.correctId;
    const elapsedMs = Math.min(900000, Math.max(0, Date.now() - questionStartedAt.current));
    setError(null);
    setSelectedOptionId(optionId);
    setSubmitting(true);
    try {
      const response = await submitClassroomAnswer(classroomId, token, {
        question_id: question.id,
        correct: isCorrect,
        elapsed_ms: elapsedMs,
        mode,
      });
      setState(response.state);
      setFeedback({ questionId: question.id, correct: isCorrect });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "already_answered") {
          await refreshAfterConflict(err.message);
        } else if (err.status === 403 || err.code === "classroom_participant_required") {
          onLeaveRef.current({ message: err.message });
        } else if (err.code === "classroom_closed" || err.code === "live_ended") {
          await refreshAfterConflict(err.message);
        } else {
          setError(err.message);
          setSelectedOptionId(null);
        }
      } else {
        setError("Could not send your answer. Check your connection and try again.");
        setSelectedOptionId(null);
      }
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  function handleNext() {
    if (!question || classModeLocked) return;
    setError(null);
    setSelectedOptionId(null);
    setFeedback(null);
    questionStartedAt.current = Date.now();
    if (mode === "class") {
      const next = questions.find((q) => q.id !== question.id && !classAnswers[q.id]);
      setActiveId(next?.id ?? null);
    } else if (mode === "practice") {
      const index = questions.findIndex((q) => q.id === question.id);
      setActiveId(questions.length ? questions[(index + 1) % questions.length].id : null);
    } else {
      const pool = questions.filter((q) => state.progress.missed_question_ids.includes(q.id));
      if (pool.length === 0) {
        setActiveId(null);
        return;
      }
      const index = pool.findIndex((q) => q.id === question.id);
      setActiveId(index >= 0 ? pool[(index + 1) % pool.length].id : pool[0].id);
    }
  }

  let nextLabel = "Next question";
  if (answeredCurrent && question) {
    if (mode === "class") {
      const remaining = questions.filter((q) => q.id !== question.id && !classAnswers[q.id]).length;
      nextLabel = remaining > 0 ? "Next question" : "See class summary";
    } else if (mode === "adaptive") {
      const pool = questions.filter((q) => state.progress.missed_question_ids.includes(q.id));
      if (pool.length === 0) nextLabel = "Finish adaptive review";
      else if (pool.length === 1 && pool[0].id === question.id) nextLabel = "Try again";
      else nextLabel = "Next adaptive question";
    } else {
      nextLabel = "Next practice question";
    }
  }

  let questionLabel = "";
  if (question) {
    if (mode === "class") questionLabel = `Question ${currentIndex + 1} of ${questions.length}`;
    else if (mode === "practice") questionLabel = `Practice · ${currentIndex + 1} of ${questions.length}`;
    else questionLabel = `Adaptive · ${missedQuestions.length} to review`;
  }

  const hasLeaderboard = state.leaderboard !== null;
  const classFinished = mode === "class" && !classLocked && !question && !answeredCurrent;

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-4" data-testid="student-room">
      <header className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="eyebrow mb-1.5">OrthoScope Classroom · student</div>
            <h1 className="break-words font-display text-[26px] font-semibold leading-tight tracking-tight text-ink sm:text-[32px]">
              {state.classroom.title}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
              <span>You are</span>
              <span className="inline-flex items-center rounded-full border border-line bg-surface2 px-2.5 py-1 text-xs font-semibold text-ink">
                {state.participant.handle}
              </span>
              <span className="text-faint">Anonymous · no account needed</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onLeaveRef.current({ fresh: true })}
              title="Clear this device's student seat so the next student gets a new anonymous handle"
              className="min-h-9"
            >
              Switch student
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onLeaveRef.current({})} className="min-h-9">
              Leave classroom
            </Button>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {closed && (
            <p role="status" className="rounded-lg border border-line bg-surface2 px-3 py-2 text-[13px] text-ink">
              This classroom is closed. Your answers are saved for your teacher&apos;s report.
            </p>
          )}
          {!closed && liveState === "live" && (
            <div role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-teal/40 bg-teal-soft px-3 py-2 text-[13px] text-ink">
              <span className="inline-flex items-center gap-1.5 font-semibold text-teal">
                <span aria-hidden="true" className="inline-block h-2 w-2 animate-pulse rounded-full bg-teal" />
                LIVE NOW
              </span>
              <span>
                {state.classroom.leaderboard_enabled
                  ? "Live competition is on. The anonymous leaderboard updates as answers arrive."
                  : "Live competition is on. Your teacher has hidden the leaderboard."}
              </span>
            </div>
          )}
          {!closed && liveState === "ended" && (
            <p role="status" className="rounded-lg border border-line bg-surface2 px-3 py-2 text-[13px] text-muted">
              Live competition ended. Class answers are locked so final standings stay final; individual practice and adaptive review are still open.
            </p>
          )}
        </div>
      </header>

      <div className={clsx("grid gap-4", hasLeaderboard && "lg:grid-cols-[minmax(0,1fr)_300px]")}>
        <div className="min-w-0 space-y-4">
          {!closed && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <SegmentedTabs
                ariaLabel="Classroom modes"
                value={mode}
                onChange={(id) => switchMode(id as ClassroomMode)}
                tabs={[
                  {
                    id: "class",
                    label: classLocked ? "Class & live (locked)" : unansweredCount > 0 ? `Class & live (${unansweredCount})` : "Class & live",
                    tourId: "class-mode",
                  },
                  { id: "practice", label: "Practice" },
                  { id: "adaptive", label: missedQuestions.length > 0 ? `Adaptive review (${missedQuestions.length})` : "Adaptive review" },
                ]}
              />
              {mode === "class" && (
                <div className="min-w-[140px] flex-1 sm:max-w-[240px]">
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>Class progress</span>
                    <span className="tnum font-medium text-ink">
                      {state.progress.answered}/{state.progress.total}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface3" role="progressbar" aria-label="Class questions answered" aria-valuemin={0} aria-valuemax={state.progress.total} aria-valuenow={state.progress.answered}>
                    <div className="h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${Math.min(100, state.progress.completion_pct)}%` }} />
                  </div>
                </div>
              )}
            </div>
          )}

          {!closed && (
            <p className="text-xs leading-relaxed text-faint">
              {mode === "class"
                ? "One answer per question. Answers are scored in your browser for low-stakes feedback and are not proctored. Class answers count toward your teacher's report and, during a live round, the leaderboard."
                : mode === "practice"
                  ? "Practice any question as often as you like. Practice answers stay out of class stats and the leaderboard."
                  : "Built from questions you missed in any mode. Answer correctly to clear a question from this list."}
            </p>
          )}

          {connectionNote && (
            <p role="status" className="rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-ink">
              {connectionNote}
            </p>
          )}

          {error && !question && !classModeLocked && (
            <p role="alert" className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] text-danger">
              {error}
            </p>
          )}

          {closed && (
            <section className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
              <p className="eyebrow mb-1.5">Class summary</p>
              <h2 className="font-display text-2xl font-semibold text-ink">
                {state.progress.correct} of {state.progress.total} class answers correct
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                You answered {state.progress.answered} of {state.progress.total} questions ({formatPercent(state.progress.completion_pct)} complete). Practice and adaptive answers stay out of class stats.
              </p>
              {state.progress.missed_question_ids.length > 0 && (
                <p className="mt-2 text-[13px] text-muted">
                  {state.progress.missed_question_ids.length} missed question{state.progress.missed_question_ids.length === 1 ? "" : "s"} remain in your adaptive review list for next time.
                </p>
              )}
            </section>
          )}

          {!closed && classModeLocked && (
            <section className="rounded-xl border border-line bg-surface p-5 shadow-sm" data-testid="class-locked-panel">
              <p className="eyebrow mb-1.5">Class &amp; live · locked</p>
              <h2 className="font-display text-[26px] font-semibold leading-tight text-ink">
                The live round has ended
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                Class answers are locked so final standings stay final. You answered {state.progress.answered} of {state.progress.total} questions in class mode ({state.progress.correct} correct); those answers still count toward your teacher&apos;s report. Practice and adaptive review stay open and never affect class stats or rank.
              </p>
              {error && (
                <p role="alert" className="mt-3 rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] text-danger">
                  {error}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {missedQuestions.length > 0 && (
                  <Button variant="primary" className="min-h-10 px-4" onClick={() => switchMode("adaptive")}>
                    Review {missedQuestions.length} missed question{missedQuestions.length === 1 ? "" : "s"}
                  </Button>
                )}
                <Button variant={missedQuestions.length > 0 ? "secondary" : "primary"} className="min-h-10 px-4" onClick={() => switchMode("practice")}>
                  Open individual practice
                </Button>
              </div>
            </section>
          )}

          {!closed && !classModeLocked && question && (
            <QuestionCard
              key={`${mode}:${question.id}`}
              question={question}
              questionLabel={questionLabel}
              selectedOptionId={answeredCurrent ? selectedOptionId : submitting ? selectedOptionId : null}
              answered={answeredCurrent}
              correct={currentCorrect}
              submitting={submitting}
              error={error}
              nextLabel={nextLabel}
              onSelect={(optionId) => void handleSelect(optionId)}
              onNext={handleNext}
            />
          )}

          {!closed && !question && mode === "class" && classFinished && (
            <section className="rounded-xl border border-line bg-surface p-5 shadow-sm">
              <p className="eyebrow mb-1.5">Class assignment complete</p>
              <h2 className="font-display text-[26px] font-semibold leading-tight text-ink">
                {questions.length === 0
                  ? "This assignment has no questions yet."
                  : `You answered all ${questions.length} questions.`}
              </h2>
              {questions.length > 0 && (
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                  Class score (browser-scored; not proctored): <strong className="text-ink">{state.progress.correct} of {questions.length} correct</strong> ({formatPercent(state.progress.completion_pct)} complete). Your teacher&apos;s report shows class accuracy, completion and question-level results.
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {missedQuestions.length > 0 && (
                  <Button variant="primary" className="min-h-10 px-4" onClick={() => switchMode("adaptive")}>
                    Review {missedQuestions.length} missed question{missedQuestions.length === 1 ? "" : "s"}
                  </Button>
                )}
                <Button variant="secondary" className="min-h-10 px-4" onClick={() => switchMode("practice")}>
                  Individual practice
                </Button>
              </div>
            </section>
          )}

          {!closed && !question && mode === "adaptive" && !answeredCurrent && (
            <section className="rounded-xl border border-line bg-surface p-5 shadow-sm">
              <p className="eyebrow mb-1.5">Adaptive review</p>
              <h2 className="font-display text-[26px] font-semibold leading-tight text-ink">
                {state.progress.adaptive_attempts > 0 ? "Adaptive review complete" : "No missed questions right now"}
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                {missedQuestions.length === 0 && state.progress.adaptive_attempts > 0
                  ? "You cleared every question you missed. Answer more questions in class or practice; anything you miss appears here for focused review."
                  : "Answer questions in class or practice mode. Anything you miss appears here for focused review, and a correct answer clears it."}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="primary" className="min-h-10 px-4" onClick={() => switchMode("class")}>
                  Back to class
                </Button>
                <Button variant="secondary" className="min-h-10 px-4" onClick={() => switchMode("practice")}>
                  Practice all questions
                </Button>
              </div>
            </section>
          )}
        </div>

        {hasLeaderboard && state.leaderboard && (
          <aside aria-label="Anonymous leaderboard" className="min-w-0">
            <div className="rounded-xl border border-line bg-surface p-4 shadow-sm lg:sticky lg:top-[76px]">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  {liveState === "live" ? "Live leaderboard" : "Final leaderboard"}
                </h2>
                <span className="rounded-full bg-teal-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal">
                  Anonymous
                </span>
              </div>
              {state.progress.rank !== null && (
                <p className="mb-3 rounded-lg bg-surface2 px-3 py-2 text-xs text-muted">
                  Your rank: <strong className="text-ink">#{state.progress.rank}</strong>
                  {state.leaderboard_total ? ` of ${state.leaderboard_total}` : ""}
                </p>
              )}
              <ol className="space-y-1.5">
                {state.leaderboard.map((entry) => (
                  <li
                    key={`${entry.rank}-${entry.handle}`}
                    className={clsx(
                      "flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs",
                      entry.is_you ? "bg-teal-soft text-ink ring-1 ring-teal/30" : "bg-surface2 text-muted",
                    )}
                  >
                    <span className="tnum w-5 shrink-0 text-center font-semibold text-ink">{entry.rank}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">
                      {entry.handle}
                      {entry.is_you ? " (you)" : ""}
                    </span>
                    <span className="tnum shrink-0 text-right text-[11px] text-muted">
                      {entry.correct}/{entry.total} · {formatElapsed(entry.elapsed_ms)}
                    </span>
                  </li>
                ))}
              </ol>
              {state.leaderboard_total !== null && state.leaderboard_total > state.leaderboard.length && (
                <p className="mt-2 text-[11px] text-faint">Top {state.leaderboard.length} of {state.leaderboard_total} participants shown.</p>
              )}
              <p className="mt-3 text-[11px] leading-relaxed text-faint">
                Ranked by class answers correct, then total time. Practice answers are not ranked.
              </p>
            </div>
          </aside>
        )}
      </div>

      {!closed && liveState === "idle" && state.leaderboard === null && (
        <p className="text-center text-xs text-faint">
          {CLASSROOM_MODE_LABELS[mode]} · No account, real name, email or IP address is collected from students.
        </p>
      )}
      <p className="text-center text-[11px] leading-relaxed text-faint">
        Shared device? Choose Switch student to clear this seat and give the next student a new anonymous handle.
      </p>
    </div>
  );
}
