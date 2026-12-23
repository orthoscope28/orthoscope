/**
 * Hands-on guided-tour finite-state controller for the imaging workspace.
 *
 * Only a user-initiated action followed by a matching painted frame advances a
 * step. Programmatic resets, initial renders, unrelated clicks, button spam and
 * timeouts never advance it. Quiz answers and case identifiers are never put in
 * stored progress or analytics payloads.
 */
export const TOUR_VERSION = 2;
export const TOUR_STORAGE_KEY = "orthoscope-tour-v2";

export type TourStepKind = "slice" | "plane" | "model-input" | "heatmap" | "quiz";
export type TourStepId = "slice" | "plane" | "model-input" | "heatmap" | "quiz";

export interface TourStep {
  id: TourStepId;
  kind: TourStepKind;
  instruction: string;
  /** data-tour value of the real control the visitor must use. */
  target: string;
  /** True for the no-model fallback: switch to the generic processed preview. */
  processedFallback?: boolean;
}

export interface TourContext {
  availableSlices: number;
  planesAvailable: string[];
  startPlane?: string | null;
  secondPlane?: string | null;
  hasModel?: boolean;
  hasVerifiedOverlay?: boolean;
  hasProcessedPreview?: boolean;
}

const PLANE_CUE: Record<string, string> = {
  axial: "cross-section view",
  coronal: "front view",
  sagittal: "side view",
};

export function planeCue(plane: string): string {
  return PLANE_CUE[plane] ?? "another series";
}

function pickSecondPlane(ctx: TourContext): string | null {
  const planes = ctx.planesAvailable ?? [];
  if (ctx.secondPlane && ctx.secondPlane !== ctx.startPlane && planes.includes(ctx.secondPlane)) return ctx.secondPlane;
  for (const p of ["coronal", "axial", "sagittal"]) {
    if (p !== ctx.startPlane && planes.includes(p)) return p;
  }
  return planes.find((p) => p !== ctx.startPlane) ?? null;
}

/** Build only the steps that the current deployment can actually support. Never hard-code a case. */
export function buildTourSteps(ctx: TourContext): TourStep[] {
  const steps: TourStep[] = [];
  if ((ctx.availableSlices ?? 0) > 1) {
    steps.push({
      id: "slice",
      kind: "slice",
      instruction: "Move the slider to see the next layer of the knee.",
      target: "slice-slider",
    });
  }
  const second = pickSecondPlane(ctx);
  if (second) {
    steps.push({
      id: "plane",
      kind: "plane",
      instruction: `Now look from another angle. Choose ${second[0].toUpperCase()}${second.slice(1)} (${planeCue(second)}).`,
      target: `plane-${second}`,
    });
  }
  if (ctx.hasModel) {
    steps.push({
      id: "model-input",
      kind: "model-input",
      instruction: "Choose Model input to see what the AI received.",
      target: "view-model",
    });
  } else if (ctx.hasProcessedPreview) {
    steps.push({
      id: "model-input",
      kind: "model-input",
      instruction: "Choose Processed to see how the image changes.",
      target: "view-preprocessed",
      processedFallback: true,
    });
  }
  if (ctx.hasModel && ctx.hasVerifiedOverlay) {
    steps.push({
      id: "heatmap",
      kind: "heatmap",
      instruction: "Show the heatmap. Where does the color change?",
      target: "overlay-toggle",
    });
  }
  steps.push({
    id: "quiz",
    kind: "quiz",
    instruction: "What changed when you moved the slice slider?",
    target: "tour-quiz",
  });
  return steps;
}

export interface TourQuizOption {
  id: string;
  label: string;
}

export const TOUR_QUIZ = {
  id: "slice-effect",
  question: "What changed when you moved the slice slider?",
  options: [
    { id: "new-plane", label: "The scan switched to a different plane." },
    { id: "new-level", label: "The same knee series moved to another slice." },
    { id: "new-exam", label: "A different examination was loaded." },
  ] as TourQuizOption[],
  correctId: "new-level",
  feedback: {
    "new-level": "Yes. The slider moves through one stack of slices of the same scan. Switching plane changes the series; choosing Model input changes how the selected slice is processed.",
    "new-plane": "Not quite. A plane change uses the Coronal, Sagittal or Axial buttons. The slice slider stays inside the current series.",
    "new-exam": "Not quite. The examination stayed the same. Only the slice position inside the current series changed.",
  } as Record<string, string>,
};

export type TourPhase = "idle" | "active" | "completed" | "exited";

export interface TourState {
  version: typeof TOUR_VERSION;
  phase: TourPhase;
  steps: TourStep[];
  index: number;
  awaiting: boolean;
  performed: TourStepId[];
  skipped: TourStepId[];
  quizChoice: string | null;
  quizCorrect: boolean;
  /** Increments when a request starts, so stale callbacks from a previous run are ignored. */
  runId: number;
  exitReason: string | null;
}

export type TourAction =
  | { type: "start"; steps: TourStep[]; resumeStepId?: string | null; runId?: number }
  | { type: "user_action"; stepId: TourStepId }
  | { type: "render_confirmed"; stepId: TourStepId; runId?: number }
  | { type: "skip"; reason?: string }
  | { type: "back" }
  | { type: "exit"; reason?: string }
  | { type: "quiz_answer"; optionId: string }
  | { type: "restart"; steps?: TourStep[]; runId?: number }
  | { type: "complete" };

export const INITIAL_TOUR_STATE: TourState = {
  version: TOUR_VERSION,
  phase: "idle",
  steps: [],
  index: 0,
  awaiting: false,
  performed: [],
  skipped: [],
  quizChoice: null,
  quizCorrect: false,
  runId: 0,
  exitReason: null,
};

export function currentTourStep(state: TourState): TourStep | null {
  if (state.phase !== "active") return null;
  return state.steps[state.index] ?? null;
}

function moveNext(state: TourState): TourState {
  const completedStep = state.steps[state.index];
  const performed = completedStep && !state.performed.includes(completedStep.id) ? [...state.performed, completedStep.id] : state.performed;
  const next = state.index + 1;
  if (next >= state.steps.length) {
    return { ...state, phase: "completed", awaiting: false, performed, index: Math.max(0, state.steps.length - 1) };
  }
  return { ...state, index: next, awaiting: false, performed, quizChoice: null, quizCorrect: false };
}

export function tourReducer(state: TourState, action: TourAction): TourState {
  switch (action.type) {
    case "start": {
      const steps = action.steps;
      if (!steps.length) return state;
      const resumeIndex = action.resumeStepId ? steps.findIndex((s) => s.id === action.resumeStepId) : 0;
      const index = resumeIndex >= 0 ? resumeIndex : 0;
      return {
        ...INITIAL_TOUR_STATE,
        phase: "active",
        steps,
        index,
        runId: action.runId ?? state.runId + 1,
      };
    }
    case "restart": {
      const steps = action.steps ?? state.steps;
      if (!steps.length) return state;
      return {
        ...INITIAL_TOUR_STATE,
        phase: "active",
        steps,
        index: 0,
        runId: action.runId ?? state.runId + 1,
      };
    }
    case "user_action": {
      if (state.phase !== "active") return state;
      const step = state.steps[state.index];
      if (!step || step.kind === "quiz" || step.id !== action.stepId) return state;
      if (state.awaiting) return state;
      return { ...state, awaiting: true };
    }
    case "render_confirmed": {
      if (state.phase !== "active" || !state.awaiting) return state;
      const step = state.steps[state.index];
      if (!step || step.id !== action.stepId || step.kind === "quiz") return state;
      if (action.runId !== undefined && action.runId !== state.runId) return state;
      return moveNext(state);
    }
    case "skip": {
      if (state.phase !== "active") return state;
      const step = state.steps[state.index];
      if (!step) return state;
      // A skipped activity is recorded separately and never counts as performed.
      const skipped = state.skipped.includes(step.id) ? state.skipped : [...state.skipped, step.id];
      const next = state.index + 1;
      if (next >= state.steps.length) {
        return { ...state, phase: "completed", awaiting: false, skipped, exitReason: null };
      }
      return { ...state, index: next, awaiting: false, skipped, quizChoice: null, quizCorrect: false };
    }
    case "back": {
      if (state.phase !== "active" || state.index <= 0) return state;
      return { ...state, index: state.index - 1, awaiting: false, quizChoice: null, quizCorrect: false };
    }
    case "exit": {
      if (state.phase !== "active") return state;
      return { ...state, phase: "exited", awaiting: false, exitReason: action.reason ?? "user_exit" };
    }
    case "quiz_answer": {
      if (state.phase !== "active") return state;
      const step = state.steps[state.index];
      if (!step || step.kind !== "quiz") return state;
      const correct = action.optionId === TOUR_QUIZ.correctId;
      if (!correct) return { ...state, quizChoice: action.optionId, quizCorrect: false };
      const performed = state.performed.includes(step.id) ? state.performed : [...state.performed, step.id];
      return { ...state, quizChoice: action.optionId, quizCorrect: true, awaiting: false, performed };
    }
    case "complete": {
      if (state.phase !== "active") return state;
      const step = state.steps[state.index];
      if (!step || step.kind !== "quiz" || !state.quizCorrect) return state;
      return { ...state, phase: "completed", awaiting: false };
    }
    default:
      return state;
  }
}

/* ------------------------------------------------------------------ storage */

export type StoredTourStatus = "in_progress" | "exited" | "completed" | "dismissed";

export interface TourStored {
  version: 2;
  status: StoredTourStatus;
  stepId: TourStepId | null;
  updatedAt: number;
}

function storageOrNull(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadTourStatus(storage?: Storage | null): TourStored | null {
  const store = storageOrNull(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(TOUR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TourStored> | null;
    if (!parsed || parsed.version !== TOUR_VERSION) return null;
    if (!["in_progress", "exited", "completed", "dismissed"].includes(String(parsed.status))) return null;
    const stepId = typeof parsed.stepId === "string" ? (parsed.stepId as TourStepId) : null;
    return {
      version: TOUR_VERSION,
      status: parsed.status as StoredTourStatus,
      stepId,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    };
  } catch {
    return null;
  }
}

export function saveTourStatus(status: StoredTourStatus, stepId: TourStepId | null, storage?: Storage | null): void {
  const store = storageOrNull(storage);
  if (!store) return;
  try {
    const payload: TourStored = { version: TOUR_VERSION, status, stepId, updatedAt: Date.now() };
    store.setItem(TOUR_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* storage may be unavailable or full; the tour still works for this page view */
  }
}

export function clearTourStatus(storage?: Storage | null): void {
  const store = storageOrNull(storage);
  if (!store) return;
  try {
    store.removeItem(TOUR_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Validate a stored step against the current deployment's steps. */
export function resolveResumeIndex(stored: TourStored | null, steps: TourStep[]): number | null {
  if (!stored || steps.length === 0) return null;
  if (stored.status !== "in_progress" && stored.status !== "exited") return null;
  if (!stored.stepId) return 0;
  const index = steps.findIndex((s) => s.id === stored.stepId);
  if (index >= 0) return index;
  // The saved step is no longer supported (for example AI steps were removed): start from the first remaining step.
  return 0;
}

export interface TourTelemetryEvent {
  event: "tour_started" | "step_performed" | "step_skipped" | "tour_exited" | "tour_completed";
  meta: Record<string, string | number | boolean>;
}

/**
 * Derive privacy-safe telemetry for a state transition. Never includes answers,
 * correctness, case ids, paths or free text.
 */
export function tourTelemetry(prev: TourState, next: TourState): TourTelemetryEvent[] {
  if (prev === next) return [];
  const events: TourTelemetryEvent[] = [];
  const started = next.phase === "active" && (prev.phase !== "active" || next.runId !== prev.runId);
  if (started) {
    events.push({ event: "tour_started", meta: { tour_version: TOUR_VERSION, steps: next.steps.length, resumed: next.index > 0 } });
    return events;
  }
  if (next.phase === "exited" && prev.phase === "active") {
    const step = prev.steps[prev.index];
    events.push({
      event: "tour_exited",
      meta: {
        tour_version: TOUR_VERSION,
        step: step?.id ?? "none",
        performed: next.performed.length,
        skipped: next.skipped.length,
      },
    });
    return events;
  }
  if (next.phase === "completed" && prev.phase === "active") {
    events.push({
      event: "tour_completed",
      meta: { tour_version: TOUR_VERSION, performed: next.performed.length, skipped: next.skipped.length, steps: next.steps.length },
    });
    return events;
  }
  if (next.phase === "active" && prev.phase === "active" && next.runId === prev.runId) {
    const prevStep = prev.steps[prev.index];
    const nextStep = next.steps[next.index];
    if (prevStep && (!nextStep || prevStep.id !== nextStep.id || prev.index !== next.index)) {
      if (next.skipped.length > prev.skipped.length) {
        events.push({
          event: "step_skipped",
          meta: { tour_version: TOUR_VERSION, step: prevStep.id, reason: "unavailable" },
        });
      } else if (next.performed.length > prev.performed.length && prevStep.kind !== "quiz") {
        events.push({
          event: "step_performed",
          meta: { tour_version: TOUR_VERSION, step: prevStep.id, step_index: prev.index + 1, steps: prev.steps.length },
        });
      }
    } else if (prevStep && prevStep.kind === "quiz" && next.quizCorrect && !prev.quizCorrect) {
      events.push({
        event: "step_performed",
        meta: { tour_version: TOUR_VERSION, step: "quiz", step_index: prev.index + 1, steps: prev.steps.length },
      });
    }
  }
  return events;
}
