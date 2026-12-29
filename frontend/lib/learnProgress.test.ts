import { describe, expect, test } from "bun:test";
import {
  ANSWER_IDS,
  CORRECT_ANSWER_IDS,
  EMPTY_PROGRESS,
  LESSON_IDS,
  isLessonCorrect,
  markViewed,
  recordPractice,
  sanitizeProgress,
  toggleBookmark,
  withAnswer,
  withCompleted,
} from "./learnProgress";

describe("learn progress v3", () => {
  test("catalog has twenty-four lessons with four options and one valid answer each", () => {
    expect(LESSON_IDS.length).toBe(24);
    expect(new Set(LESSON_IDS).size).toBe(24);
    for (const id of LESSON_IDS) {
      expect(ANSWER_IDS[id].length).toBe(4);
      expect(new Set(ANSWER_IDS[id]).size).toBe(4);
      expect(ANSWER_IDS[id].includes(CORRECT_ANSWER_IDS[id])).toBe(true);
      expect(isLessonCorrect(id, CORRECT_ANSWER_IDS[id])).toBe(true);
    }
    // Original three lessons keep their semantic answer ids so old progress stays valid.
    expect(CORRECT_ANSWER_IDS.slices).toBe("same-plane");
    expect(CORRECT_ANSWER_IDS.preprocessing).toBe("detail-intensity-slices");
    expect(CORRECT_ANSWER_IDS.overlay).toBe("sensitivity-not-injury");
  });

  test("a wrong answer never completes a lesson and clears an earlier completion", () => {
    let p = withAnswer(EMPTY_PROGRESS, "slices", CORRECT_ANSWER_IDS.slices);
    p = withCompleted(p, "slices");
    expect(p.completed.slices).toBe(true);
    expect(p.answers.slices).toBe("same-plane");

    p = withAnswer(p, "slices", "new-plane");
    expect(isLessonCorrect("slices", "new-plane")).toBe(false);
    expect(p.completed.slices).toBeUndefined();
    expect(withCompleted(p, "slices")).toBe(p);
    expect(withCompleted(p, "slices").completed.slices).toBeUndefined();
  });

  test("a correct answer only completes after withCompleted is called", () => {
    const p = withAnswer(EMPTY_PROGRESS, "preprocessing", CORRECT_ANSWER_IDS.preprocessing);
    expect(p.completed.preprocessing).toBeUndefined();
    expect(withCompleted(p, "preprocessing").completed.preprocessing).toBe(true);
    expect(withAnswer(p, "overlay", "not-an-answer-id")).toBe(p);
    const mri = withCompleted(withAnswer(EMPTY_PROGRESS, "mri_basics", CORRECT_ANSWER_IDS.mri_basics), "mri_basics");
    expect(mri.completed.mri_basics).toBe(true);
  });

  test("sanitizeProgress keeps valid v3 records and drops unknown ids", () => {
    const clean = sanitizeProgress({
      version: 3,
      answers: { slices: "same-plane", preprocessing: "diagnosis-removed", overlay: "sensitivity-not-injury", bogus: "x" },
      completed: { slices: true, preprocessing: true, overlay: true },
      bookmarks: { overlay: true, bogus: true },
      lessonsViewed: { planes: true, nope: true },
      practiceMissed: { "practice:slices": true, other: true },
    });
    expect(clean.version).toBe(3);
    expect(clean.answers).toEqual({ slices: "same-plane", preprocessing: "diagnosis-removed", overlay: "sensitivity-not-injury" });
    expect(clean.completed).toEqual({ slices: true, overlay: true });
    expect(clean.bookmarks).toEqual({ overlay: true });
    expect(clean.lessonsViewed).toEqual({ planes: true });
    expect(clean.practiceMissed).toEqual({ "practice:slices": true, other: true });
  });

  test("version 2 answers migrate to version 3 without losing completions", () => {
    const clean = sanitizeProgress({
      version: 2,
      answers: { slices: "same-plane", preprocessing: "diagnosis-removed", overlay: "sensitivity-not-injury" },
      completed: { slices: true, preprocessing: true, overlay: true },
    });
    expect(clean.version).toBe(3);
    expect(clean.answers).toEqual({ slices: "same-plane", preprocessing: "diagnosis-removed", overlay: "sensitivity-not-injury" });
    expect(clean.completed).toEqual({ slices: true, overlay: true });
    expect(clean.bookmarks).toEqual({});
    expect(clean.practiceMissed).toEqual({});
  });

  test("version 1 numeric answers migrate through the explicit semantic map", () => {
    const legacy = {
      version: 1,
      completed: { slices: true, preprocessing: true, overlay: true },
      answers: { slices: 0, preprocessing: 1, overlay: 3 },
    };
    const clean = sanitizeProgress(legacy);
    expect(clean.version).toBe(3);
    expect(clean.answers).toEqual({
      slices: "both-same-stack",
      preprocessing: "detail-intensity-slices",
      overlay: "score-above-half",
    });
    expect(clean.completed).toEqual({ preprocessing: true });
  });

  test("bookmarks, viewed lessons and practice review flags update without sharing data", () => {
    let p = toggleBookmark(EMPTY_PROGRESS, "joints");
    expect(p.bookmarks.joints).toBe(true);
    p = toggleBookmark(p, "joints");
    expect(p.bookmarks.joints).toBeUndefined();
    p = markViewed(p, "anatomy_basics");
    expect(p.lessonsViewed.anatomy_basics).toBe(true);
    expect(markViewed(p, "anatomy_basics")).toBe(p);
    p = recordPractice(p, "practice:joints", false);
    expect(p.practiceMissed["practice:joints"]).toBe(true);
    p = recordPractice(p, "practice:joints", true);
    expect(p.practiceMissed["practice:joints"]).toBeUndefined();
  });

  test("malformed or missing data falls back to empty v3 progress", () => {
    expect(sanitizeProgress({ completed: { slices: true }, answers: {} }).completed).toEqual({});
    for (const bad of [null, undefined, "nope", 42, [], { version: 3, answers: { slices: 0 }, completed: [] }]) {
      expect(sanitizeProgress(bad)).toEqual({ version: 3, completed: {}, answers: {}, bookmarks: {}, practiceMissed: {}, lessonsViewed: {} });
    }
  });
});
