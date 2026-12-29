"use client";

import { useMemo, useState, type FormEvent } from "react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { ApiError } from "@/lib/api";
import { createClassroom } from "@/lib/classroomApi";
import {
  CLASSROOM_ACTIVITIES,
  CLASSROOM_ACTIVITY_BY_ID,
  CLASSROOM_ACTIVITY_LIMIT,
  CLASSROOM_QUESTION_LIMIT,
  CLASSROOM_TITLE_MAX,
  DEFAULT_CLASSROOM_ACTIVITY_IDS,
  DEFAULT_CLASSROOM_TITLE,
  buildClassroomAssignment,
  classroomActivitiesByKind,
  totalQuestionsForActivities,
  type ClassroomCreatedResponse,
  type ClassroomKind,
} from "@/lib/classroom";

export interface CreateClassroomFormProps {
  onCreated: (result: ClassroomCreatedResponse) => void;
  onCancel?: () => void;
}

export function CreateClassroomForm({ onCreated, onCancel }: CreateClassroomFormProps) {
  const [title, setTitle] = useState(DEFAULT_CLASSROOM_TITLE);
  const [leaderboard, setLeaderboard] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => [...DEFAULT_CLASSROOM_ACTIVITY_IDS]);
  const [kind, setKind] = useState<ClassroomKind>("quiz");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedActivities = useMemo(
    () => CLASSROOM_ACTIVITIES.filter((activity) => selectedSet.has(activity.id)),
    [selectedSet],
  );
  const totalQuestions = totalQuestionsForActivities(selectedIds);
  const visibleActivities = classroomActivitiesByKind(kind);

  function toggleActivity(activityId: string) {
    setNotice(null);
    if (selectedSet.has(activityId)) {
      setSelectedIds((prev) => prev.filter((id) => id !== activityId));
      return;
    }
    const activity = CLASSROOM_ACTIVITY_BY_ID[activityId];
    if (!activity) return;
    if (selectedIds.length >= CLASSROOM_ACTIVITY_LIMIT) {
      setNotice(`A classroom can include up to ${CLASSROOM_ACTIVITY_LIMIT} activities. Remove one before adding another.`);
      return;
    }
    const nextTotal = totalQuestionsForActivities([...selectedIds, activityId]);
    if (nextTotal > CLASSROOM_QUESTION_LIMIT) {
      setNotice(
        `This classroom allows up to ${CLASSROOM_QUESTION_LIMIT} questions. “${activity.label}” has ${activity.questionCount} questions and would bring the total to ${nextTotal}. Remove an activity first.`,
      );
      return;
    }
    setSelectedIds((prev) => [...prev, activityId]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const cleanTitle = title.trim().split(/\s+/).join(" ").slice(0, CLASSROOM_TITLE_MAX);
    if (cleanTitle.length < 2) {
      setError("Add a classroom title with at least 2 characters.");
      return;
    }
    if (selectedIds.length === 0) {
      setError("Choose at least one activity for this classroom.");
      return;
    }
    setSubmitting(true);
    try {
      const assignment = buildClassroomAssignment(selectedIds);
      const result = await createClassroom({
        title: cleanTitle,
        leaderboard_enabled: leaderboard,
        activities: assignment.activities,
        questions: assignment.questions,
      });
      onCreated(result);
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else if (err instanceof Error) setError(err.message);
      else setError("Could not create the classroom. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5" data-testid="create-classroom-form">
      <div className="mb-4">
        <p className="eyebrow mb-1.5">For teachers · no account needed</p>
        <h2 className="font-display text-[26px] font-semibold leading-tight tracking-tight text-ink">Create a classroom</h2>
        <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-muted">
          Pick existing lesson quizzes, anatomical identification exercises and clinical cases. Students join with a six-digit code and an anonymous handle.
        </p>
      </div>

      <div className="grid gap-4">
        <div>
          <label htmlFor="classroom-title" className="mb-1 block text-[13px] font-medium text-ink">
            Classroom title
          </label>
          <input
            id="classroom-title"
            name="title"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={CLASSROOM_TITLE_MAX}
            required
            autoComplete="off"
            placeholder="e.g. Period 3 · Imaging foundations"
            className="h-10 w-full rounded-lg border border-line-strong bg-bg px-3 text-[14px] text-ink outline-none placeholder:text-faint focus:border-teal focus:ring-2 focus:ring-teal/20"
          />
          <p className="mt-1 text-[11.5px] leading-relaxed text-faint">
            2–{CLASSROOM_TITLE_MAX} characters. Do not include student names or personal information.
          </p>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-surface2/60 px-3 py-3">
          <input
            type="checkbox"
            checked={leaderboard}
            onChange={(event) => setLeaderboard(event.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--teal)]"
          />
          <span className="min-w-0">
            <span className="block text-[13px] font-medium text-ink">Show the anonymous leaderboard to students</span>
            <span className="mt-0.5 block text-[12px] leading-relaxed text-muted">
              Visible only while a live round is active or after it ends. Students see auto-generated handles, never real names. You always see rankings in the teacher report.
            </span>
          </span>
        </label>

        <fieldset className="min-w-0">
          <legend className="mb-2 w-full">
            <span className="flex flex-wrap items-end justify-between gap-2">
              <span>
                <span className="block text-[13px] font-medium text-ink">Assign activities</span>
                <span className="mt-0.5 block text-[12px] text-muted">
                  Quizzes, identification images and clinical cases from Explore and Learn.
                </span>
              </span>
              <span
                className={clsx(
                  "tnum rounded-full px-2.5 py-1 text-[11px] font-semibold",
                  totalQuestions > CLASSROOM_QUESTION_LIMIT ? "bg-danger-soft text-danger" : "bg-teal-soft text-teal",
                )}
              >
                {selectedActivities.length} activities · {totalQuestions}/{CLASSROOM_QUESTION_LIMIT} questions
              </span>
            </span>
          </legend>

          <div className="mb-2">
            <SegmentedTabs
              ariaLabel="Activity type"
              size="sm"
              value={kind}
              onChange={(id) => setKind(id as ClassroomKind)}
              tabs={[
                { id: "quiz", label: `Lesson quizzes (${classroomActivitiesByKind("quiz").length})` },
                { id: "identify", label: `Identification (${classroomActivitiesByKind("identify").length})` },
                { id: "case", label: `Clinical cases (${classroomActivitiesByKind("case").length})` },
              ]}
            />
          </div>

          <div className="max-h-[350px] space-y-1.5 overflow-y-auto rounded-lg border border-line bg-surface2/40 p-2">
            {visibleActivities.map((activity) => {
              const selected = selectedSet.has(activity.id);
              return (
                <label
                  key={activity.id}
                  className={clsx(
                    "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 transition-colors",
                    selected ? "border-teal/50 bg-teal-soft/60" : "border-transparent bg-surface hover:border-line hover:bg-surface2",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleActivity(activity.id)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--teal)]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium leading-snug text-ink">{activity.label}</span>
                    <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">{activity.detail}</span>
                  </span>
                  <span className="tnum mt-0.5 shrink-0 rounded-full bg-surface3 px-2 py-0.5 text-[10.5px] font-medium text-muted">
                    {activity.questionCount}q
                  </span>
                </label>
              );
            })}
          </div>

          {notice && (
            <p role="status" className="mt-2 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-[12.5px] text-ink">
              {notice}
            </p>
          )}

          {selectedActivities.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">Selected</p>
              <div className="flex flex-wrap gap-1.5">
                {selectedActivities.map((activity) => (
                  <button
                    key={activity.id}
                    type="button"
                    onClick={() => toggleActivity(activity.id)}
                    aria-label={`Remove ${activity.label}`}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-left text-[11.5px] text-muted transition-colors hover:border-danger/40 hover:bg-danger-soft hover:text-danger"
                  >
                    <span className="truncate">{activity.label}</span>
                    <span aria-hidden="true" className="text-[13px] leading-none">×</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </fieldset>

        {error && (
          <p role="alert" className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] text-danger">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button type="submit" variant="primary" disabled={submitting || selectedIds.length === 0} className="min-h-10 px-4">
            {submitting ? "Creating classroom…" : "Create classroom"}
          </Button>
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel} className="min-h-10 px-3" disabled={submitting}>
              Cancel
            </Button>
          )}
          <p className="w-full text-[11.5px] leading-relaxed text-faint sm:ml-auto sm:w-auto sm:max-w-[300px] sm:text-right">
            We create a six-digit code and a private teacher key for this browser. No student accounts.
          </p>
        </div>
      </div>
    </form>
  );
}

