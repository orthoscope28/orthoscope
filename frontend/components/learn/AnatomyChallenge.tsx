"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, RotateCcw, Share2, X } from "lucide-react";
import { clsx } from "clsx";
import { AnnotatedXray } from "@/components/explore/AnnotatedXray";
import { ANNOTATED_IMAGES, isLandmark, type AnnotationStructure } from "@/lib/annotations";
import { COMPARE_PRESETS, EXPLORE_REGIONS, exploreRegionForImage } from "@/lib/explore";
import { REFERENCE_IMAGES, referenceImageById, referenceStackById } from "@/lib/referenceImages";
import { track, trackOnce } from "@/lib/analytics";

export type ChallengeQuestion =
  | {
      kind: "identify";
      key: string;
      prompt: string;
      imageId: string;
      structureId: string;
      options: Array<{ id: string; label: string }>;
      correct: string;
      explanation: string;
    }
  | {
      kind: "modality";
      key: string;
      prompt: string;
      file: string;
      alt: string;
      options: Array<{ id: string; label: string }>;
      correct: string;
      explanation: string;
    }
  | {
      kind: "region";
      key: string;
      prompt: string;
      file: string;
      alt: string;
      options: Array<{ id: string; label: string }>;
      correct: string;
      explanation: string;
    };

/* Deterministic PRNG so the daily set is the same for every visitor on a day. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daySeed(dateKey: string): number {
  return Number(dateKey.replace(/-/g, "")) || 20261229;
}

const MODALITY_EXPLANATIONS: Record<string, string> = {
  "X-ray": "An X-ray is a single two-dimensional projection. Dense bone blocks more X-rays and looks white; air looks dark. Structures overlap along the beam path.",
  CT: "CT uses a rotating X-ray tube and detectors to build cross-sectional slices. Bone is bright, air is dark, and soft tissues sit in between.",
  MRI: "MRI uses a strong magnet and radiofrequency pulses, not X-rays. It separates soft tissues such as fat, fluid, cartilage and ligaments.",
};

/** Build the identify pool from every draft annotation (outline or landmark point). */
function identifyPool(): ChallengeQuestion[] {
  const out: ChallengeQuestion[] = [];
  const allNames = ANNOTATED_IMAGES.flatMap((img) => img.structures.map((s) => ({ id: s.id, label: s.name, registryId: s.registryId, imageId: img.imageId })));
  for (const image of ANNOTATED_IMAGES) {
    for (const s of image.structures) {
      const sameImage = image.structures.filter((o) => o.id !== s.id);
      const distractors: AnnotationStructure[] = [...sameImage];
      if (distractors.length < 3) {
        for (const other of allNames) {
          if (distractors.length >= 3) break;
          if (other.id === s.id || distractors.some((d) => d.name === other.label)) continue;
          distractors.push({ id: other.id, name: other.label, registryId: other.registryId, certainty: "draft", overlap: false, method: image.annotationMethod, points: [] });
        }
      }
      const picked = distractors.slice(0, 3);
      out.push({
        kind: "identify",
        key: `identify:${image.imageId}:${s.id}`,
        prompt: isLandmark(s) ? "Which structure is marked by the highlighted point?" : "Which structure is outlined in this image?",
        imageId: image.imageId,
        structureId: s.id,
        options: [{ id: s.id, label: s.name }, ...picked.map((d) => ({ id: d.id === s.id ? `${d.id}-d` : d.id, label: d.name }))],
        correct: s.id,
        explanation: `${s.name}${s.commonName ? ` (${s.commonName})` : ""}. ${s.note ?? ""}`.trim(),
      });
    }
  }
  return out;
}

function modalityPool(): ChallengeQuestion[] {
  const out: ChallengeQuestion[] = [];
  const optionSet = [
    { id: "xray", label: "X-ray" },
    { id: "ct", label: "CT" },
    { id: "mri", label: "MRI" },
  ];
  const map: Record<string, string> = { "X-ray": "xray", CT: "ct", MRI: "mri" };
  for (const image of REFERENCE_IMAGES) {
    out.push({
      kind: "modality",
      key: `modality:${image.id}`,
      prompt: "Which imaging method made this image?",
      file: image.file,
      alt: "Medical image for a quiz question",
      options: optionSet,
      correct: map[image.modality],
      explanation: `${image.title}: ${MODALITY_EXPLANATIONS[image.modality]} (${image.author}, ${image.license}.)`,
    });
  }
  const stack = referenceStackById("chest-ct");
  if (stack) {
    out.push({
      kind: "modality",
      key: `modality:${stack.id}`,
      prompt: "Which imaging method made this image?",
      file: stack.slices[Math.floor(stack.sliceCount / 2)],
      alt: "Medical image for a quiz question",
      options: optionSet,
      correct: "ct",
      explanation: `${stack.title}: ${MODALITY_EXPLANATIONS.CT} This slice is one of ${stack.sliceCount} sampled axial slices (${stack.author}, ${stack.license}).`,
    });
  }
  return out;
}

function regionPool(): ChallengeQuestion[] {
  const out: ChallengeQuestion[] = [];
  const regions = EXPLORE_REGIONS.filter((r) => r.imageIds.length > 0);
  for (const image of REFERENCE_IMAGES) {
    const region = exploreRegionForImage(image.id);
    if (!region) continue;
    const wrong = regions.filter((r) => r.id !== region.id).slice(0, 3);
    // Use a rotating window so options vary, then order deterministically.
    const rotated = [...wrong.slice(1), wrong[0]];
    const options = shuffle(
      [{ id: region.id, label: region.name }, ...rotated.map((r) => ({ id: r.id, label: r.name }))],
      mulberry32(Number(image.id.length) + image.width),
    );
    out.push({
      kind: "region",
      key: `region:${image.id}`,
      prompt: "Which body region is shown in this image?",
      file: image.file,
      alt: "Medical image for a quiz question",
      options,
      correct: region.id,
      explanation: `${image.title} — ${image.subtitle}: ${image.description}`,
    });
  }
  return out;
}

function buildQuestions(rng: () => number, identifyCount: number, modalityCount: number, regionCount: number): ChallengeQuestion[] {
  const picked: ChallengeQuestion[] = [];
  const id = shuffle(identifyPool(), rng).slice(0, identifyCount);
  const mod = shuffle(modalityPool(), rng).slice(0, modalityCount);
  const reg = shuffle(regionPool(), rng).slice(0, regionCount);
  picked.push(...id, ...mod, ...reg);
  // Shuffle the order but keep the identify questions spread out.
  return shuffle(picked, rng).sort((a, b) => (a.kind === "identify" ? 0 : 1) - (b.kind === "identify" ? 0 : 1));
}

function stableHash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dailyQuestions(dateKey: string): ChallengeQuestion[] {
  const rng = mulberry32(daySeed(dateKey));
  const questions = buildQuestions(rng, 3, 1, 1);
  // Deterministic option shuffle per question key so the correct answer is not always first.
  return questions.map((q) => (q.kind === "identify" ? { ...q, options: shuffle(q.options, mulberry32(daySeed(dateKey) ^ stableHash(q.key))) } : q));
}

export function practiceQuestions(): ChallengeQuestion[] {
  const questions = buildQuestions(() => Math.random(), 3, 1, 1);
  return questions.map((q) => (q.kind === "identify" ? { ...q, options: shuffle(q.options, Math.random) } : q));
}

function formatDay(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00Z`);
  return `${d.toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })} (UTC)`;
}

export function AnatomyChallenge() {
  const [dateKey] = useState(() => utcDayKey(new Date()));
  const daily = useMemo(() => dailyQuestions(dateKey), [dateKey]);
  const [mode, setMode] = useState<"daily" | "practice">("daily");
  const [practice, setPractice] = useState<ChallengeQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [results, setResults] = useState<Array<{ key: string; correct: boolean }>>([]);
  const [finished, setFinished] = useState(false);
  const [copied, setCopied] = useState(false);

  const questions = mode === "daily" ? daily : practice ?? [];

  const startPractice = useCallback(() => {
    setMode("practice");
    setPractice(practiceQuestions());
    setIndex(0);
    setSelected(null);
    setResults([]);
    setFinished(false);
    setCopied(false);
    track("daily_challenge_started", "learn", { mode: "practice" });
  }, []);

  const backToDaily = useCallback(() => {
    setMode("daily");
    setIndex(0);
    setSelected(null);
    setResults([]);
    setFinished(false);
    setCopied(false);
  }, []);

  const current = questions[index];
  const total = questions.length || 5;
  const score = results.filter((r) => r.correct).length;

  const answer = (optionId: string) => {
    if (!current || selected !== null) return;
    const isCorrect = optionId === current.correct;
    if (results.length === 0 && mode === "daily") {
      trackOnce(`daily-challenge-${dateKey}`, "daily_challenge_started", "learn", { mode: "daily" });
    }
    setSelected(optionId);
    setResults((prev) => [...prev, { key: current.key, correct: isCorrect }]);
    track("exercise_answered", "learn", { kind: current.kind, result: isCorrect ? "correct" : "incorrect", mode });
  };

  const next = () => {
    if (!current) return;
    if (index + 1 >= total) {
      setFinished(true);
      const finalScore = results.filter((r) => r.correct).length;
      if (mode === "daily") {
        trackOnce(`daily-challenge-done-${dateKey}`, "daily_challenge_completed", "learn", { score: finalScore, total });
      } else {
        track("daily_challenge_completed", "learn", { score: finalScore, total, mode: "practice" });
      }
      return;
    }
    setIndex((i) => i + 1);
    setSelected(null);
  };

  const shareText = `OrthoScope daily anatomy challenge · ${formatDay(dateKey)} · ${score}/${total}`;
  const copyResult = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (!daily.length) return null;

  return (
    <section aria-labelledby="daily-challenge-title" className="overflow-hidden rounded-lg border border-line bg-surface" id="daily-challenge">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line px-4 py-3.5 sm:px-5">
        <div>
          <div className="eyebrow">Daily anatomy challenge</div>
          <h2 id="daily-challenge-title" className="mt-1 font-display text-[21px] font-semibold leading-snug text-ink">
            {mode === "daily" ? "Five quick questions on real images" : "Practice round"}
          </h2>
          <p className="mt-1 max-w-xl text-[12.5px] leading-relaxed text-muted">
            {mode === "daily"
              ? `${formatDay(dateKey)} · Identify draft annotations, spot the imaging method and name the body region. Every answer is explained. No account is needed.`
              : "A fresh random set in the same format. Answers are explained after each question."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mode === "daily" ? (
            <button type="button" onClick={startPractice} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[12px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
              <RotateCcw size={13} aria-hidden /> Practice more
            </button>
          ) : (
            <button type="button" onClick={backToDaily} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[12px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
              Back to today&apos;s challenge
            </button>
          )}
        </div>
      </div>

      {finished ? (
        <div className="px-4 py-6 sm:px-5" aria-live="polite">
          <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
            <div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">Your result</div>
              <div className="tnum mt-1 font-display text-[38px] font-semibold leading-none text-ink">
                {score}<span className="text-[22px] text-muted"> / {total}</span>
              </div>
            </div>
            <p className="max-w-md text-[13px] leading-relaxed text-muted">
              {score === total
                ? "All correct. Try the practice round for a new set of images and questions."
                : score >= total - 1
                  ? "Nearly all correct. Read the explanations on the ones you missed, or try a new practice round."
                  : "Good start. Each question explains the answer. Re-read them, then try a practice round."}
            </p>
          </div>
          <ul className="mt-4 space-y-1.5 border-t border-line pt-3">
            {questions.map((q, i) => {
              const r = results.find((x) => x.key === q.key);
              return (
                <li key={q.key} className="flex items-start gap-2 text-[12.5px] leading-relaxed">
                  {r?.correct ? <Check size={14} className="mt-0.5 shrink-0 text-success" aria-hidden /> : <X size={14} className="mt-0.5 shrink-0 text-danger" aria-hidden />}
                  <span className="text-muted">
                    <span className="font-medium text-ink">{i + 1}. {q.kind === "identify" ? "Identify the structure" : q.kind === "modality" ? "Imaging method" : "Body region"}</span>
                    {" — "}{q.options.find((o) => o.id === q.correct)?.label}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={copyResult} className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-ink px-4 text-[12.5px] font-semibold text-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
              {copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />} {copied ? "Copied" : "Copy result"}
            </button>
            <button type="button" onClick={startPractice} className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-4 text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
              <Share2 size={13} aria-hidden /> New practice round
            </button>
            <Link href="/explore" className="inline-flex min-h-10 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
              Explore the images <ArrowRight size={12} aria-hidden />
            </Link>
          </div>
          <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
            The copied text contains only the score and date. Outlines are draft annotations and have not been medically reviewed.
          </p>
        </div>
      ) : current ? (
        <div className="grid gap-5 px-4 py-4 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-7">
          {/* Media */}
          <div className="min-w-0">
            {current.kind === "identify" ? (
              <AnnotatedXray
                key={`${current.key}-${index}`}
                imageId={current.imageId}
                variant="quiz"
                quizStructureId={current.structureId}
                interactive={false}
                showPanel={false}
                showToolbar={false}
                showChips={false}
                trackEvents={false}
                heightClass="h-[260px] sm:h-[330px]"
              />
            ) : (
              <div className="flex h-[260px] items-center justify-center overflow-hidden rounded-lg border border-line bg-[#05080a] sm:h-[330px]">
                <img src={current.file} alt={current.alt} className="max-h-full max-w-full object-contain" draggable={false} />
              </div>
            )}
            {current.kind === "identify" ? (
              <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
                Highlighted annotation is a draft outline or point landmark, not medically reviewed.{" "}
                <span className="text-muted">Source: Wikimedia Commons ({referenceImageById(current.imageId)?.license}).</span>
              </p>
            ) : (
              <p className="mt-2 text-[10.5px] leading-relaxed text-faint">Public normal-anatomy reference image from Wikimedia Commons.</p>
            )}
          </div>

          {/* Question */}
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">
                Question {index + 1} of {total}
              </span>
              <span className="flex items-center gap-1" aria-hidden>
                {questions.map((q, i) => {
                  const r = results.find((x) => x.key === q.key);
                  return (
                    <span
                      key={q.key}
                      className={clsx(
                        "inline-block h-1.5 w-5 rounded-full",
                        r ? (r.correct ? "bg-success" : "bg-danger") : i === index ? "bg-teal" : "bg-surface3",
                      )}
                    />
                  );
                })}
              </span>
            </div>
            <h3 className="mt-2 font-display text-[20px] font-semibold leading-snug text-ink sm:text-[23px]">{current.prompt}</h3>
            <div className="mt-3.5 space-y-2" role="group" aria-label="Answer choices">
              {current.options.map((opt) => {
                const isCorrect = opt.id === current.correct;
                const isPicked = selected === opt.id;
                const revealed = selected !== null;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => answer(opt.id)}
                    disabled={revealed}
                    className={clsx(
                      "flex min-h-11 w-full items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                      !revealed && "border-line bg-surface text-ink hover:border-teal hover:bg-teal-soft/40",
                      revealed && isCorrect && "border-success/60 bg-success-soft text-ink",
                      revealed && isPicked && !isCorrect && "border-danger/60 bg-danger-soft text-ink",
                      revealed && !isCorrect && !isPicked && "border-line bg-surface text-faint opacity-70",
                    )}
                  >
                    <span>{opt.label}</span>
                    {revealed && isCorrect ? <Check size={15} className="shrink-0 text-success" aria-hidden /> : null}
                    {revealed && isPicked && !isCorrect ? <X size={15} className="shrink-0 text-danger" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>

            <div aria-live="polite">
              {selected !== null ? (
                <div
                  className={clsx(
                    "mt-4 rounded-md border px-3.5 py-3 text-[12.5px] leading-relaxed",
                    selected === current.correct ? "border-success/40 bg-success-soft/60" : "border-line bg-surface2",
                  )}
                >
                  <p className="font-semibold text-ink">
                    {selected === current.correct ? "Correct." : `Not quite. The answer is ${current.options.find((o) => o.id === current.correct)?.label}.`}
                  </p>
                  <p className="mt-1 text-muted">{current.explanation}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <button type="button" onClick={next} className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-ink px-4 text-[12.5px] font-semibold text-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
                      {index + 1 >= total ? "See result" : "Next question"} <ArrowRight size={13} aria-hidden />
                    </button>
                    <span className="text-[11px] text-faint">Draft notes are general anatomy; not medical advice.</span>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-[11.5px] leading-relaxed text-faint">
                  Pick one answer. The explanation appears straight away. Questions come from the {COMPARE_PRESETS.length} comparison topics and the draft annotations on this site.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
