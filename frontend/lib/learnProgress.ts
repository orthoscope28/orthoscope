import { LESSON_CATALOG, type CatalogLessonId } from "./lessons.data";

/**
 * Lesson progress, bookmarks and practice review. Version 3 adds the nine new
 * lessons. Version 1 and 2 records migrate: the three original lessons keep
 * their semantic answer ids, so earlier completions stay valid.
 *
 * Everything stays in this browser (localStorage). Nothing is sent to a server.
 */
export type LessonId = CatalogLessonId;

export const LEARN_STORAGE_KEY = "orthoscope-learn-progress";
export const LEARN_PROGRESS_VERSION = 3;
export const LESSON_IDS: LessonId[] = LESSON_CATALOG.map((l) => l.id);

export const ANSWER_IDS: Record<LessonId, readonly string[]> = Object.fromEntries(
  LESSON_CATALOG.map((l) => [l.id, l.quiz.options.map((o) => o.id)]),
) as unknown as Record<LessonId, readonly string[]>;

export const CORRECT_ANSWER_IDS: Record<LessonId, string> = Object.fromEntries(
  LESSON_CATALOG.map((l) => [l.id, l.quiz.correct]),
) as unknown as Record<LessonId, string>;

/** Version 1 stored numeric option indices for the three original lessons only. */
export const LEGACY_INDEX_TO_ANSWER: Partial<Record<LessonId, readonly string[]>> = {
  // Old order: both-same-stack, correct(same plane), slice/plane mix, other patient.
  slices: ["both-same-stack", "same-plane", "new-plane", "other-patient"],
  // Old order: format only, correct(detail/intensity/slices), diagnosis removed, brighter only.
  preprocessing: ["format-only", "detail-intensity-slices", "diagnosis-removed", "brighter-only"],
  // Old order: injury location, correct(sensitivity only), brightest pixel, score > 0.5.
  overlay: ["injury-location", "sensitivity-not-injury", "brightest-pixel", "score-above-half"],
};

export interface LearnProgress {
  version: 3;
  completed: Record<string, boolean>;
  answers: Record<string, string>;
  bookmarks: Record<string, boolean>;
  /** Question ids (lesson id + ":" + option meaning, or "practice:" + lesson id) missed in practice. */
  practiceMissed: Record<string, boolean>;
  lessonsViewed: Record<string, boolean>;
}

export const EMPTY_PROGRESS: LearnProgress = {
  version: 3,
  completed: {},
  answers: {},
  bookmarks: {},
  practiceMissed: {},
  lessonsViewed: {},
};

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
 * Accept a current record, migrate version 1 or 2 records, discard unknown ids,
 * and keep a completion flag only when the stored answer is correct. Malformed
 * or unavailable storage falls back to an empty record.
 */
export function sanitizeProgress(raw: unknown): LearnProgress {
  const out: LearnProgress = { version: 3, completed: {}, answers: {}, bookmarks: {}, practiceMissed: {}, lessonsViewed: {} };
  if (!raw || typeof raw !== "object") return out;
  const rec = raw as { version?: unknown; answers?: unknown; completed?: unknown; bookmarks?: unknown; practiceMissed?: unknown; lessonsViewed?: unknown };
  const answers = rec.answers && typeof rec.answers === "object" ? (rec.answers as Record<string, unknown>) : {};
  const completed = rec.completed && typeof rec.completed === "object" ? (rec.completed as Record<string, unknown>) : {};
  const legacy = rec.version === undefined || rec.version === 1;
  for (const id of LESSON_IDS) {
    const v = answers[id];
    let mapped: string | null = null;
    if (legacy && typeof v === "number" && Number.isInteger(v) && v >= 0) {
      const table = LEGACY_INDEX_TO_ANSWER[id];
      if (table && v < table.length) mapped = table[v];
    } else if (!legacy) {
      mapped = validAnswerId(id, v);
    }
    if (mapped && validAnswerId(id, mapped)) out.answers[id] = mapped;
    if (completed[id] === true && isLessonCorrect(id, out.answers[id])) out.completed[id] = true;
  }
  const readFlags = (value: unknown, allowed?: Set<string>): Record<string, boolean> => {
    const flags: Record<string, boolean> = {};
    if (!value || typeof value !== "object") return flags;
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === true && (!allowed || allowed.has(k))) flags[k] = true;
    }
    return flags;
  };
  const lessonSet = new Set<string>(LESSON_IDS);
  out.bookmarks = readFlags(rec.bookmarks, lessonSet);
  out.lessonsViewed = readFlags(rec.lessonsViewed, lessonSet);
  out.practiceMissed = readFlags(rec.practiceMissed);
  return out;
}

/** Record a quiz choice; a wrong choice clears any earlier completion for that lesson. */
export function withAnswer(progress: LearnProgress, lesson: LessonId, answerId: string): LearnProgress {
  if (!ANSWER_IDS[lesson]?.includes(answerId)) return progress;
  const answers = { ...progress.answers, [lesson]: answerId };
  const completed = { ...progress.completed };
  if (!isLessonCorrect(lesson, answerId)) delete completed[lesson];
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

export function toggleBookmark(progress: LearnProgress, lesson: LessonId): LearnProgress {
  const bookmarks = { ...progress.bookmarks };
  if (bookmarks[lesson]) delete bookmarks[lesson];
  else bookmarks[lesson] = true;
  return { ...progress, bookmarks };
}

export function markViewed(progress: LearnProgress, lesson: LessonId): LearnProgress {
  if (progress.lessonsViewed[lesson]) return progress;
  return { ...progress, lessonsViewed: { ...progress.lessonsViewed, [lesson]: true } };
}

/** Record a randomized practice answer. Wrong or skipped items stay in the review list. */
export function recordPractice(progress: LearnProgress, questionKey: string, correct: boolean): LearnProgress {
  const practiceMissed = { ...progress.practiceMissed };
  if (correct) delete practiceMissed[questionKey];
  else practiceMissed[questionKey] = true;
  return { ...progress, practiceMissed };
}
