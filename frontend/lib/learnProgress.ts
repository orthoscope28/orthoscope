export type LessonId = "slices" | "preprocessing" | "overlay";

export const LEARN_STORAGE_KEY = "orthoscope-learn-progress";
export const LEARN_PROGRESS_VERSION = 2;
export const LESSON_IDS: LessonId[] = ["slices", "preprocessing", "overlay"];

/**
 * Stable semantic answer ids, in display order. The correct answer is at a
 * different position in each lesson (0, 2, 3), so position is never a clue.
 */
export const ANSWER_IDS: Record<LessonId, readonly string[]> = {
  slices: ["same-plane", "new-plane", "both-same-stack", "other-patient"],
  preprocessing: ["format-only", "diagnosis-removed", "detail-intensity-slices", "brighter-only"],
  overlay: ["injury-location", "brightest-pixel", "score-above-half", "sensitivity-not-injury"],
};

export const CORRECT_ANSWER_IDS: Record<LessonId, string> = {
  slices: "same-plane",
  preprocessing: "detail-intensity-slices",
  overlay: "sensitivity-not-injury",
};

/**
 * Version 1 stored numeric option indices. Their option meaning is fixed by the
 * former lesson content, so migration maps each old index to its semantic id and
 * preserves a previously correct completion instead of guessing by position.
 */
export const LEGACY_INDEX_TO_ANSWER: Record<LessonId, readonly string[]> = {
  // Old order: both-same-stack, correct(same plane), slice/plane mix, other patient.
  slices: ["both-same-stack", "same-plane", "new-plane", "other-patient"],
  // Old order: format only, correct(detail/intensity/slices), diagnosis removed, brighter only.
  preprocessing: ["format-only", "detail-intensity-slices", "diagnosis-removed", "brighter-only"],
  // Old order: injury location, correct(sensitivity only), brightest pixel, score > 0.5.
  overlay: ["injury-location", "sensitivity-not-injury", "brightest-pixel", "score-above-half"],
};

export interface LearnProgress {
  version: 2;
  completed: Record<string, boolean>;
  answers: Record<string, string>;
}

export const EMPTY_PROGRESS: LearnProgress = { version: 2, completed: {}, answers: {} };

export function isLessonCorrect(lesson: LessonId, answerId: string | null | undefined): boolean {
  return answerId === CORRECT_ANSWER_IDS[lesson];
}

export function isAnswerCorrect(lesson: LessonId, answerId: string | null | undefined): boolean {
  return isLessonCorrect(lesson, answerId);
}

export function correctAnswerIndex(lesson: LessonId): number {
  return Math.max(0, ANSWER_IDS[lesson].indexOf(CORRECT_ANSWER_IDS[lesson]));
}

function validAnswerId(lesson: LessonId, value: unknown): string | null {
  return typeof value === "string" && ANSWER_IDS[lesson].includes(value) ? value : null;
}

/**
 * Accept a version-2 record, migrate a version-1 record (numeric indices) using
 * the explicit semantic map above, discard unknown ids, and keep a completion
 * flag only when the stored answer is correct. Malformed or unavailable storage
 * falls back to an empty record.
 */
export function sanitizeProgress(raw: unknown): LearnProgress {
  const out: LearnProgress = { version: 2, completed: {}, answers: {} };
  if (!raw || typeof raw !== "object") return out;
  const rec = raw as { version?: unknown; answers?: unknown; completed?: unknown };
  const answers = rec.answers && typeof rec.answers === "object" ? (rec.answers as Record<string, unknown>) : {};
  const completed = rec.completed && typeof rec.completed === "object" ? (rec.completed as Record<string, unknown>) : {};
  const legacy = rec.version === undefined || rec.version === 1;
  for (const id of LESSON_IDS) {
    const v = answers[id];
    let mapped: string | null = null;
    if (legacy && typeof v === "number" && Number.isInteger(v) && v >= 0 && v < LEGACY_INDEX_TO_ANSWER[id].length) {
      mapped = LEGACY_INDEX_TO_ANSWER[id][v];
    } else if (!legacy) {
      mapped = validAnswerId(id, v);
    }
    if (mapped && validAnswerId(id, mapped)) out.answers[id] = mapped;
    if (completed[id] === true && isLessonCorrect(id, out.answers[id])) out.completed[id] = true;
  }
  return out;
}

/** Record a quiz choice; a wrong choice clears any earlier completion for that lesson. */
export function withAnswer(progress: LearnProgress, lesson: LessonId, answerId: string): LearnProgress {
  if (!ANSWER_IDS[lesson].includes(answerId)) return progress;
  const answers = { ...progress.answers, [lesson]: answerId };
  const completed = { ...progress.completed };
  if (!isLessonCorrect(lesson, answerId)) delete completed[lesson];
  else if (!completed[lesson] && progress.completed?.[lesson] === undefined) {
    // completion is recorded explicitly by withCompleted after the activity condition holds
  }
  return { ...progress, answers, completed };
}

/** Mark a lesson complete only when its stored answer is correct. */
export function withCompleted(progress: LearnProgress, lesson: LessonId): LearnProgress {
  if (!isLessonCorrect(lesson, progress.answers[lesson])) return progress;
  if (progress.completed[lesson]) return progress;
  return { ...progress, completed: { ...progress.completed, [lesson]: true } };
}

export function clearLessonCompletion(progress: LearnProgress, lesson: LessonId): LearnProgress {
  if (!progress.completed[lesson]) return progress;
  const completed = { ...progress.completed };
  delete completed[lesson];
  return { ...progress, completed };
}
