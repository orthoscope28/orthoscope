import { describe, expect, test } from "bun:test";
import {
  ANSWER_IDS,
  CORRECT_ANSWER_IDS,
  EMPTY_PROGRESS,
  LESSON_IDS,
  correctAnswerIndex,
  isLessonCorrect,
  sanitizeProgress,
  withAnswer,
  withCompleted,
} from "./learnProgress";

describe("learn progress v2", () => {
  test("stable semantic answer ids place the correct option at varied positions", () => {
    for (const id of LESSON_IDS) {
      expect(ANSWER_IDS[id].length).toBe(4);
      expect(ANSWER_IDS[id].includes(CORRECT_ANSWER_IDS[id])).toBe(true);
    }
    // Deliberately varied so position is never a clue: 0, 2, 3.
    expect(correctAnswerIndex("slices")).toBe(0);
    expect(correctAnswerIndex("preprocessing")).toBe(2);
    expect(correctAnswerIndex("overlay")).toBe(3);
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
  });

  test("sanitizeProgress keeps valid v2 records and drops unknown ids", () => {
    const clean = sanitizeProgress({
      version: 2,
      answers: { slices: "same-plane", preprocessing: "diagnosis-removed", overlay: "sensitivity-not-injury", bogus: "x" },
      completed: { slices: true, preprocessing: true, overlay: true },
    });
    expect(clean.version).toBe(2);
    expect(clean.answers).toEqual({ slices: "same-plane", preprocessing: "diagnosis-removed", overlay: "sensitivity-not-injury" });
    expect(clean.completed).toEqual({ slices: true, overlay: true });
  });

  test("version 1 numeric answers migrate through the explicit semantic map", () => {
    // Former v1 order: slices correct at index 1; preprocessing correct at index 1; overlay correct at index 1.
    const legacy = {
      version: 1,
      completed: { slices: true, preprocessing: true, overlay: true },
      answers: { slices: 0, preprocessing: 1, overlay: 3 },
    };
    const clean = sanitizeProgress(legacy);
    expect(clean.version).toBe(2);
    expect(clean.answers).toEqual({
      slices: "both-same-stack",
      preprocessing: "detail-intensity-slices",
      overlay: "score-above-half",
    });
    expect(clean.completed).toEqual({ preprocessing: true });
  });

  test("malformed or missing data falls back to empty v2 progress", () => {
    expect(sanitizeProgress({ completed: { slices: true }, answers: {} }).completed).toEqual({});
    for (const bad of [null, undefined, "nope", 42, [], { version: 2, answers: { slices: 0 }, completed: [] }]) {
      expect(sanitizeProgress(bad)).toEqual({ version: 2, completed: {}, answers: {} });
    }
  });
});
