/**
 * OrthoScope Classroom data helpers.
 *
 * The question bank reuses existing content: one check question from each
 * lesson in LESSON_CATALOG, one identification question per draft structure in
 * ANNOTATED_IMAGES, and one clinical-case question per documented case in CASES.
 * No new question content, diagnoses or labels are invented here.
 */

import { ANNOTATED_IMAGES } from "./annotations";
import { CASES, caseImagesForCase } from "./cases";
import { LESSON_CATALOG, type LessonLevel } from "./lessons.data";
import { referenceImageById } from "./referenceImages";

export type ClassroomKind = "quiz" | "identify" | "case";
export type ClassroomMode = "class" | "practice" | "adaptive";
export type ClassroomLiveState = "idle" | "live" | "ended";

export const CLASSROOM_QUESTION_LIMIT = 60;
export const CLASSROOM_ACTIVITY_LIMIT = 20;
export const CLASSROOM_TITLE_MAX = 80;
export const CLASSROOM_LOW_ACCURACY_THRESHOLD = 70;
export const DEFAULT_CLASSROOM_TITLE = "Imaging foundations";
export const DEFAULT_CLASSROOM_ACTIVITY_IDS = [
  "quiz:mri_basics",
  "quiz:xray_basics",
  "identify:hand-dorsoplantar",
  "case:acl-tear",
];

export const CLASSROOM_KIND_LABELS: Record<ClassroomKind, string> = {
  quiz: "Lesson quiz",
  identify: "Anatomical identification",
  case: "Clinical case",
};

export const CLASSROOM_KIND_SHORT: Record<ClassroomKind, string> = {
  quiz: "Quiz",
  identify: "Identify",
  case: "Case",
};

export const CLASSROOM_MODE_LABELS: Record<ClassroomMode, string> = {
  class: "Class & live",
  practice: "Individual practice",
  adaptive: "Adaptive review",
};

export interface ClassroomActivityOption {
  id: string;
  kind: ClassroomKind;
  label: string;
  detail: string;
  questionCount: number;
  level?: LessonLevel;
}

function buildActivityOptions(): ClassroomActivityOption[] {
  const options: ClassroomActivityOption[] = [];
  for (const lesson of LESSON_CATALOG) {
    options.push({
      id: `quiz:${lesson.id}`,
      kind: "quiz",
      label: lesson.shortTitle,
      detail: `${lesson.level} · ${lesson.minutes} min · knowledge check`,
      questionCount: 1,
      level: lesson.level,
    });
  }
  for (const image of ANNOTATED_IMAGES) {
    const reference = referenceImageById(image.imageId);
    const label = reference ? `${reference.title} — ${reference.subtitle}` : image.imageId;
    options.push({
      id: `identify:${image.imageId}`,
      kind: "identify",
      label: label.slice(0, 100),
      detail: `${image.structures.length} draft landmark${image.structures.length === 1 ? "" : "s"} · ${image.imageId}`,
      questionCount: image.structures.length,
    });
  }
  for (const item of CASES) {
    options.push({
      id: `case:${item.id}`,
      kind: "case",
      label: item.shortTitle,
      detail: `${item.region} · documented example · not medically reviewed`,
      questionCount: 1,
    });
  }
  return options;
}

export const CLASSROOM_ACTIVITIES: ClassroomActivityOption[] = buildActivityOptions();
export const CLASSROOM_ACTIVITY_BY_ID: Record<string, ClassroomActivityOption> = Object.fromEntries(
  CLASSROOM_ACTIVITIES.map((activity) => [activity.id, activity]),
);

export function classroomActivitiesByKind(kind: ClassroomKind): ClassroomActivityOption[] {
  return CLASSROOM_ACTIVITIES.filter((activity) => activity.kind === kind);
}

export function totalQuestionsForActivities(activityIds: string[]): number {
  const unique = new Set(activityIds);
  let total = 0;
  for (const id of unique) total += CLASSROOM_ACTIVITY_BY_ID[id]?.questionCount ?? 0;
  return total;
}

// --------------------------------------------------------------------------- question bank
export interface ClassroomQuestionOption {
  id: string;
  label: string;
}

export interface ClassroomQuestionContent {
  id: string;
  activityId: string;
  activityLabel: string;
  kind: ClassroomKind;
  concept: string;
  prompt: string;
  options: ClassroomQuestionOption[];
  correctId: string;
  explanation: string;
  /** Identification: highlighted structure on the reuse of AnnotatedXray quiz mode. */
  imageId?: string;
  structureId?: string;
  /** Clinical case: first documented case image. */
  caseId?: string;
  imageFile?: string;
  imageAlt?: string;
  imageAttribution?: string;
}

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuestionBank(): ClassroomQuestionContent[] {
  const questions: ClassroomQuestionContent[] = [];

  for (const lesson of LESSON_CATALOG) {
    const activityId = `quiz:${lesson.id}`;
    const id = `${activityId}:q1`;
    const quiz = lesson.quiz;
    questions.push({
      id,
      activityId,
      activityLabel: lesson.shortTitle,
      kind: "quiz",
      concept: lesson.shortTitle,
      prompt: quiz.question,
      options: quiz.options.map((option) => ({ id: option.id, label: option.label })),
      correctId: quiz.correct,
      explanation: quiz.feedback[quiz.correct] ?? quiz.success,
    });
  }

  const allStructures = ANNOTATED_IMAGES.flatMap((image) => image.structures);

  for (const image of ANNOTATED_IMAGES) {
    const activityId = `identify:${image.imageId}`;
    const reference = referenceImageById(image.imageId);
    const activityLabel = (reference ? `${reference.title} — ${reference.subtitle}` : image.imageId).slice(0, 100);
    for (const structure of image.structures) {
      const id = `${activityId}:${structure.id}`;
      const rng = mulberry32(hashSeed(id));
      const correctOption: ClassroomQuestionOption = { id: structure.id, label: structure.name };
      const seenLabels = new Set([structure.name.trim().toLowerCase()]);
      const sameImageDecoys = shuffled(
        image.structures.filter((candidate) => {
          const key = candidate.name.trim().toLowerCase();
          if (candidate.id === structure.id || seenLabels.has(key)) return false;
          seenLabels.add(key);
          return true;
        }),
        rng,
      );
      const decoys: ClassroomQuestionOption[] = sameImageDecoys
        .slice(0, 3)
        .map((candidate) => ({ id: candidate.id, label: candidate.name }));
      if (decoys.length < 3) {
        const globalPool = shuffled(allStructures, rng);
        for (const candidate of globalPool) {
          if (decoys.length >= 3) break;
          const key = candidate.name.trim().toLowerCase();
          if (seenLabels.has(key)) continue;
          seenLabels.add(key);
          decoys.push({ id: `decoy:${candidate.id}`, label: candidate.name });
        }
      }
      const options = shuffled([correctOption, ...decoys], rng);
      const modeLabel = structure.kind === "landmark" ? "point landmark" : "outline";
      const explanationParts = [
        `${structure.name}${structure.commonName && structure.commonName !== structure.name ? ` (${structure.commonName})` : ""}.`,
        structure.note?.trim() ?? "",
        `Draft ${modeLabel} annotation. Not medically reviewed.`,
      ].filter(Boolean);
      questions.push({
        id,
        activityId,
        activityLabel,
        kind: "identify",
        concept: structure.name,
        prompt: "Which structure is highlighted in the image?",
        options,
        correctId: structure.id,
        explanation: explanationParts.join(" "),
        imageId: image.imageId,
        structureId: structure.id,
      });
    }
  }

  for (const item of CASES) {
    const activityId = `case:${item.id}`;
    const id = `${activityId}:q1`;
    const rng = mulberry32(hashSeed(id));
    const correctOption: ClassroomQuestionOption = { id: `case:${item.id}`, label: item.shortTitle };
    const decoys = shuffled(
      CASES.filter((candidate) => candidate.id !== item.id && candidate.shortTitle !== item.shortTitle),
      rng,
    )
      .slice(0, 3)
      .map((candidate) => ({ id: `case:${candidate.id}`, label: candidate.shortTitle }));
    const image = caseImagesForCase(item)[0];
    questions.push({
      id,
      activityId,
      activityLabel: item.shortTitle,
      kind: "case",
      concept: item.shortTitle,
      prompt: "Which documented case finding is shown in this image?",
      options: shuffled([correctOption, ...decoys], rng),
      correctId: correctOption.id,
      explanation: `${item.summary} ${item.disclosure || "Documented teaching example; not medically reviewed."}`.trim(),
      caseId: item.id,
      imageFile: image?.file,
      imageAlt: item.title,
      imageAttribution: image?.attribution,
    });
  }

  return questions;
}

export const CLASSROOM_QUESTIONS: ClassroomQuestionContent[] = buildQuestionBank();
export const CLASSROOM_QUESTION_BY_ID: Record<string, ClassroomQuestionContent> = Object.fromEntries(
  CLASSROOM_QUESTIONS.map((question) => [question.id, question]),
);

export function classroomQuestionById(id: string): ClassroomQuestionContent | undefined {
  return CLASSROOM_QUESTION_BY_ID[id];
}

// --------------------------------------------------------------------------- API payloads
export interface ClassroomActivityPayload {
  id: string;
  kind: ClassroomKind;
  label: string;
  question_count: number;
}

export interface ClassroomQuestionPayload {
  id: string;
  activity_id: string;
  kind: ClassroomKind;
  concept: string;
}

export interface ClassroomAssignmentPayload {
  activities: ClassroomActivityPayload[];
  questions: ClassroomQuestionPayload[];
  totalQuestions: number;
}

/** Turn selected activity IDs into the compact metadata payload the API stores. */
export function buildClassroomAssignment(activityIds: string[]): ClassroomAssignmentPayload {
  const ids = [...new Set(activityIds)];
  const activities = ids
    .map((id) => CLASSROOM_ACTIVITY_BY_ID[id])
    .filter((activity): activity is ClassroomActivityOption => Boolean(activity));
  if (activities.length === 0) throw new Error("Choose at least one activity for this classroom.");
  if (activities.length > CLASSROOM_ACTIVITY_LIMIT) {
    throw new Error(`Choose at most ${CLASSROOM_ACTIVITY_LIMIT} activities.`);
  }
  const selected = new Set(activities.map((activity) => activity.id));
  const questions = CLASSROOM_QUESTIONS.filter((question) => selected.has(question.activityId));
  if (questions.length === 0) throw new Error("Choose at least one activity for this classroom.");
  if (questions.length > CLASSROOM_QUESTION_LIMIT) {
    throw new Error(`This classroom allows up to ${CLASSROOM_QUESTION_LIMIT} questions. Remove an activity or choose a smaller image.`);
  }
  const counts = new Map<string, number>();
  for (const question of questions) counts.set(question.activityId, (counts.get(question.activityId) ?? 0) + 1);
  return {
    activities: activities.map((activity) => ({
      id: activity.id,
      kind: activity.kind,
      label: activity.label,
      question_count: counts.get(activity.id) ?? 0,
    })),
    questions: questions.map((question) => ({
      id: question.id,
      activity_id: question.activityId,
      kind: question.kind,
      concept: question.concept,
    })),
    totalQuestions: questions.length,
  };
}

// --------------------------------------------------------------------------- API DTOs
export interface ClassroomActivitySummary {
  id: string;
  kind: ClassroomKind;
  label: string;
  question_count: number;
}

export interface ClassroomQuestionMeta {
  id: string;
  activity_id: string;
  kind: ClassroomKind;
  concept: string;
}

export interface ClassroomTeacherMeta {
  id: string;
  title: string;
  join_code: string;
  leaderboard_enabled: boolean;
  live_active: boolean;
  live_state: ClassroomLiveState;
  live_started_at: string | null;
  live_ended_at: string | null;
  closed: boolean;
  closed_at: string | null;
  created_at: string;
  question_count: number;
  activities: ClassroomActivitySummary[];
}

export interface ClassroomPublicMeta {
  id: string;
  title: string;
  closed: boolean;
  leaderboard_enabled: boolean;
  live_active: boolean;
  live_state: ClassroomLiveState;
  live_started_at: string | null;
  live_ended_at: string | null;
  participant_count: number;
  activities: ClassroomActivitySummary[];
  questions: ClassroomQuestionMeta[];
  server_time: string;
}

export interface ClassroomLeaderboardEntry {
  rank: number;
  handle: string;
  correct: number;
  answered: number;
  total: number;
  completion_pct: number;
  elapsed_ms: number;
  is_you?: boolean;
  practice_attempts?: number;
  adaptive_attempts?: number;
}

export interface ClassroomStudentProgress {
  total: number;
  answered: number;
  correct: number;
  completed: boolean;
  completion_pct: number;
  practice_attempts: number;
  adaptive_attempts: number;
  missed_question_ids: string[];
  class_answers: Record<string, { correct: boolean }>;
  rank: number | null;
}

export interface ClassroomStudentState {
  classroom: ClassroomPublicMeta;
  participant: { handle: string; joined_at: string };
  progress: ClassroomStudentProgress;
  leaderboard: ClassroomLeaderboardEntry[] | null;
  leaderboard_total: number | null;
}

export interface ClassroomSummary {
  participants: number;
  participants_with_class_answers: number;
  participants_completed: number;
  completion_rate_pct: number;
  average_completion_pct: number;
  class_attempts: number;
  class_correct: number;
  class_accuracy_pct: number | null;
  practice_attempts: number;
  adaptive_attempts: number;
  live_submissions: number;
  total_questions: number;
}

export interface ClassroomQuestionStat {
  question_id: string;
  activity_id: string;
  activity_label: string;
  kind: ClassroomKind;
  concept: string;
  attempts: number;
  correct: number;
  accuracy_pct: number | null;
}

export interface ClassroomActivityStat {
  id: string;
  kind: ClassroomKind;
  label: string;
  question_count: number;
  attempts: number;
  correct: number;
  accuracy_pct: number | null;
}

export interface ClassroomConceptStat {
  concept: string;
  attempts: number;
  correct: number;
  accuracy_pct: number;
}

export interface ClassroomParticipantReport {
  rank: number;
  handle: string;
  joined_at: string | null;
  last_seen_at: string | null;
  class_answered: number;
  class_correct: number;
  completion_pct: number;
  completed: boolean;
  practice_attempts: number;
  adaptive_attempts: number;
}

export interface ClassroomCreatedResponse {
  classroom: ClassroomTeacherMeta;
  teacher_key: string;
  report: ClassroomReport;
}

/** Teacher record kept only in this browser's localStorage. */
export interface SavedClassroomRecord {
  id: string;
  teacher_key: string;
  join_code: string;
  title: string;
}

export interface ClassroomJoinResponse {
  participant_token: string;
  state: ClassroomStudentState;
}

export interface ClassroomAnswerResponse {
  accepted: boolean;
  state: ClassroomStudentState;
}

export interface ClassroomReport {
  classroom: ClassroomTeacherMeta;
  summary: ClassroomSummary;
  leaderboard: ClassroomLeaderboardEntry[];
  participants: ClassroomParticipantReport[];
  questions: ClassroomQuestionStat[];
  activities: ClassroomActivityStat[];
  misunderstood_concepts: ClassroomConceptStat[];
  low_accuracy_threshold_pct: number;
  generated_at: string;
}

// --------------------------------------------------------------------------- formatting / reports
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

export function formatJoinCode(code: string): string {
  const clean = code.replace(/\D/g, "").slice(0, 6);
  return clean.length > 3 ? `${clean.slice(0, 3)} ${clean.slice(3)}` : clean;
}

/** Make a CSV cell safe for spreadsheets, including formula-injection prefixes. */
export function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[\s]*[=+\-@]/.test(raw) || /^[\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function csvRow(cells: unknown[]): string {
  return cells.map(csvCell).join(",");
}

const REPORT_CSV_HEADER = [
  "record_type",
  "id",
  "name_or_label",
  "activity",
  "attempts",
  "correct",
  "accuracy_pct",
  "answered",
  "total",
  "completion_pct",
  "elapsed_ms",
  "rank",
  "detail",
];

/** Flat CSV (one row per summary metric, learner, activity, question or concept). */
export function classroomReportCsv(report: ClassroomReport): string {
  const cls = report.classroom;
  const summary = report.summary;
  const lines: string[] = [REPORT_CSV_HEADER.join(",")];
  const summaryRows: Array<[string, unknown, string?]> = [
    ["title", cls.title, `Join code ${cls.join_code}`],
    ["join_code", cls.join_code],
    ["generated_at", report.generated_at],
    ["live_state", cls.live_state],
    ["closed", cls.closed ? "yes" : "no"],
    ["closed_at", cls.closed_at ?? ""],
    ["leaderboard_enabled", cls.leaderboard_enabled ? "yes" : "no"],
    ["participants", summary.participants],
    ["participants_with_class_answers", summary.participants_with_class_answers],
    ["participants_completed", summary.participants_completed],
    ["completion_rate_pct", summary.completion_rate_pct],
    ["average_completion_pct", summary.average_completion_pct],
    ["class_attempts", summary.class_attempts],
    ["class_correct", summary.class_correct],
    ["class_accuracy_pct", summary.class_accuracy_pct ?? ""],
    ["practice_attempts", summary.practice_attempts],
    ["adaptive_attempts", summary.adaptive_attempts],
    ["live_submissions", summary.live_submissions],
    ["total_questions", summary.total_questions],
    ["low_accuracy_threshold_pct", report.low_accuracy_threshold_pct],
    ["misunderstood_concept_count", report.misunderstood_concepts.length],
  ];
  for (const [key, value, detail] of summaryRows) {
    lines.push(csvRow(["summary", key, value, "", "", "", "", "", "", "", "", "", detail ?? ""]));
  }
  for (const entry of report.leaderboard) {
    lines.push(
      csvRow([
        "leaderboard",
        entry.rank,
        entry.handle,
        "",
        "",
        entry.correct,
        "",
        entry.answered,
        entry.total,
        entry.completion_pct,
        entry.elapsed_ms,
        entry.rank,
        `anonymous handle; practice=${entry.practice_attempts ?? 0}; adaptive=${entry.adaptive_attempts ?? 0}`,
      ]),
    );
  }
  for (const activity of report.activities) {
    lines.push(
      csvRow([
        "activity",
        activity.id,
        activity.label,
        "",
        activity.attempts,
        activity.correct,
        activity.accuracy_pct ?? "",
        "",
        "",
        "",
        "",
        "",
        `${activity.kind}; ${activity.question_count} questions`,
      ]),
    );
  }
  for (const question of report.questions) {
    lines.push(
      csvRow([
        "question",
        question.question_id,
        question.concept,
        question.activity_label,
        question.attempts,
        question.correct,
        question.accuracy_pct ?? "",
        "",
        "",
        "",
        "",
        "",
        question.kind,
      ]),
    );
  }
  for (const concept of report.misunderstood_concepts) {
    lines.push(
      csvRow([
        "misunderstood_concept",
        "",
        concept.concept,
        "",
        concept.attempts,
        concept.correct,
        concept.accuracy_pct,
        "",
        "",
        "",
        "",
        "",
        `below ${report.low_accuracy_threshold_pct}% accuracy`,
      ]),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}

function mdCell(value: unknown): string {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\s+/g, " ")
    .trim();
}

/** Human-readable Markdown report, built from the same statistics as the CSV. */
export function classroomReportMarkdown(report: ClassroomReport): string {
  const cls = report.classroom;
  const s = report.summary;
  const lines: string[] = [];
  lines.push(`# OrthoScope Classroom report — ${mdCell(cls.title)}`);
  lines.push("");
  lines.push(`- Join code: ${mdCell(formatJoinCode(cls.join_code))}`);
  lines.push(`- Generated: ${mdCell(report.generated_at)}`);
  lines.push(`- Live competition: ${mdCell(cls.live_state)}`);
  lines.push(`- Closed: ${cls.closed ? `yes (${mdCell(cls.closed_at ?? "time not recorded")})` : "no"}`);
  lines.push(`- Anonymous leaderboard visible to students: ${cls.leaderboard_enabled ? "yes" : "no"}`);
  lines.push(`- Questions assigned: ${s.total_questions}`);
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push("| Metric | Value |");
  lines.push("| --- | --- |");
  lines.push(`| Participants | ${s.participants} |`);
  lines.push(`| Participants who completed every question | ${s.participants_completed} |`);
  lines.push(`| Completion rate | ${formatPercent(s.completion_rate_pct)} |`);
  lines.push(`| Average completion | ${formatPercent(s.average_completion_pct)} |`);
  lines.push(`| Class accuracy | ${formatPercent(s.class_accuracy_pct)} (${s.class_correct} of ${s.class_attempts} class answers) |`);
  lines.push(`| Live submissions | ${s.live_submissions} |`);
  lines.push(`| Practice answers | ${s.practice_attempts} |`);
  lines.push(`| Adaptive review answers | ${s.adaptive_attempts} |`);
  lines.push("");
  lines.push("## Anonymous leaderboard");
  lines.push("");
  if (report.leaderboard.length === 0) {
    lines.push("No participants have joined yet.");
  } else {
    lines.push("| Rank | Learner | Correct | Answered | Completion | Time |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const entry of report.leaderboard) {
      lines.push(
        `| ${entry.rank} | ${mdCell(entry.handle)} | ${entry.correct} | ${entry.answered}/${entry.total} | ${formatPercent(entry.completion_pct)} | ${formatElapsed(entry.elapsed_ms)} |`,
      );
    }
  }
  lines.push("");
  lines.push("## Activity accuracy");
  lines.push("");
  lines.push("| Activity | Type | Questions | Attempts | Accuracy |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const activity of report.activities) {
    lines.push(
      `| ${mdCell(activity.label)} | ${mdCell(CLASSROOM_KIND_LABELS[activity.kind] ?? activity.kind)} | ${activity.question_count} | ${activity.attempts} | ${formatPercent(activity.accuracy_pct)} |`,
    );
  }
  lines.push("");
  lines.push("## Question accuracy");
  lines.push("");
  lines.push("| Concept | Activity | Type | Attempts | Accuracy |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const question of report.questions) {
    lines.push(
      `| ${mdCell(question.concept)} | ${mdCell(question.activity_label)} | ${mdCell(CLASSROOM_KIND_SHORT[question.kind] ?? question.kind)} | ${question.attempts} | ${formatPercent(question.accuracy_pct)} |`,
    );
  }
  lines.push("");
  lines.push(`## Commonly misunderstood concepts (below ${report.low_accuracy_threshold_pct}% class accuracy)`);
  lines.push("");
  if (report.misunderstood_concepts.length === 0) {
    lines.push("No concepts are below the accuracy threshold yet.");
  } else {
    lines.push("| Concept | Attempts | Accuracy |");
    lines.push("| --- | --- | --- |");
    for (const concept of report.misunderstood_concepts) {
      lines.push(`| ${mdCell(concept.concept)} | ${concept.attempts} | ${formatPercent(concept.accuracy_pct)} |`);
    }
  }
  lines.push("");
  lines.push("## Privacy");
  lines.push("");
  lines.push("No student accounts, names, email addresses or IP addresses are collected. Learner names are auto-generated handles. Practice and adaptive answers do not count toward class completion, accuracy or the leaderboard. Class answers are scored in the student's browser for low-stakes feedback and are not proctored. Teachers can delete a classroom and its anonymous data at any time; closed classrooms expire after 30 days by default.");
  lines.push("");
  return lines.join("\n");
}
