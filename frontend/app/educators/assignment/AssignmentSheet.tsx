"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronLeft, Eye, EyeOff, Printer } from "lucide-react";
import { LESSON_CONTENT } from "@/lib/lessons.data";
import { assignmentImages, assignmentMinutes, parseAssignmentQuery } from "@/lib/assignments";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export default function AssignmentSheet() {
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const spec = useMemo(() => parseAssignmentQuery(new URLSearchParams(queryString)), [queryString]);
  const images = useMemo(() => assignmentImages(spec), [spec]);
  const [answersVisible, setAnswersVisible] = useState(false);
  const printMode = searchParams.get("print") === "1";
  const hasContent = spec.lessonIds.length > 0 || spec.caseIds.length > 0 || spec.imageIds.length > 0;

  useEffect(() => {
    if (!printMode || !hasContent) return;
    const timer = setTimeout(() => window.print(), 700);
    return () => clearTimeout(timer);
  }, [printMode, hasContent]);

  const lessons = spec.lessonIds.map((id) => LESSON_CONTENT[id]).filter(Boolean);

  if (!hasContent) {
    return (
      <div className="mx-auto max-w-2xl py-10 text-center">
        <h1 className="font-display text-[24px] font-semibold text-ink">This activity link has no content</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          The link may be incomplete. Open the educator dashboard to choose lessons and images and create a new activity link.
        </p>
        <Link
          href="/educators#assignment-builder"
          className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded bg-ink px-4 text-[12.5px] font-semibold text-bg hover:opacity-90"
        >
          <ChevronLeft size={14} aria-hidden /> Back to the assignment builder
        </Link>
      </div>
    );
  }

  return (
    <div className="print-sheet mx-auto max-w-[900px]">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/educators#assignment-builder" className="inline-flex min-h-10 items-center gap-1.5 text-[12.5px] font-medium text-accent hover:underline">
          <ChevronLeft size={14} aria-hidden /> Back to the assignment builder
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {spec.answerKey ? (
            <button
              type="button"
              onClick={() => setAnswersVisible((v) => !v)}
              aria-pressed={answersVisible}
              className="inline-flex min-h-10 items-center gap-1.5 rounded border border-line bg-surface px-3 text-[12.5px] font-medium text-ink hover:border-line-strong"
            >
              {answersVisible ? <EyeOff size={13} aria-hidden /> : <Eye size={13} aria-hidden />}
              {answersVisible ? "Hide instructor answer key" : "Reveal instructor answer key"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded bg-ink px-3.5 text-[12.5px] font-semibold text-bg hover:opacity-90"
          >
            <Printer size={13} aria-hidden /> Print or save as PDF
          </button>
        </div>
      </div>

      <article className="rounded-lg border border-line bg-surface px-5 py-6 sm:px-8 sm:py-8 print:rounded-none print:border-0 print:bg-white print:p-0">
        <header className="border-b border-line pb-4 print:border-neutral-300">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-teal">OrthoScope · imaging activity</p>
          <h1 className="mt-1.5 font-display text-[27px] font-semibold leading-tight text-ink print:text-black sm:text-[31px]">{spec.title}</h1>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted print:text-neutral-700">
            Name: ______________________________ &nbsp;&nbsp; Date: ____________________
          </p>
          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-ink print:text-black">
            <div className="flex gap-1.5">
              <dt className="text-muted print:text-neutral-600">Lessons:</dt>
              <dd className="font-semibold">{lessons.length}</dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="text-muted print:text-neutral-600">Images:</dt>
              <dd className="font-semibold">{images.length}</dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="text-muted print:text-neutral-600">Estimated time:</dt>
              <dd className="font-semibold">about {assignmentMinutes(spec)} minutes</dd>
            </div>
          </dl>
          <p className="mt-3 rounded border border-line bg-bg px-3 py-2 text-[11.5px] leading-relaxed text-muted print:border-neutral-300 print:bg-white print:text-neutral-700">
            Education only. OrthoScope images and annotations are not medically reviewed and do not replace clinical training or a
            diagnosis. Each lesson links to the matching interactive page on OrthoScope; the knowledge checks below can be answered
            on paper.
          </p>
        </header>

        {lessons.length > 0 ? (
          <section className="mt-5" aria-label="Lessons and questions">
            <h2 className="font-display text-[19px] font-semibold text-ink print:text-black">Part 1 · Learn and answer</h2>
            <ol className="mt-3 space-y-5">
              {lessons.map((lesson, index) => (
                <li key={lesson.id} className="break-inside-avoid border-b border-line pb-4 last:border-b-0 print:border-neutral-300">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h3 className="font-display text-[16.5px] font-semibold leading-snug text-ink print:text-black">
                      {index + 1}. {lesson.title}
                    </h3>
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-faint print:text-neutral-600">
                      {lesson.level} · about {lesson.minutes} min
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted print:text-neutral-700">
                    Read the lesson and try the activity:{" "}
                    <span className="break-all font-mono text-[11px] text-ink print:text-black">/learn#{lesson.id}</span>
                  </p>
                  <p className="mt-2 text-[13px] font-medium leading-relaxed text-ink print:text-black">{lesson.quiz.question}</p>
                  <ol className="mt-1.5 space-y-1">
                    {lesson.quiz.options.map((opt, i) => (
                      <li key={opt.id} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-ink/90 print:text-black">
                        <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line font-mono text-[9.5px] font-semibold text-muted print:border-neutral-500 print:text-black">
                          {LETTERS[i]}
                        </span>
                        <span>{opt.label}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-2 text-[12px] text-muted print:text-neutral-700">
                    Answer: ________ &nbsp; Explanation in your own words: ________________________________________________
                  </p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {images.length > 0 ? (
          <section className="mt-6" aria-label="Imaging examples">
            <h2 className="font-display text-[19px] font-semibold text-ink print:text-black">
              Part {lessons.length > 0 ? "2" : "1"} · Imaging examples
            </h2>
            <p className="mt-1 text-[12px] leading-relaxed text-muted print:text-neutral-700">
              Look at each image. Write two structures you can identify and one question you still have. Open the interactive
              version for labels, zoom and the full source credit.
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 print:grid-cols-2">
              {images.map((img, i) => (
                <figure key={`${img.kind}-${img.id}`} className="break-inside-avoid rounded border border-line bg-bg p-3 print:border-neutral-300 print:bg-white">
                  <div className="flex h-[190px] items-center justify-center overflow-hidden rounded bg-black/90">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.src} alt={img.title} className="max-h-full max-w-full object-contain" loading="lazy" />
                  </div>
                  <figcaption className="mt-2">
                    <p className="text-[12.5px] font-semibold leading-snug text-ink print:text-black">
                      {i + 1}. {img.title}
                    </p>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted print:text-neutral-600">{img.attribution}</p>
                    <p className="no-print mt-1 text-[11px] font-medium text-accent">
                      {img.href.startsWith("/cases") ? "Documented example (not medically reviewed)" : "Reference image with source credit"}
                    </p>
                    <p className="mt-2 text-[11.5px] text-muted print:text-neutral-700">Two structures: ____________________________________________</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        ) : null}

        {spec.answerKey && answersVisible ? (
          <section className="mt-7 border-t-2 border-ink pt-4 print:border-black" id="answer-key" aria-label="Instructor answer key">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-teal print:text-black">Instructor copy · answer key</p>
            <h2 className="mt-1 font-display text-[19px] font-semibold text-ink print:text-black">Answer key and explanations</h2>
            <ol className="mt-2.5 space-y-3">
              {lessons.map((lesson, index) => {
                const correctIndex = lesson.quiz.options.findIndex((o) => o.id === lesson.quiz.correct);
                const correctOption = lesson.quiz.options[correctIndex];
                const explanation = lesson.quiz.feedback?.[lesson.quiz.correct] ?? lesson.quiz.success;
                return (
                  <li key={lesson.id} className="break-inside-avoid text-[12.5px] leading-relaxed text-ink print:text-black">
                    <p className="font-semibold">
                      {index + 1}. {lesson.title}
                    </p>
                    <p className="mt-0.5">
                      Correct answer: <span className="font-semibold">{LETTERS[correctIndex] ?? "?"} · {correctOption?.label ?? ""}</span>
                    </p>
                    <p className="mt-0.5 text-muted print:text-neutral-700">
                      {explanation} {lesson.quiz.success && lesson.quiz.success !== explanation ? lesson.quiz.success : ""}
                    </p>
                  </li>
                );
              })}
            </ol>
            <p className="mt-3 text-[11px] leading-relaxed text-muted print:text-neutral-600">
              These are draft educational checks written for OrthoScope 2.0, not clinically validated assessment items. Review
              wording before high-stakes use.
            </p>
          </section>
        ) : spec.answerKey && !answersVisible ? (
          <p className="no-print mt-6 flex items-start gap-2 rounded border border-line bg-bg px-3 py-2 text-[11.5px] leading-relaxed text-muted">
            <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-teal" aria-hidden />
            An instructor answer key is included with this activity. It stays hidden on screen so the page can be projected;
            select &ldquo;Reveal instructor answer key&rdquo; before printing an instructor copy.
          </p>
        ) : null}

        <footer className="mt-6 border-t border-line pt-3 text-[10.5px] leading-relaxed text-faint print:border-neutral-300 print:text-neutral-600">
          Created with OrthoScope&rsquo;s free educator tools. This page stores no student data and has no tracking scripts beyond
          aggregate, anonymous page analytics. Educational resource; not a medical device.
        </footer>
      </article>
    </div>
  );
}
