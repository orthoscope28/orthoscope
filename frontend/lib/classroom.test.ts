import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CLASSROOM_ACTIVITIES,
  CLASSROOM_ACTIVITY_BY_ID,
  CLASSROOM_ACTIVITY_LIMIT,
  CLASSROOM_KIND_LABELS,
  CLASSROOM_QUESTIONS,
  CLASSROOM_QUESTION_BY_ID,
  CLASSROOM_QUESTION_LIMIT,
  DEFAULT_CLASSROOM_ACTIVITY_IDS,
  buildClassroomAssignment,
  classroomActivitiesByKind,
  classroomQuestionById,
  classroomReportCsv,
  classroomReportMarkdown,
  csvCell,
  formatElapsed,
  formatJoinCode,
  formatPercent,
  totalQuestionsForActivities,
  type ClassroomReport,
} from "./classroom";
import { ANNOTATED_IMAGES, ANNOTATION_STRUCTURE_COUNT } from "./annotations";
import { CASES, CASE_COUNT } from "./cases";
import { LESSON_CATALOG } from "./lessons.data";

function sampleReport(overrides: Partial<ClassroomReport> = {}): ClassroomReport {
  return {
    classroom: {
      id: "abc123",
      title: "Imaging 101",
      join_code: "482913",
      leaderboard_enabled: true,
      live_active: false,
      live_state: "ended",
      live_started_at: "2026-12-29T10:00:00Z",
      live_ended_at: "2026-12-29T10:30:00Z",
      closed: false,
      closed_at: null,
      created_at: "2026-12-29T09:00:00Z",
      question_count: 2,
      activities: [
        { id: "quiz:mri_basics", kind: "quiz", label: "MRI basics", question_count: 1 },
        { id: "identify:knee-ap", kind: "identify", label: "Knee — Anteroposterior (AP) view", question_count: 1 },
      ],
    },
    summary: {
      participants: 2,
      participants_with_class_answers: 2,
      participants_completed: 1,
      completion_rate_pct: 50,
      average_completion_pct: 75,
      class_attempts: 3,
      class_correct: 2,
      class_accuracy_pct: 66.7,
      practice_attempts: 4,
      adaptive_attempts: 1,
      live_submissions: 2,
      total_questions: 2,
    },
    leaderboard: [
      { rank: 1, handle: "Calm Otter 42", correct: 2, answered: 2, total: 2, completion_pct: 100, elapsed_ms: 7400, practice_attempts: 2, adaptive_attempts: 1 },
      { rank: 2, handle: "=HYPERLINK(\"https://example.test\")", correct: 0, answered: 1, total: 2, completion_pct: 50, elapsed_ms: 3000, practice_attempts: 2, adaptive_attempts: 0 },
    ],
    participants: [
      { rank: 1, handle: "Calm Otter 42", joined_at: "2026-12-29T10:01:00Z", last_seen_at: "2026-12-29T10:20:00Z", class_answered: 2, class_correct: 2, completion_pct: 100, completed: true, practice_attempts: 2, adaptive_attempts: 1 },
      { rank: 2, handle: "=HYPERLINK(\"https://example.test\")", joined_at: "2026-12-29T10:02:00Z", last_seen_at: "2026-12-29T10:21:00Z", class_answered: 1, class_correct: 0, completion_pct: 50, completed: false, practice_attempts: 2, adaptive_attempts: 0 },
    ],
    questions: [
      { question_id: "quiz:mri_basics:q1", activity_id: "quiz:mri_basics", activity_label: "MRI basics", kind: "quiz", concept: "MRI basics", attempts: 2, correct: 2, accuracy_pct: 100 },
      { question_id: "identify:knee-ap:patella", activity_id: "identify:knee-ap", activity_label: "Knee — Anteroposterior (AP) view", kind: "identify", concept: "Patella | \"kneecap\"", attempts: 1, correct: 0, accuracy_pct: 0 },
    ],
    activities: [
      { id: "quiz:mri_basics", kind: "quiz", label: "MRI basics", question_count: 1, attempts: 2, correct: 2, accuracy_pct: 100 },
      { id: "identify:knee-ap", kind: "identify", label: "Knee — Anteroposterior (AP) view", question_count: 1, attempts: 1, correct: 0, accuracy_pct: 0 },
    ],
    misunderstood_concepts: [{ concept: "Patella | \"kneecap\"", attempts: 1, correct: 0, accuracy_pct: 0 }],
    low_accuracy_threshold_pct: 70,
    generated_at: "2026-12-29T10:31:00Z",
    ...overrides,
  };
}

describe("classroom question bank", () => {
  test("reuses existing quizzes, draft annotations and documented cases without inventing content", () => {
    expect(CLASSROOM_ACTIVITIES.length).toBe(LESSON_CATALOG.length + ANNOTATED_IMAGES.length + CASE_COUNT);
    expect(CLASSROOM_QUESTIONS.length).toBe(LESSON_CATALOG.length + ANNOTATION_STRUCTURE_COUNT + CASE_COUNT);
    expect(CLASSROOM_QUESTIONS.length).toBe(157);
    expect(CLASSROOM_ACTIVITIES.length).toBe(56);
    expect(classroomActivitiesByKind("quiz").length).toBe(LESSON_CATALOG.length);
    expect(classroomActivitiesByKind("identify").length).toBe(13);
    expect(classroomActivitiesByKind("case").length).toBe(CASE_COUNT);
    for (const kind of ["quiz", "identify", "case"] as const) {
      expect(CLASSROOM_KIND_LABELS[kind].length).toBeGreaterThan(2);
    }

    const quizQuestions = CLASSROOM_QUESTIONS.filter((q) => q.kind === "quiz");
    for (const lesson of LESSON_CATALOG) {
      const q = classroomQuestionById(`quiz:${lesson.id}:q1`);
      expect(q).toBeDefined();
      expect(q!.prompt).toBe(lesson.quiz.question);
      expect(q!.options.map((o) => o.id)).toEqual(lesson.quiz.options.map((o) => o.id));
      expect(q!.correctId).toBe(lesson.quiz.correct);
      expect(q!.concept).toBe(lesson.shortTitle);
      expect(q!.explanation).toBe(lesson.quiz.feedback[lesson.quiz.correct] ?? lesson.quiz.success);
    }
    expect(quizQuestions.length).toBe(LESSON_CATALOG.length);

    const identifyQuestions = CLASSROOM_QUESTIONS.filter((q) => q.kind === "identify");
    for (const image of ANNOTATED_IMAGES) {
      for (const structure of image.structures) {
        const q = classroomQuestionById(`identify:${image.imageId}:${structure.id}`);
        expect(q).toBeDefined();
        expect(q!.imageId).toBe(image.imageId);
        expect(q!.structureId).toBe(structure.id);
        expect(q!.correctId).toBe(structure.id);
        expect(q!.concept).toBe(structure.name);
        expect(q!.activityId).toBe(`identify:${image.imageId}`);
        expect(CLASSROOM_ACTIVITY_BY_ID[q!.activityId]).toBeDefined();
        expect(q!.explanation).toContain("Not medically reviewed");
      }
    }
    expect(identifyQuestions.length).toBe(ANNOTATION_STRUCTURE_COUNT);

    const caseQuestions = CLASSROOM_QUESTIONS.filter((q) => q.kind === "case");
    for (const item of CASES) {
      const q = classroomQuestionById(`case:${item.id}:q1`);
      expect(q).toBeDefined();
      expect(q!.caseId).toBe(item.id);
      expect(q!.correctId).toBe(`case:${item.id}`);
      expect(q!.concept).toBe(item.shortTitle);
      expect(q!.imageFile).toContain(item.imageIds[0]);
      expect(q!.options.map((o) => o.label)).toContain(item.shortTitle);
    }
    expect(caseQuestions.length).toBe(CASES.length);
  });

  test("every question has four distinct options with one correct answer and safe metadata lengths", () => {
    const ids = new Set<string>();
    for (const q of CLASSROOM_QUESTIONS) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      expect(q.id.length).toBeLessThanOrEqual(120);
      expect(q.activityId.length).toBeLessThanOrEqual(100);
      expect(q.concept.length).toBeGreaterThan(0);
      expect(q.concept.length).toBeLessThanOrEqual(120);
      expect(q.prompt.length).toBeGreaterThan(5);
      expect(q.explanation.length).toBeGreaterThan(5);
      expect(q.options.length).toBe(4);
      expect(new Set(q.options.map((o) => o.id)).size).toBe(4);
      expect(new Set(q.options.map((o) => o.label.toLowerCase())).size).toBe(4);
      expect(q.options.filter((o) => o.id === q.correctId)).toHaveLength(1);
      expect(q.options.every((o) => o.label.trim().length > 0)).toBe(true);
    }
    for (const activity of CLASSROOM_ACTIVITIES) {
      expect(activity.id.length).toBeLessThanOrEqual(100);
      expect(activity.label.length).toBeGreaterThan(0);
      expect(activity.label.length).toBeLessThanOrEqual(100);
      expect(activity.questionCount).toBeGreaterThan(0);
    }
    expect(Object.keys(CLASSROOM_QUESTION_BY_ID).length).toBe(CLASSROOM_QUESTIONS.length);
  });

  test("question bank and option order are deterministic", () => {
    expect(classroomQuestionById("identify:knee-ap:patella")).toEqual(classroomQuestionById("identify:knee-ap:patella"));
    expect(classroomQuestionById("identify:knee-ap:patella")!.options).toEqual(classroomQuestionById("identify:knee-ap:patella")!.options);
    expect(classroomQuestionById("case:acl-tear:q1")!.options).toEqual(classroomQuestionById("case:acl-tear:q1")!.options);
    // Decoys for an identification question come from the same image first, never the answered structure.
    const knee = ANNOTATED_IMAGES.find((image) => image.imageId === "knee-ap")!;
    const sameImageIds = new Set(knee.structures.map((structure) => structure.id));
    expect(knee.structures.length).toBe(4);
    const q = classroomQuestionById("identify:knee-ap:patella")!;
    expect(q.options).toHaveLength(4);
    expect(new Set(q.options.map((o) => o.id)).size).toBe(4);
    expect(q.options.map((o) => o.id)).toContain("patella");
    expect(q.options.map((o) => o.id).every((id) => sameImageIds.has(id))).toBe(true);
    expect(q.options.every((o) => o.label.trim().length > 0)).toBe(true);
    // Every identification question keeps four valid, distinct options with no empty decoy ids.
    for (const identify of CLASSROOM_QUESTIONS.filter((item) => item.kind === "identify")) {
      expect(identify.options).toHaveLength(4);
      expect(new Set(identify.options.map((o) => o.id)).size).toBe(4);
      expect(identify.options.every((o) => o.id.trim().length > 0 && o.label.trim().length > 0)).toBe(true);
      expect(identify.options.filter((o) => o.id === identify.correctId)).toHaveLength(1);
    }
  });
});

describe("classroom assignment builder", () => {
  test("defaults are valid and keep activity question counts consistent", () => {
    expect(DEFAULT_CLASSROOM_ACTIVITY_IDS.every((id) => Boolean(CLASSROOM_ACTIVITY_BY_ID[id]))).toBe(true);
    const payload = buildClassroomAssignment(DEFAULT_CLASSROOM_ACTIVITY_IDS);
    expect(payload.totalQuestions).toBe(17);
    expect(totalQuestionsForActivities(DEFAULT_CLASSROOM_ACTIVITY_IDS)).toBe(17);
    expect(payload.activities).toHaveLength(4);
    expect(payload.activities.map((a) => a.question_count)).toEqual([1, 1, 14, 1]);
    expect(payload.questions).toHaveLength(17);
    expect(new Set(payload.questions.map((q) => q.id)).size).toBe(17);
    for (const activity of payload.activities) {
      expect(payload.questions.filter((q) => q.activity_id === activity.id)).toHaveLength(activity.question_count);
    }
    expect(payload.activities.find((a) => a.id === "identify:hand-dorsoplantar")!.kind).toBe("identify");
    expect(payload.questions.find((q) => q.id === "case:acl-tear:q1")!.concept).toBe("ACL tear");
  });

  test("deduplicates ids, ignores unknown ids and enforces empty, question and activity limits", () => {
    const once = buildClassroomAssignment(["quiz:mri_basics"]);
    const twice = buildClassroomAssignment(["quiz:mri_basics", "quiz:mri_basics", "quiz:not_a_lesson"]);
    expect(twice).toEqual(once);
    expect(() => buildClassroomAssignment([])).toThrow(/at least one/i);
    expect(() => buildClassroomAssignment(["quiz:not_a_lesson"])).toThrow(/at least one/i);

    const overQuestionLimit = [
      "identify:pelvis-ap", // 16
      "identify:hand-dorsoplantar", // 14
      "identify:wrist-dorsoplantar", // 11
      "identify:foot-dorsoplantar", // 10
      "identify:cervical-spine-lateral", // 10
    ];
    expect(overQuestionLimit.reduce((n, id) => n + CLASSROOM_ACTIVITY_BY_ID[id].questionCount, 0)).toBeGreaterThan(CLASSROOM_QUESTION_LIMIT);
    expect(() => buildClassroomAssignment(overQuestionLimit)).toThrow(/up to 60 questions/i);

    const tooManyActivities = LESSON_CATALOG.slice(0, CLASSROOM_ACTIVITY_LIMIT + 1).map((l) => `quiz:${l.id}`);
    expect(tooManyActivities).toHaveLength(21);
    expect(() => buildClassroomAssignment(tooManyActivities)).toThrow(/at most 20 activities/i);

    const exactLimit = buildClassroomAssignment(LESSON_CATALOG.slice(0, CLASSROOM_ACTIVITY_LIMIT).map((l) => `quiz:${l.id}`));
    expect(exactLimit.activities).toHaveLength(CLASSROOM_ACTIVITY_LIMIT);
    expect(exactLimit.totalQuestions).toBe(CLASSROOM_ACTIVITY_LIMIT);
    expect(() => buildClassroomAssignment(LESSON_CATALOG.map((l) => `quiz:${l.id}`))).toThrow(/at most 20 activities/i);
  });
});

describe("classroom proxy wiring", () => {
  test("the same-origin API proxy forwards classroom auth headers", () => {
    const route = readFileSync(join(import.meta.dir, "..", "app", "api", "[...path]", "route.ts"), "utf8");
    expect(route).toContain('"x-classroom-key"');
    expect(route).toContain('"x-participant-token"');
  });
});

describe("classroom report helpers", () => {
  test("formats codes, times and percentages", () => {
    expect(formatJoinCode("482913")).toBe("482 913");
    expect(formatJoinCode("482")).toBe("482");
    expect(formatJoinCode("4a8-29 13")).toBe("482 913");
    expect(formatElapsed(0)).toBe("0:00");
    expect(formatElapsed(7400)).toBe("0:07");
    expect(formatElapsed(61500)).toBe("1:02");
    expect(formatElapsed(-50)).toBe("0:00");
    expect(formatPercent(null)).toBe("—");
    expect(formatPercent(undefined)).toBe("—");
    expect(formatPercent(100)).toBe("100%");
    expect(formatPercent(66.7)).toBe("66.7%");
  });

  test("CSV cells escape punctuation and spreadsheet formulas", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell("Calm Otter 42")).toBe("Calm Otter 42");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("  @SUM(A1)")).toBe("'  @SUM(A1)");
    expect(csvCell("-cmd")).toBe("'-cmd");
    expect(csvCell("+cmd")).toBe("'+cmd");
  });

  test("CSV report includes summary, anonymous leaderboard, activities, questions and misconceptions safely", () => {
    const report = sampleReport();
    const csv = classroomReportCsv(report);
    expect(csv).toContain("record_type,id,name_or_label,activity,attempts,correct,accuracy_pct,answered,total,completion_pct,elapsed_ms,rank,detail");
    expect(csv).toContain("summary,title,Imaging 101");
    expect(csv).toContain("summary,join_code,482913");
    expect(csv).toContain("summary,completion_rate_pct,50");
    expect(csv).toContain("summary,class_accuracy_pct,66.7");
    expect(csv).toContain("summary,closed,no");
    expect(csv).toContain("leaderboard,1,Calm Otter 42");
    const closedCsv = classroomReportCsv(sampleReport({ classroom: { ...sampleReport().classroom, closed: true, closed_at: "2026-12-29T10:35:00Z" } }));
    expect(closedCsv).toContain("summary,closed,yes");
    expect(closedCsv).toContain("summary,closed_at,2026-12-29T10:35:00Z");
    expect(csv).toContain("leaderboard,1,Calm Otter 42");
    expect(csv).toContain("summary,misunderstood_concept_count,1");
    expect(csv).toContain("leaderboard,1,Calm Otter 42");
    expect(csv).toContain('"\'=HYPERLINK(""https://example.test"")"');
    expect(csv).toContain("activity,quiz:mri_basics,MRI basics");
    expect(csv).toContain("question,identify:knee-ap:patella");
    expect(csv).toContain('misunderstood_concept,,"Patella | ""kneecap"""');
    expect(csv).not.toContain("token");
    expect(csv).not.toContain("teacher_key");
    const types = csv.trim().split("\r\n").slice(1).map((line) => line.split(",", 1)[0]);
    expect(types).toContain("summary");
    expect(types).toContain("leaderboard");
    expect(types).toContain("activity");
    expect(types).toContain("question");
    expect(types).toContain("misunderstood_concept");
  });

  test("Markdown report is readable, escapes table punctuation and states privacy", () => {
    const md = classroomReportMarkdown(sampleReport());
    expect(md).toContain("# OrthoScope Classroom report — Imaging 101");
    expect(md).toContain("- Join code: 482 913");
    expect(md).toContain("- Closed: no");
    expect(classroomReportMarkdown(sampleReport({ classroom: { ...sampleReport().classroom, closed: true, closed_at: "2026-12-29T10:35:00Z" } }))).toContain("- Closed: yes (2026-12-29T10:35:00Z)");
    expect(md).toContain("| Completion rate | 50% |");
    expect(md).toContain("| Average completion | 75% |");
    expect(md).toContain("| Class accuracy | 66.7% (2 of 3 class answers) |");
    expect(md).toContain("| 1 | Calm Otter 42 | 2 | 2/2 | 100% | 0:07 |");
    expect(md).toContain("Patella \\| \"kneecap\"");
    expect(md).toContain("## Commonly misunderstood concepts (below 70% class accuracy)");
    expect(md).toContain("| Activity | Type | Questions | Attempts | Accuracy |");
    expect(md).toContain("| Anatomical identification |");
    expect(md).toContain("No student accounts, names, email addresses or IP addresses are collected.");
    expect(md).toContain("not proctored");
    expect(md).toContain("closed classrooms expire after 30 days");
    expect(md).not.toContain("undefined");
    expect(md).not.toContain("token");
    const empty = sampleReport({
      leaderboard: [],
      misunderstood_concepts: [],
      questions: [],
      activities: [],
    });
    const emptyMd = classroomReportMarkdown(empty);
    expect(emptyMd).toContain("No participants have joined yet.");
    expect(emptyMd).toContain("No concepts are below the accuracy threshold yet.");
  });
});
