"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, Download, ExternalLink, Printer, QrCode } from "lucide-react";
import clsx from "clsx";
import { LESSON_CATALOG, type CatalogLessonId } from "@/lib/lessons.data";
import { PATHWAYS } from "@/lib/pathways";
import {
  CASE_OPTIONS,
  MAX_QR_BYTES,
  MAX_TITLE_LENGTH,
  REFERENCE_IMAGE_OPTIONS,
  assignmentImages,
  assignmentMinutes,
  assignmentPath,
  assignmentUrl,
  makeAssignment,
  type AssignmentSpec,
} from "@/lib/assignments";
import { encodeQr, qrSvgPath } from "@/lib/qr";

const LESSON_BY_ID = new Map(LESSON_CATALOG.map((l) => [l.id, l]));
const PATHWAY_BY_LESSON = new Map<string, string>();
for (const p of PATHWAYS) {
  for (const id of p.lessonIds) {
    if (!PATHWAY_BY_LESSON.has(id)) PATHWAY_BY_LESSON.set(id, p.shortTitle);
  }
}

export default function AssignmentBuilder() {
  const [title, setTitle] = useState("OrthoScope imaging activity");
  const [lessonIds, setLessonIds] = useState<CatalogLessonId[]>(["mri_basics", "xray_basics"]);
  const [imageIds, setImageIds] = useState<string[]>(["chest-pa", "knee-ap"]);
  const [caseIds, setCaseIds] = useState<string[]>([]);
  const [answerKey, setAnswerKey] = useState(false);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<"link" | "code" | null>(null);
  const [imageSearch, setImageSearch] = useState("");
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const spec: AssignmentSpec = useMemo(
    () => makeAssignment({ title, lessonIds, imageIds, caseIds, answerKey }),
    [title, lessonIds, imageIds, caseIds, answerKey],
  );
  const path = useMemo(() => assignmentPath(spec), [spec]);
  const url = origin ? assignmentUrl(origin, spec) : path;
  const bytes = useMemo(() => new TextEncoder().encode(url).length, [url]);
  const minutes = assignmentMinutes(spec);
  const images = useMemo(() => assignmentImages(spec), [spec]);

  const qr = useMemo(() => {
    if (!origin) return null;
    if (bytes > MAX_QR_BYTES) return null;
    try {
      return encodeQr(url);
    } catch {
      return null;
    }
  }, [origin, url, bytes]);

  const toggleLesson = (id: CatalogLessonId) => {
    setLessonIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].sort((a, b) => (LESSON_BY_ID.get(a)?.order ?? 0) - (LESSON_BY_ID.get(b)?.order ?? 0))));
  };
  const toggleImage = (id: string) => {
    setImageIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const toggleCase = (id: string) => {
    setCaseIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const copy = async (text: string, kind: "link" | "code") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  };

  const downloadSvg = () => {
    if (!qr) return;
    const size = qr.length;
    const quiet = 4;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-quiet} ${-quiet} ${size + quiet * 2} ${size + quiet * 2}" width="512" height="512" role="img" aria-label="QR code for the OrthoScope activity link"><rect x="${-quiet}" y="${-quiet}" width="${size + quiet * 2}" height="${size + quiet * 2}" fill="#fff"/><path d="${qrSvgPath(qr)}" fill="#0b1f24"/></svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = "orthoscope-activity-qr.svg";
    a.click();
    URL.revokeObjectURL(href);
  };

  const filteredImages = useMemo(() => {
    const q = imageSearch.trim().toLowerCase();
    if (!q) return REFERENCE_IMAGE_OPTIONS;
    return REFERENCE_IMAGE_OPTIONS.filter((img) => `${img.label} ${img.region} ${img.modality}`.toLowerCase().includes(q));
  }, [imageSearch]);

  const modalityCount = lessonIds.length;
  const hasSelection = modalityCount > 0 || imageIds.length > 0 || caseIds.length > 0;

  return (
    <section id="assignment-builder" aria-labelledby="assignment-builder-title" className="scroll-mt-4 rounded-lg border border-line bg-surface">
      <div className="border-b border-line px-4 py-3.5 sm:px-5">
        <p className="eyebrow">Assignment builder · no student accounts</p>
        <h2 id="assignment-builder-title" className="mt-1 font-display text-[22px] font-semibold leading-snug text-ink">
          Build a lesson collection, share it, print it
        </h2>
        <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-muted">
          Pick lessons and imaging examples. OrthoScope creates a link and QR code that open a self-contained activity page with
          the knowledge-check questions and an optional instructor answer key. Everything is encoded in the link itself; no
          student names, emails or responses are collected or sent to a server.
        </p>
      </div>

      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 divide-y divide-line">
          <div className="px-4 py-4 sm:px-5">
            <label htmlFor="assignment-title" className="block text-[12px] font-semibold text-ink">
              Assignment title
            </label>
            <input
              id="assignment-title"
              type="text"
              value={title}
              maxLength={MAX_TITLE_LENGTH}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 h-10 w-full max-w-xl rounded border border-line bg-bg px-3 text-[13px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            />
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[12.5px] text-ink">
                <input
                  type="checkbox"
                  checked={answerKey}
                  onChange={(e) => setAnswerKey(e.target.checked)}
                  className="h-4 w-4 accent-[var(--teal)]"
                />
                Include instructor answer key (hidden until revealed on screen)
              </label>
            </div>
          </div>

          <div className="px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-[17px] font-semibold text-ink">1. Lessons</h3>
              <span className="text-[11.5px] text-muted">
                {lessonIds.length} selected · about {minutes} min
                {lessonIds.length > 0 ? ` · ${modalityCount === 1 ? "1 quiz" : `${modalityCount} quizzes`}` : ""}
              </span>
            </div>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              {LESSON_CATALOG.map((lesson) => {
                const checked = lessonIds.includes(lesson.id);
                return (
                  <label
                    key={lesson.id}
                    className={clsx(
                      "flex min-h-11 cursor-pointer items-center gap-2.5 rounded border px-2.5 py-2 text-[12px] leading-snug transition-colors",
                      checked ? "border-teal/70 bg-teal-soft/50 text-ink" : "border-line bg-bg text-ink hover:bg-surface2/60",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleLesson(lesson.id)}
                      className="h-4 w-4 shrink-0 accent-[var(--teal)]"
                    />
                    <span className="w-5 shrink-0 font-mono text-[10px] text-faint">{String(lesson.order).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1">{lesson.shortTitle}</span>
                    <span className="hidden shrink-0 font-mono text-[9.5px] uppercase tracking-[0.06em] text-faint sm:inline">
                      {PATHWAY_BY_LESSON.get(lesson.id) ?? lesson.level}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-[17px] font-semibold text-ink">2. Imaging examples</h3>
              <span className="text-[11.5px] text-muted">{imageIds.length + caseIds.length} selected</span>
            </div>
            <label htmlFor="assignment-image-search" className="mt-2.5 block text-[11.5px] font-medium text-muted">
              Search reference images
            </label>
            <input
              id="assignment-image-search"
              type="search"
              value={imageSearch}
              onChange={(e) => setImageSearch(e.target.value)}
              placeholder="e.g. hand, spine, MRI, CT"
              className="mt-1 h-9 w-full max-w-md rounded border border-line bg-bg px-3 text-[12.5px] text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
            />
            <div className="mt-2.5 grid max-h-[280px] gap-1.5 overflow-y-auto rounded border border-line bg-bg p-2 sm:grid-cols-2">
              {filteredImages.map((img) => {
                const checked = imageIds.includes(img.id);
                return (
                  <label
                    key={img.id}
                    className={clsx(
                      "flex min-h-10 cursor-pointer items-start gap-2 rounded px-2 py-1.5 text-[11.5px] leading-snug",
                      checked ? "bg-teal-soft/70 text-ink" : "text-ink hover:bg-surface2",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleImage(img.id)}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--teal)]"
                    />
                    <span className="min-w-0 flex-1">
                      {img.label}
                      <span className="block font-mono text-[9.5px] uppercase tracking-[0.06em] text-faint">
                        {img.region} · {img.modality}
                      </span>
                    </span>
                  </label>
                );
              })}
              {filteredImages.length === 0 ? <p className="p-2 text-[12px] text-muted">No reference images match that search.</p> : null}
            </div>

            <details className="mt-3 rounded border border-line bg-bg">
              <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[12px] font-medium text-ink">
                <span>Add documented pathology cases ({caseIds.length} selected)</span>
                <span className="font-mono text-[10px] text-faint">{caseIds.length}/{CASE_OPTIONS.length}</span>
              </summary>
              <div className="grid max-h-[240px] gap-1.5 overflow-y-auto border-t border-line p-2 sm:grid-cols-2">
                {CASE_OPTIONS.map((c) => {
                  const checked = caseIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className={clsx(
                        "flex min-h-10 cursor-pointer items-start gap-2 rounded px-2 py-1.5 text-[11.5px] leading-snug",
                        checked ? "bg-teal-soft/70 text-ink" : "text-ink hover:bg-surface2",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCase(c.id)}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--teal)]"
                      />
                      <span className="min-w-0 flex-1">
                        {c.label}
                        <span className="block font-mono text-[9.5px] uppercase tracking-[0.06em] text-faint">{c.region} · documented example, not medically reviewed</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </details>
          </div>
        </div>

        <aside className="border-t border-line bg-bg/50 px-4 py-4 sm:px-5 lg:border-l lg:border-t-0">
          <h3 className="font-display text-[17px] font-semibold text-ink">3. Share and print</h3>
          {hasSelection ? (
            <>
              <dl className="mt-2.5 grid grid-cols-2 gap-2 text-[11.5px]">
                <div className="rounded border border-line bg-surface px-2.5 py-2">
                  <dt className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">Lessons</dt>
                  <dd className="mt-0.5 font-semibold text-ink">{lessonIds.length}</dd>
                </div>
                <div className="rounded border border-line bg-surface px-2.5 py-2">
                  <dt className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">Images</dt>
                  <dd className="mt-0.5 font-semibold text-ink">{images.length}</dd>
                </div>
                <div className="rounded border border-line bg-surface px-2.5 py-2">
                  <dt className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">Time</dt>
                  <dd className="mt-0.5 font-semibold text-ink">about {minutes} min</dd>
                </div>
                <div className="rounded border border-line bg-surface px-2.5 py-2">
                  <dt className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">Answer key</dt>
                  <dd className="mt-0.5 font-semibold text-ink">{answerKey ? "Included" : "Not included"}</dd>
                </div>
              </dl>

              <label htmlFor="assignment-link" className="mt-3 block text-[11.5px] font-medium text-muted">
                Share link
              </label>
              <textarea
                id="assignment-link"
                readOnly
                value={url}
                rows={3}
                onFocus={(e) => e.currentTarget.select()}
                className="mt-1 w-full resize-none rounded border border-line bg-surface px-2.5 py-2 font-mono text-[10.5px] leading-relaxed text-ink"
              />
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => copy(url, "link")}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded border border-line bg-surface px-2.5 text-[12px] font-medium text-ink hover:border-line-strong"
                >
                  {copied === "link" ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
                  {copied === "link" ? "Copied" : "Copy link"}
                </button>
                <Link
                  href={`${path}&print=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded border border-line bg-surface px-2.5 text-[12px] font-medium text-ink hover:border-line-strong"
                >
                  <Printer size={13} aria-hidden /> Printable page
                </Link>
              </div>
              <Link
                href={path}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded bg-ink px-3 text-[12.5px] font-semibold text-bg hover:opacity-90"
              >
                Open activity page <ExternalLink size={13} aria-hidden />
              </Link>

              <div className="mt-4 rounded border border-line bg-surface p-3">
                {qr ? (
                  <>
                    <div className="flex items-center gap-2">
                      <QrCode size={14} className="text-teal" aria-hidden />
                      <p className="text-[12px] font-semibold text-ink">QR code</p>
                    </div>
                    <div className="mt-2 flex justify-center rounded bg-white p-2">
                      <svg
                        viewBox={`-4 -4 ${qr.length + 8} ${qr.length + 8}`}
                        className="h-auto w-full max-w-[210px]"
                        role="img"
                        aria-label={`QR code for ${title}`}
                        shapeRendering="crispEdges"
                      >
                        <rect x={-4} y={-4} width={qr.length + 8} height={qr.length + 8} fill="#ffffff" />
                        <path d={qrSvgPath(qr)} fill="#0b1f24" />
                      </svg>
                    </div>
                    <button
                      type="button"
                      onClick={downloadSvg}
                      className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded border border-line bg-bg px-2.5 text-[11.5px] font-medium text-ink hover:border-line-strong"
                    >
                      <Download size={12} aria-hidden /> Download QR as SVG
                    </button>
                    <p className="mt-1.5 text-center text-[10.5px] leading-relaxed text-faint">
                      Scans to the activity link. Generated in this browser; the link is not sent to a QR service.
                    </p>
                  </>
                ) : (
                  <p className="text-[11.5px] leading-relaxed text-muted">
                    {bytes > MAX_QR_BYTES
                      ? `This link is ${bytes} bytes. A QR code is available when the link is ${MAX_QR_BYTES} bytes or shorter: remove an image, a lesson or shorten the title, or share the link by messenger or email.`
                      : "The QR code will appear after the page loads in your browser."}
                  </p>
                )}
              </div>
              <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
                Links hold only lesson numbers, public image identifiers, a short title and an answer-key flag. Do not put student
                names or other personal information in the title. Link length: {bytes} bytes.
              </p>
            </>
          ) : (
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
              Select at least one lesson, image or case to create a sharing link, QR code and printable activity.
            </p>
          )}
        </aside>
      </div>
    </section>
  );
}
