import { describe, expect, test } from "bun:test";
import {
  INITIAL_TOUR_STATE,
  TOUR_QUIZ,
  TOUR_STORAGE_KEY,
  TOUR_VERSION,
  buildTourSteps,
  clearTourStatus,
  currentTourStep,
  loadTourStatus,
  resolveResumeIndex,
  saveTourStatus,
  tourReducer,
  tourTelemetry,
  type TourAction,
  type TourState,
  type TourStored,
} from "./tourState";

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

const throwingStorage = {
  length: 0,
  clear() {
    throw new Error("blocked");
  },
  getItem() {
    throw new Error("blocked");
  },
  key() {
    return null;
  },
  removeItem() {
    throw new Error("blocked");
  },
  setItem() {
    throw new Error("blocked");
  },
} as Storage;

const fullSteps = buildTourSteps({
  availableSlices: 10,
  planesAvailable: ["axial", "coronal", "sagittal"],
  startPlane: "sagittal",
  secondPlane: "coronal",
  hasModel: true,
  hasVerifiedOverlay: true,
  hasProcessedPreview: true,
});

function run(state: TourState, action: TourAction): { state: TourState; events: ReturnType<typeof tourTelemetry> } {
  const next = tourReducer(state, action);
  return { state: next, events: tourTelemetry(state, next) };
}

describe("buildTourSteps", () => {
  test("builds the full ordered sequence from capabilities, never a hard-coded case", () => {
    expect(fullSteps.map((s) => s.id)).toEqual(["slice", "plane", "model-input", "heatmap", "quiz"]);
    expect(fullSteps[0].kind).toBe("slice");
    expect(fullSteps[0].target).toBe("slice-slider");
    expect(fullSteps[1].instruction).toContain("Coronal");
    expect(fullSteps[2].target).toBe("view-model");
    expect(fullSteps[3].target).toBe("overlay-toggle");
    for (const s of fullSteps) expect(s.instruction.length).toBeGreaterThan(10);
  });

  test("omits steps the deployment cannot support and falls back to processed preview without a model", () => {
    const noModel = buildTourSteps({
      availableSlices: 6,
      planesAvailable: ["sagittal"],
      startPlane: "sagittal",
      hasModel: false,
      hasVerifiedOverlay: true,
      hasProcessedPreview: true,
    });
    expect(noModel.map((s) => s.id)).toEqual(["slice", "model-input", "quiz"]);
    expect(noModel[1].processedFallback).toBe(true);
    expect(noModel[1].target).toBe("view-preprocessed");
    expect(noModel.some((s) => s.kind === "heatmap")).toBe(false);

    const singleSlice = buildTourSteps({ availableSlices: 1, planesAvailable: ["axial"], hasModel: true, hasVerifiedOverlay: true, startPlane: "axial" });
    expect(singleSlice.map((s) => s.id)).toEqual(["model-input", "heatmap", "quiz"]);

    const quizOnly = buildTourSteps({ availableSlices: 1, planesAvailable: ["axial"], startPlane: "axial" });
    expect(quizOnly.map((s) => s.id)).toEqual(["quiz"]);
  });
});

describe("tour reducer: action-gated advancement", () => {
  test("initial render or a timeout-style confirm without a user action never advances", () => {
    let s = run(INITIAL_TOUR_STATE, { type: "start", steps: fullSteps }).state;
    expect(s.phase).toBe("active");
    expect(s.awaiting).toBe(false);
    expect(run(s, { type: "render_confirmed", stepId: "slice" }).state).toBe(s);
    expect(run(s, { type: "render_confirmed", stepId: "slice", runId: s.runId }).state.index).toBe(0);

    s = run(s, { type: "user_action", stepId: "slice" }).state;
    expect(s.awaiting).toBe(true);
    // Confirmations for another step or an old run do not advance.
    expect(run(s, { type: "render_confirmed", stepId: "plane" }).state).toBe(s);
    expect(run(s, { type: "render_confirmed", stepId: "slice", runId: s.runId + 5 }).state).toBe(s);
    // Button spam while awaiting does not advance either.
    expect(run(s, { type: "user_action", stepId: "slice" }).state).toBe(s);
  });

  test("a matching painted frame advances and records the step as performed", () => {
    let s = run(INITIAL_TOUR_STATE, { type: "start", steps: fullSteps }).state;
    s = run(s, { type: "user_action", stepId: "slice" }).state;
    const done = run(s, { type: "render_confirmed", stepId: "slice", runId: s.runId });
    expect(done.state.index).toBe(1);
    expect(done.state.awaiting).toBe(false);
    expect(done.state.performed).toEqual(["slice"]);
    expect(done.events).toEqual([
      { event: "step_performed", meta: { tour_version: TOUR_VERSION, step: "slice", step_index: 1, steps: 5 } },
    ]);
  });

  test("a skipped activity is recorded separately and never counts as performed", () => {
    let s = run(INITIAL_TOUR_STATE, { type: "start", steps: fullSteps }).state;
    s = run(s, { type: "user_action", stepId: "slice" }).state;
    s = run(s, { type: "render_confirmed", stepId: "slice", runId: s.runId }).state;
    const skipped = run(s, { type: "skip", reason: "unavailable" });
    expect(skipped.state.index).toBe(2);
    expect(skipped.state.performed).toEqual(["slice"]);
    expect(skipped.state.skipped).toEqual(["plane"]);
    expect(skipped.events[0].event).toBe("step_skipped");
    expect(skipped.events[0].meta.step).toBe("plane");
  });

  test("back steps back without adding performed steps and clears pending confirmation", () => {
    let s = run(INITIAL_TOUR_STATE, { type: "start", steps: fullSteps }).state;
    s = run(s, { type: "user_action", stepId: "slice" }).state;
    s = run(s, { type: "render_confirmed", stepId: "slice", runId: s.runId }).state;
    s = run(s, { type: "user_action", stepId: "plane" }).state;
    expect(s.awaiting).toBe(true);
    s = run(s, { type: "back" }).state;
    expect(s.index).toBe(0);
    expect(s.awaiting).toBe(false);
    expect(s.performed).toEqual(["slice"]);
    expect(run(s, { type: "back" }).state).toBe(s);
  });

  test("the quiz needs a correct answer and a complete action; wrong answers never complete", () => {
    let s = run(INITIAL_TOUR_STATE, { type: "start", steps: fullSteps }).state;
    s = run(s, { type: "skip" }).state; // slice
    s = run(s, { type: "skip" }).state; // plane
    s = run(s, { type: "skip" }).state; // model-input
    s = run(s, { type: "skip" }).state; // heatmap -> quiz
    expect(s.index).toBe(4);
    expect(currentTourStep(s)?.kind).toBe("quiz");

    const wrong = run(s, { type: "quiz_answer", optionId: "injury-location" });
    expect(wrong.state.quizCorrect).toBe(false);
    expect(wrong.state.quizChoice).toBe("injury-location");
    expect(wrong.state.phase).toBe("active");
    expect(wrong.events).toEqual([]);
    expect(run(wrong.state, { type: "complete" }).state).toBe(wrong.state);

    const right = run(wrong.state, { type: "quiz_answer", optionId: TOUR_QUIZ.correctId });
    expect(right.state.quizCorrect).toBe(true);
    expect(right.state.phase).toBe("active");
    expect(right.state.performed).toContain("quiz");
    expect(right.events[0].event).toBe("step_performed");
    const completed = run(right.state, { type: "complete" });
    expect(completed.state.phase).toBe("completed");
    expect(completed.events[0].event).toBe("tour_completed");
    expect(completed.events[0].meta.performed).toBe(1);
    expect(completed.events[0].meta.skipped).toBe(4);
  });

  test("a full performed run completes with every step performed and privacy-safe telemetry", () => {
    let s = run(INITIAL_TOUR_STATE, { type: "start", steps: fullSteps }).state;
    const allEvents: ReturnType<typeof tourTelemetry> = [{ event: "tour_started", meta: { tour_version: TOUR_VERSION, steps: 5, resumed: false } }];
    for (const step of fullSteps) {
      if (step.kind === "quiz") {
        const a = run(s, { type: "quiz_answer", optionId: TOUR_QUIZ.correctId });
        s = a.state;
        allEvents.push(...a.events);
        const c = run(s, { type: "complete" });
        s = c.state;
        allEvents.push(...c.events);
        break;
      }
      const a = run(s, { type: "user_action", stepId: step.id });
      s = a.state;
      const r = run(s, { type: "render_confirmed", stepId: step.id });
      s = r.state;
      allEvents.push(...r.events);
    }
    expect(s.phase).toBe("completed");
    expect(s.performed).toEqual(["slice", "plane", "model-input", "heatmap", "quiz"]);
    expect(s.skipped).toEqual([]);
    expect(allEvents.filter((e) => e.event === "step_performed")).toHaveLength(5);
    expect(allEvents.at(-1)?.event).toBe("tour_completed");
    expect(allEvents.at(-1)?.meta).toMatchObject({ performed: 5, skipped: 0, steps: 5 });

    const serialized = JSON.stringify(allEvents);
    for (const forbidden of ["same-plane", "injury-location", "correct", "answer", "case_id", "synthetic-mrnet", "exam"]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  test("exit records the current step and telemetry never contains identifiers", () => {
    let s = run(INITIAL_TOUR_STATE, { type: "start", steps: fullSteps }).state;
    s = run(s, { type: "user_action", stepId: "slice" }).state;
    s = run(s, { type: "render_confirmed", stepId: "slice", runId: s.runId }).state;
    const exited = run(s, { type: "exit", reason: "escape" });
    expect(exited.state.phase).toBe("exited");
    expect(exited.state.awaiting).toBe(false);
    expect(exited.events).toEqual([
      { event: "tour_exited", meta: { tour_version: TOUR_VERSION, step: "plane", performed: 1, skipped: 0 } },
    ]);
    expect(JSON.stringify(exited.events)).not.toContain("synthetic");
  });

  test("start resumes at a valid saved step and ignores an unknown step", () => {
    const resumed = run(INITIAL_TOUR_STATE, { type: "start", steps: fullSteps, resumeStepId: "heatmap" });
    expect(resumed.state.index).toBe(3);
    expect(resumed.state.awaiting).toBe(false);
    expect(resumed.events[0].event).toBe("tour_started");
    expect(resumed.events[0].meta.resumed).toBe(true);
    expect(run(INITIAL_TOUR_STATE, { type: "start", steps: fullSteps, resumeStepId: "gone" }).state.index).toBe(0);
    expect(run(INITIAL_TOUR_STATE, { type: "start", steps: [] }).state.phase).toBe("idle");
  });
});

describe("tour progress storage", () => {
  test("versioned save/load round trip and clear", () => {
    const storage = new MemoryStorage();
    expect(loadTourStatus(storage)).toBeNull();
    saveTourStatus("in_progress", "plane", storage);
    const stored = loadTourStatus(storage);
    expect(stored).toMatchObject({ version: 2, status: "in_progress", stepId: "plane" });
    expect(stored?.updatedAt).toBeGreaterThan(0);
    clearTourStatus(storage);
    expect(loadTourStatus(storage)).toBeNull();
  });

  test("wrong version, malformed JSON and unknown status are treated as absent", () => {
    const storage = new MemoryStorage();
    storage.setItem(TOUR_STORAGE_KEY, JSON.stringify({ version: 1, status: "in_progress", stepId: "slice" }));
    expect(loadTourStatus(storage)).toBeNull();
    storage.setItem(TOUR_STORAGE_KEY, "{not json");
    expect(loadTourStatus(storage)).toBeNull();
    storage.setItem(TOUR_STORAGE_KEY, JSON.stringify({ version: 2, status: "weird", stepId: "slice" }));
    expect(loadTourStatus(storage)).toBeNull();
  });

  test("blocked storage never throws and the tour still works in memory", () => {
    expect(() => saveTourStatus("in_progress", "slice", throwingStorage)).not.toThrow();
    expect(loadTourStatus(throwingStorage)).toBeNull();
    expect(() => clearTourStatus(throwingStorage)).not.toThrow();
  });

  test("resume is only offered for unfinished records and validates the saved step", () => {
    const steps = fullSteps;
    const base = { version: 2 as const, updatedAt: 1 };
    const resume: TourStored = { ...base, status: "exited", stepId: "model-input" };
    expect(resolveResumeIndex(resume, steps)).toBe(2);
    expect(resolveResumeIndex({ ...base, status: "in_progress", stepId: "heatmap" }, steps)).toBe(3);
    expect(resolveResumeIndex({ ...base, status: "in_progress", stepId: "gone" as never }, steps)).toBe(0);
    expect(resolveResumeIndex({ ...base, status: "completed", stepId: null }, steps)).toBeNull();
    expect(resolveResumeIndex({ ...base, status: "dismissed", stepId: null }, steps)).toBeNull();
    expect(resolveResumeIndex(null, steps)).toBeNull();
    expect(resolveResumeIndex({ ...base, status: "in_progress", stepId: "slice" }, [])).toBeNull();
  });
});
