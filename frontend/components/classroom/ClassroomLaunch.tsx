import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";

/**
 * Discreet entry point inside Educators. Hidden in the static education build,
 * which has no classroom API or /classroom route.
 */
export function ClassroomLaunch() {
  if (process.env.NEXT_PUBLIC_EDUCATION_STATIC === "1") return null;
  return (
    <section
      aria-labelledby="classroom-launch-heading"
      data-testid="classroom-launch"
      className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-5"
    >
      <div className="min-w-0">
        <p className="eyebrow mb-1.5">Optional · OrthoScope Classroom</p>
        <h2 id="classroom-launch-heading" className="font-display text-[22px] font-semibold leading-snug tracking-tight text-ink">
          Run a live or self-paced classroom
        </h2>
        <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted">
          Create a class with a six-digit join code. Assign existing quizzes, identification exercises and clinical cases; run a live competition, review adaptive practice and download class reports.
        </p>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-faint">
          Optional and separate from the assignment builder above. No student accounts, names or personal details; students use anonymous handles.
        </p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-0 sm:shrink-0">
        <Link
          href="/classroom?role=teacher"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-ink px-3.5 text-[13px] font-semibold text-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          <Users size={14} aria-hidden />
          Open Classroom
          <ArrowRight size={13} aria-hidden />
        </Link>
        <Link
          href="/classroom"
          className="inline-flex min-h-10 items-center rounded-md border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          Join a class
        </Link>
      </div>
    </section>
  );
}
