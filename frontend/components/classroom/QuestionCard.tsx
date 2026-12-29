"use client";

import { clsx } from "clsx";
import { AnnotatedXray } from "@/components/explore/AnnotatedXray";
import { Button } from "@/components/ui/Button";
import {
  CLASSROOM_KIND_LABELS,
  type ClassroomQuestionContent,
} from "@/lib/classroom";

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];

export interface QuestionCardProps {
  question: ClassroomQuestionContent;
  questionLabel: string;
  selectedOptionId: string | null;
  answered: boolean;
  correct: boolean | null;
  submitting: boolean;
  error: string | null;
  nextLabel: string;
  onSelect: (optionId: string) => void;
  onNext: () => void;
}

export function QuestionCard({
  question,
  questionLabel,
  selectedOptionId,
  answered,
  correct,
  submitting,
  error,
  nextLabel,
  onSelect,
  onNext,
}: QuestionCardProps) {
  const correctOption = question.options.find((option) => option.id === question.correctId);
  const headingPrefix = question.kind === "case" ? "Clinical case" : CLASSROOM_KIND_LABELS[question.kind];
  // Case activity labels name the diagnosis, so reveal the activity only after answering.
  const activityHint = answered || question.kind !== "case" ? question.activityLabel : `${questionLabel} · documented example`;

  return (
    <section aria-labelledby="classroom-question-prompt" className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-teal-soft px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-teal">
            {headingPrefix}
          </span>
          <span className="text-xs text-faint">{activityHint}</span>
        </div>
        <span className="tnum text-xs font-medium text-muted">{questionLabel}</span>
      </div>

      {question.kind === "identify" && question.imageId && question.structureId && (
        <div className="mb-4 overflow-hidden rounded-lg border border-line bg-canvas">
          <AnnotatedXray
            imageId={question.imageId}
            variant="quiz"
            quizStructureId={question.structureId}
            trackEvents={false}
            showHeader={false}
            showCredit={false}
            heightClass="h-[280px] sm:h-[350px]"
          />
        </div>
      )}

      {question.kind === "case" && (
        <figure className="mb-4 overflow-hidden rounded-lg border border-line bg-canvas">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={question.imageFile}
            alt={question.imageAlt ?? "Documented clinical case image"}
            className="mx-auto max-h-[270px] w-full object-contain"
            loading="lazy"
          />
          <figcaption className="border-t border-line px-3 py-2 text-[11px] leading-relaxed text-faint">
            Documented teaching example · not medically reviewed
            {question.imageAttribution ? ` · ${question.imageAttribution}` : ""}
          </figcaption>
        </figure>
      )}

      <h2 id="classroom-question-prompt" className="text-[17px] font-semibold leading-snug text-ink sm:text-[19px]">
        {question.prompt}
      </h2>
      {question.kind === "identify" && (
        <p className="mt-1 text-xs text-muted">Draft teaching annotation. Choose the name that matches the highlighted structure.</p>
      )}

      <div role="group" aria-labelledby="classroom-question-prompt" className="mt-4 grid gap-2">
        {question.options.map((option, index) => {
          const isCorrectOption = option.id === question.correctId;
          const isSelected = option.id === selectedOptionId;
          const showCorrect = answered && isCorrectOption;
          const showWrong = answered && isSelected && !isCorrectOption;
          return (
            <button
              key={option.id}
              type="button"
              disabled={answered || submitting}
              onClick={() => onSelect(option.id)}
              className={clsx(
                "flex min-h-11 w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-[13.5px] leading-snug transition-colors",
                "disabled:cursor-default",
                !answered && "border-line bg-surface hover:border-ink hover:bg-surface2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal",
                answered && !showCorrect && !showWrong && "border-line bg-surface text-muted opacity-65",
                showCorrect && "border-success bg-success-soft text-ink",
                showWrong && "border-danger bg-danger-soft text-ink",
                isSelected && submitting && "border-teal bg-teal-soft",
              )}
            >
              <span
                aria-hidden="true"
                className={clsx(
                  "tnum mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[11px] font-semibold",
                  showCorrect && "border-success bg-success text-white",
                  showWrong && "border-danger bg-danger text-white",
                  !showCorrect && !showWrong && "border-line-strong bg-surface2 text-muted",
                )}
              >
                {OPTION_LETTERS[index] ?? index + 1}
              </span>
              <span className="min-w-0 flex-1">
                {option.label}
                {showCorrect && <span className="sr-only"> (correct answer)</span>}
                {showWrong && <span className="sr-only"> (your answer, incorrect)</span>}
              </span>
              {showCorrect && <span aria-hidden="true" className="text-sm font-semibold text-success">✓</span>}
              {showWrong && <span aria-hidden="true" className="text-sm font-semibold text-danger">✕</span>}
            </button>
          );
        })}
        {submitting && <p className="text-xs text-muted" role="status">Checking your answer…</p>}
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] text-danger">
          {error}
        </p>
      )}

      {answered && correct !== null && (
        <div
          role="status"
          aria-live="polite"
          className={clsx(
            "mt-4 rounded-lg border p-3.5",
            correct ? "border-success/40 bg-success-soft" : "border-warn/40 bg-warn-soft",
          )}
        >
          <p className={clsx("text-sm font-semibold", correct ? "text-success" : "text-ink")}>
            {correct ? "Correct" : "Not quite"}
          </p>
          {!correct && correctOption && (
            <p className="mt-1 text-[13px] font-medium text-ink">Correct answer: {correctOption.label}</p>
          )}
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{question.explanation}</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-faint">
              {question.kind === "quiz" ? "Lesson knowledge check" : "Educational use only. Not medical advice."}
            </span>
            <Button variant="primary" onClick={onNext} className="min-h-10 px-4">
              {nextLabel}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
