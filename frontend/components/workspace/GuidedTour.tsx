"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, CircleHelp, Keyboard, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { isStaticEducation } from "@/lib/api";
import { TOUR_QUIZ, TOUR_VERSION, currentTourStep, type TourState, type TourStored, type TourStep } from "@/lib/tourState";

/**
 * Compact first-visit invitation shown beside the live preview. It never replaces
 * a requested case or opens a second competing tutorial.
 */
export function TourInvitation({
  stored,
  canStart,
  preparing,
  unavailableReason,
  onStart,
  onResume,
  onRestart,
  onDismiss,
}: {
  stored: TourStored | null;
  canStart: boolean;
  preparing?: boolean;
  unavailableReason?: string | null;
  onStart: () => void;
  onResume?: () => void;
  onRestart?: () => void;
  onDismiss: () => void;
}) {
  if (!canStart) {
    return (
      <div className="mb-3 rounded-md border border-line bg-surface2 px-3 py-2 text-[12px] text-muted" data-tour="tour-invitation">
        <span className="font-medium text-ink">Guided walkthrough:</span> no usable scan is available right now.{" "}
        <Link href="/learn" className="font-medium text-accent hover:underline">
          Open the text lesson
        </Link>
        {unavailableReason ? <span className="ml-1 text-faint">({unavailableReason})</span> : null}
      </div>
    );
  }
  const resumable = stored && (stored.status === "in_progress" || stored.status === "exited");
  if (stored && (stored.status === "dismissed" || stored.status === "completed")) return null;
  return (
    <div
      className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-md border border-line bg-surface px-3 py-2"
      data-tour="tour-invitation"
    >
      <p className="min-w-0 text-[12px] leading-snug text-muted">
        <span className="font-medium text-ink">New to the viewer?</span> Learn the scan by moving it yourself. About 60 seconds.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {resumable ? (
          <>
            <Button size="sm" variant="primary" onClick={onResume ?? onStart} disabled={preparing} data-tour="tour-start">
              {preparing ? "Preparing your scan…" : "Resume walkthrough"} <ArrowRight size={13} aria-hidden />
            </Button>
            <Button size="sm" variant="secondary" onClick={onRestart ?? onStart} disabled={preparing} data-tour="tour-restart">
              Restart
            </Button>
          </>
        ) : (
          <Button size="sm" variant="primary" onClick={onStart} disabled={preparing} data-tour="tour-start">
            {preparing ? "Preparing your scan…" : "Guide me through a scan"} <ArrowRight size={13} aria-hidden />
          </Button>
        )}
        <button type="button" onClick={onDismiss} className="text-[12px] font-medium text-muted hover:text-ink hover:underline" data-tour="tour-explore">
          Explore on my own
        </button>
      </div>
    </div>
  );
}

/**
 * The active guided panel. It contains the instruction, the real controls live in
 * the viewer, and the exit/back/skip controls. There is deliberately no Next-only
 * completion path: actions advance only after the image actually updates.
 */
export function GuidedTourPanel({
  state,
  waitingHint,
  canRetry,
  onRetry,
  onExit,
  onSkip,
  onBack,
  onQuizAnswer,
  onTryAnother,
  onReplay,
  onCloseCompleted,
  compareUrl,
}: {
  state: TourState;
  waitingHint?: string | null;
  canRetry?: boolean;
  onRetry?: () => void;
  onExit: () => void;
  onSkip: () => void;
  onBack: () => void;
  onQuizAnswer: (optionId: string) => void;
  onTryAnother: () => void;
  onReplay: () => void;
  onCloseCompleted: () => void;
  compareUrl?: string | null;
}) {
  const step = currentTourStep(state);
  const completed = state.phase === "completed";
  if (!step && !completed) return null;

  if (completed) {
    const skipped = state.skipped.length;
    return (
      <section
        aria-label="Walkthrough complete"
        data-tour="tour-complete"
        className="mb-3 rounded-md border border-teal/40 bg-teal-soft/60 px-3 py-3"
      >
        <div className="flex items-start gap-2">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-teal" aria-hidden />
          <div className="min-w-0">
            <p className="font-display text-[16px] font-semibold leading-snug text-ink">You moved through the scan yourself.</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
              {skipped > 0
                ? `${skipped} optional ${skipped === 1 ? "step was" : "steps were"} skipped, so ${skipped === 1 ? "it is" : "they are"} not counted as performed.`
                : "You changed the layer, changed the view, checked the model input and saw what influenced the score."}{" "}
              The colors show what influenced this score. They cannot confirm an injury.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button size="sm" variant="primary" onClick={onTryAnother}>
                Try another scan
              </Button>
              {compareUrl && (
                <Link href={compareUrl} className="inline-flex h-7 items-center gap-1 rounded border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink hover:border-ink">
                  See how the models compare <ArrowRight size={12} aria-hidden />
                </Link>
              )}
              <Button size="sm" variant="ghost" onClick={onReplay}>
                <RotateCcw size={12} aria-hidden /> Replay
              </Button>
              <button type="button" onClick={onCloseCompleted} className="ml-auto inline-flex items-center gap-1 text-[11.5px] text-muted hover:text-ink">
                <X size={12} aria-hidden /> Close
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!step) return null;
  const isQuiz = step.kind === "quiz";
  const feedback = state.quizChoice ? TOUR_QUIZ.feedback[state.quizChoice] : null;

  return (
    <section
      aria-label="Guided walkthrough"
      aria-live="polite"
      data-tour="tour-instruction"
      className="mb-3 rounded-md border border-teal/40 bg-surface px-3 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">
          Guided walkthrough · step {state.index + 1} of {state.steps.length}
        </span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onExit} data-tour="tour-exit" className="inline-flex items-center gap-1 text-[11.5px] font-medium text-muted hover:text-ink">
            <X size={12} aria-hidden /> Exit tour (Esc)
          </button>
        </div>
      </div>

      {isQuiz ? (
        <div data-tour="tour-quiz" className="mt-1.5">
          <h2 className="font-display text-[17px] font-semibold leading-snug text-ink">{TOUR_QUIZ.question}</h2>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-3" role="radiogroup" aria-label="Walkthrough question">
            {TOUR_QUIZ.options.map((opt) => {
              const selected = state.quizChoice === opt.id;
              const isCorrect = opt.id === TOUR_QUIZ.correctId && state.quizCorrect;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-answer-id={opt.id}
                  onClick={() => onQuizAnswer(opt.id)}
                  disabled={state.quizCorrect}
                  className={`rounded border px-2.5 py-2 text-left text-[12px] leading-snug transition-colors ${
                    isCorrect
                      ? "border-teal bg-teal-soft text-ink"
                      : selected
                        ? "border-warn bg-warn-soft text-ink"
                        : "border-line bg-surface text-ink hover:border-line-strong"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {feedback && (
            <p className={`mt-2 rounded border-l-2 px-2.5 py-1.5 text-[12px] leading-relaxed text-ink ${state.quizCorrect ? "border-l-success bg-success-soft/60" : "border-l-warn bg-warn-soft/60"}`}>
              {feedback}
            </p>
          )}
        </div>
      ) : (
        <>
          <h2 className="mt-1 font-display text-[17px] font-semibold leading-snug text-ink">{step.instruction}</h2>
          {state.awaiting && <p className="mt-0.5 text-[11.5px] text-muted">{waitingHint || "Waiting for the image to update…"}</p>}
          {canRetry && onRetry && (
            <button type="button" onClick={onRetry} className="mt-1 text-[11.5px] font-medium text-accent hover:underline">
              Retry loading this image
            </button>
          )}
        </>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={onBack} disabled={state.index === 0 || isQuiz} data-tour="tour-back" className="h-7 px-2 text-[11.5px]">
          <ArrowLeft size={12} aria-hidden /> Back
        </Button>
        {!isQuiz && (
          <Button size="sm" variant="ghost" onClick={onSkip} data-tour="tour-skip" className="h-7 px-2 text-[11.5px]">
            Skip step
          </Button>
        )}
        <span className="ml-auto font-mono text-[10px] text-faint">v{TOUR_VERSION}</span>
      </div>
    </section>
  );
}

/**
 * Permanent Help control: replay walkthrough, keyboard shortcuts and a glossary
 * link. Keyboard shortcuts open in an accessible modal (Escape closes and returns focus).
 */
export function WorkspaceHelp({
  onReplayWalkthrough,
  canReplay,
}: {
  onReplayWalkthrough: () => void;
  canReplay: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const helpRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) && helpRef.current && !helpRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Close only the menu; do not let the workspace Escape handler exit the tour.
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        helpRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!shortcutsOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setShortcutsOpen(false);
        previous?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    window.setTimeout(() => dialogRef.current?.focus(), 0);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [shortcutsOpen]);

  const closeShortcuts = () => {
    setShortcutsOpen(false);
    helpRef.current?.focus();
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        ref={helpRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        data-tour="help-button"
        className="inline-flex h-8 items-center gap-1.5 rounded border border-line bg-surface px-2.5 text-[12px] font-medium text-ink hover:bg-surface2"
      >
        <CircleHelp size={14} aria-hidden /> Help
      </button>
      {open && (
        <div role="menu" aria-label="Workspace help" className="absolute right-0 top-9 z-40 w-56 rounded-md border border-line bg-surface p-1.5 shadow-lg">
          <button
            type="button"
            role="menuitem"
            disabled={!canReplay}
            onClick={() => {
              setOpen(false);
              onReplayWalkthrough();
            }}
            className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-[12.5px] text-ink hover:bg-surface2 disabled:opacity-45"
          >
            <RotateCcw size={13} aria-hidden /> Replay walkthrough
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setShortcutsOpen(true);
            }}
            className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-[12.5px] text-ink hover:bg-surface2"
          >
            <Keyboard size={13} aria-hidden /> Keyboard shortcuts
          </button>
          {!isStaticEducation() && (
            <Link
              href="/glossary"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-[12.5px] text-ink hover:bg-surface2"
            >
              <CircleHelp size={13} aria-hidden /> Glossary of terms
            </Link>
          )}
        </div>
      )}

      {shortcutsOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) closeShortcuts(); }}>
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-title"
            tabIndex={-1}
            data-tour="shortcuts-dialog"
            className="w-full max-w-md rounded-md border border-line bg-surface p-4 shadow-xl outline-none"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="shortcuts-title" className="font-display text-[18px] font-semibold text-ink">
                Keyboard shortcuts
              </h2>
              <button type="button" onClick={closeShortcuts} aria-label="Close keyboard shortcuts" className="inline-flex h-8 w-8 items-center justify-center rounded text-muted hover:bg-surface2 hover:text-ink">
                <X size={15} aria-hidden />
              </button>
            </div>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[12.5px]">
              {[
                ["← / →", "Previous or next slice in the focused viewer"],
                ["↑ / ↓", "Previous or next slice in the focused viewer"],
                ["+ / −", "Zoom in or out"],
                ["0", "Reset zoom and pan"],
                ["Drag", "Pan the image when zoomed"],
                ["Esc", "Exit the guided walkthrough or close a dialog"],
                ["Tab", "Move between controls (all steps work without dragging)"],
              ].map(([key, meaning]) => (
                <div key={key} className="contents">
                  <dt className="font-mono text-[11px] font-semibold text-ink">{key}</dt>
                  <dd className="text-muted">{meaning}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 border-t border-line pt-2 text-[11px] leading-relaxed text-muted">
              Simulated synthetic scan · education only. Heatmaps show model sensitivity, not a verified injury location.
            </p>
            <div className="mt-3 flex justify-end">
              <Button size="sm" variant="secondary" onClick={closeShortcuts}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Re-exported for tests and workspace code that builds the dynamic step list. */
export type { TourStep };
