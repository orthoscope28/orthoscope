"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Eye, EyeOff, RotateCcw, Shuffle } from "lucide-react";
import { AnnotatedXray } from "@/components/explore/AnnotatedXray";
import { ANNOTATED_IMAGES, type AnnotationStructure } from "@/lib/annotations";

/**
 * Instructor-controlled classroom presentation.
 *
 * Uses the real AnnotatedXray viewer so zoom, pan, fullscreen, opacity, labels
 * and "hold to hide" behave exactly as in Explore. No responses or student data
 * are recorded. The same questions can be printed from the assignment builder.
 */
export default function ClassroomPresenter() {
  const [imageId, setImageId] = useState("hand-dorsoplantar");
  const [quizStructureId, setQuizStructureId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);

  const image = useMemo(() => ANNOTATED_IMAGES.find((img) => img.imageId === imageId) ?? ANNOTATED_IMAGES[0], [imageId]);
  const target = useMemo<AnnotationStructure | null>(
    () => (quizStructureId ? image.structures.find((s) => s.id === quizStructureId) ?? null : null),
    [image, quizStructureId],
  );
  const imageOption = ANNOTATED_IMAGES.find((img) => img.imageId === image.imageId);

  const selectImage = (nextId: string) => {
    setImageId(nextId);
    setQuizStructureId(null);
    setRevealed(false);
  };

  const askQuestion = () => {
    if (image.structures.length === 0) return;
    const currentIndex = image.structures.findIndex((s) => s.id === quizStructureId);
    const next = image.structures[(currentIndex + 1 + image.structures.length) % image.structures.length];
    setQuizStructureId(next.id);
    setRevealed(false);
  };

  const kindLabel = target?.kind === "landmark" ? "draft landmark point" : "draft outline";

  return (
    <section id="classroom-mode" aria-labelledby="classroom-mode-title" className="scroll-mt-4 rounded-lg border border-line bg-surface">
      <div className="border-b border-line px-4 py-3.5 sm:px-5">
        <p className="eyebrow">Classroom mode · projector-ready</p>
        <h2 id="classroom-mode-title" className="mt-1 font-display text-[22px] font-semibold leading-snug text-ink">
          Present an image, hide the labels, ask before you reveal
        </h2>
        <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-muted">
          Choose an annotated image, then use the viewer toolbar to hide or show all labels, toggle the magnifier, zoom, pan or
          go fullscreen. &ldquo;Ask a question&rdquo; highlights one structure with all labels hidden; reveal the answer when the
          class has answered. No responses are stored.
        </p>
      </div>

      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
        <div className="min-w-0">
          <label htmlFor="classroom-image" className="block text-[12px] font-semibold text-ink">
            Image
          </label>
          <select
            id="classroom-image"
            value={image.imageId}
            onChange={(e) => selectImage(e.target.value)}
            className="mt-1.5 h-10 w-full rounded border border-line bg-bg px-2.5 text-[12.5px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            {ANNOTATED_IMAGES.map((img) => (
              <option key={img.imageId} value={img.imageId}>
                {img.sourceLabel} ({img.structures.length} draft {img.structures.every((s) => s.kind === "landmark") ? "landmarks" : "labels"})
              </option>
            ))}
          </select>

          <div className="mt-3 grid gap-2">
            <button
              type="button"
              onClick={askQuestion}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded bg-ink px-3 text-[12.5px] font-semibold text-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            >
              <Shuffle size={13} aria-hidden /> Ask a question
            </button>
            {target ? (
              <>
                <button
                  type="button"
                  onClick={() => setRevealed((v) => !v)}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded border border-line bg-bg px-3 text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                >
                  {revealed ? <EyeOff size={13} aria-hidden /> : <Eye size={13} aria-hidden />}
                  {revealed ? "Hide answer" : "Reveal answer"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuizStructureId(null);
                    setRevealed(false);
                  }}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded border border-line bg-bg px-3 text-[12.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                >
                  <RotateCcw size={13} aria-hidden /> Back to labeled view
                </button>
              </>
            ) : null}
          </div>

          <div className="mt-3 rounded border border-line bg-bg p-3" aria-live="polite">
            {target ? (
              <>
                <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-teal">Question</p>
                <p className="mt-1 text-[12.5px] font-medium leading-snug text-ink">
                  Name the structure highlighted on this image, and say whether it is shown as an outline or a landmark point.
                </p>
                {revealed ? (
                  <div className="mt-2 border-t border-line pt-2">
                    <p className="font-display text-[17px] font-semibold text-ink">{target.name}</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                      Shown as a {kindLabel}. {target.note ? target.note : "Draft annotation; not medically reviewed."}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                    Labels are hidden. Reveal the answer after the class responds.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-teal">Presenter notes</p>
                <ul className="mt-1.5 space-y-1.5 text-[11.5px] leading-relaxed text-muted">
                  <li>Use the Labels button in the image toolbar to hide or show every label.</li>
                  <li>Hold the eye button or the H key to hide the overlay briefly for a quick check.</li>
                  <li>{imageOption?.structures.length ?? 0} draft labels are available on this image. All are unreviewed.</li>
                </ul>
              </>
            )}
          </div>
        </div>

        <div className="min-w-0">
          <AnnotatedXray
            key={`${image.imageId}-${target ? target.id : "labeled"}`}
            imageId={image.imageId}
            surface="learn"
            variant={target ? "quiz" : "full"}
            quizStructureId={target?.id ?? null}
            trackEvents={false}
            heightClass="h-[420px] sm:h-[560px] lg:h-[600px]"
          />
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            {imageOption?.sourceLabel}. Draft outlines and landmarks are unreviewed teaching aids, not a diagnosis.{" "}
            {image.sourceLabel ? `Source label: ${image.sourceLabel}.` : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
