"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api";
import { encodeQr, qrSvgPath } from "@/lib/qr";
import { classroomLiveAction, deleteClassroom, getTeacherReport, setClassroomLeaderboard } from "@/lib/classroomApi";
import {
  CLASSROOM_KIND_SHORT,
  classroomReportCsv,
  classroomReportMarkdown,
  formatElapsed,
  formatJoinCode,
  formatPercent,
  type ClassroomReport,
  type SavedClassroomRecord,
} from "@/lib/classroom";

export interface TeacherRoomProps {
  record: SavedClassroomRecord;
  initialReport?: ClassroomReport | null;
  onBack: () => void;
  onAuthError: (message: string) => void;
  onSessionUpdate?: (record: SavedClassroomRecord) => void;
  onDeleted: (info: { id: string; title: string }) => void;
}

function statusBadge(report: ClassroomReport): { label: string; className: string; dot?: boolean } {
  if (report.classroom.closed) return { label: "Closed", className: "border-line bg-surface3 text-muted" };
  if (report.classroom.live_state === "live") return { label: "LIVE", className: "border-teal/40 bg-teal-soft text-teal", dot: true };
  if (report.classroom.live_state === "ended") return { label: "Live round ended", className: "border-line bg-surface2 text-muted" };
  return { label: "Open", className: "border-success/40 bg-success-soft text-success" };
}

function accuracyTone(pct: number | null): string {
  if (pct === null) return "bg-surface3 text-muted";
  if (pct < 70) return "bg-danger-soft text-danger";
  if (pct < 85) return "bg-warn-soft text-warn";
  return "bg-success-soft text-success";
}

export function TeacherRoom({ record, initialReport = null, onBack, onAuthError, onSessionUpdate, onDeleted }: TeacherRoomProps) {
  const [report, setReport] = useState<ClassroomReport | null>(initialReport);
  const [loading, setLoading] = useState(!initialReport);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [leaderboardChoice, setLeaderboardChoice] = useState<boolean | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [origin, setOrigin] = useState("");
  const copyTimer = useRef<number | null>(null);
  const onAuthErrorRef = useRef(onAuthError);
  const onSessionUpdateRef = useRef(onSessionUpdate);
  const onDeletedRef = useRef(onDeleted);
  onAuthErrorRef.current = onAuthError;
  onSessionUpdateRef.current = onSessionUpdate;
  onDeletedRef.current = onDeleted;

  useEffect(() => {
    setOrigin(window.location.origin);
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    };
  }, []);

  // Initial load + light polling so live activity and joins update while open.
  useEffect(() => {
    let cancelled = false;
    const load = async (silent: boolean) => {
      try {
        const next = await getTeacherReport(record.id, record.teacher_key);
        if (cancelled) return;
        setReport(next);
        setLoadError(null);
        setSyncNote(null);
        setLoading(false);
        onSessionUpdateRef.current?.({
          id: next.classroom.id,
          teacher_key: record.teacher_key,
          join_code: next.classroom.join_code,
          title: next.classroom.title,
        });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
          onAuthErrorRef.current(err.message);
          return;
        }
        const message = err instanceof ApiError ? err.message : "Could not refresh the classroom report.";
        if (silent) setSyncNote("Could not refresh just now. Showing the last report.");
        else setLoadError(message);
        setLoading(false);
      }
    };
    void load(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "hidden") void load(true);
    }, 3500);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [record.id, record.teacher_key]);

  const joinUrl = origin ? `${origin}/classroom?join=${record.join_code}` : "";
  const qr = useMemo(() => {
    if (!showQr || !joinUrl) return null;
    try {
      const matrix = encodeQr(joinUrl);
      return { path: qrSvgPath(matrix), size: matrix.length };
    } catch {
      return null;
    }
  }, [showQr, joinUrl]);

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setActionError("Could not copy automatically. Select the text and copy it manually.");
    }
  }

  async function runLiveAction(action: "start" | "end" | "close") {
    if (!report || busyAction) return;
    setActionError(null);
    setBusyAction(action);
    try {
      const next = await classroomLiveAction(record.id, record.teacher_key, action);
      setReport(next);
      setConfirmClose(false);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        onAuthErrorRef.current(err.message);
      } else {
        setActionError(err instanceof ApiError ? err.message : "Could not update the live competition. Please try again.");
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDelete() {
    if (!report || busyAction) return;
    setActionError(null);
    setBusyAction("delete");
    try {
      await deleteClassroom(record.id, record.teacher_key);
      onDeletedRef.current({ id: report.classroom.id, title: report.classroom.title });
    } catch (err) {
      setBusyAction(null);
      setConfirmDelete(false);
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        onAuthErrorRef.current(err.message);
      } else {
        setActionError(err instanceof ApiError ? err.message : "Could not delete the classroom. Please try again.");
      }
    }
  }

  async function toggleLeaderboard(nextEnabled: boolean) {
    if (!report || busyAction) return;
    setActionError(null);
    setBusyAction("leaderboard");
    setLeaderboardChoice(nextEnabled);
    try {
      const next = await setClassroomLeaderboard(record.id, record.teacher_key, nextEnabled);
      setReport(next);
      setLeaderboardChoice(null);
    } catch (err) {
      setLeaderboardChoice(null);
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        onAuthErrorRef.current(err.message);
      } else {
        setActionError(err instanceof ApiError ? err.message : "Could not change the leaderboard setting. Please try again.");
      }
    } finally {
      setBusyAction(null);
    }
  }

  function downloadReport(format: "csv" | "md") {
    if (!report) return;
    const text = format === "csv" ? classroomReportCsv(report) : classroomReportMarkdown(report);
    const extension = format === "csv" ? "csv" : "md";
    const filename = `orthoscope-classroom-${report.classroom.join_code}-report.${extension}`;
    const blob = new Blob([text], { type: format === "csv" ? "text/csv;charset=utf-8" : "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloadNote(`Downloaded ${filename}`);
  }

  if (!report) {
    return (
      <div className="mx-auto w-full max-w-[1080px] space-y-4" data-testid="teacher-room">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onBack} className="min-h-9">← Classroom home</Button>
        </div>
        <div className="rounded-xl border border-line bg-surface p-6 text-center shadow-sm">
          {loading ? (
            <p className="text-sm text-muted" role="status">Loading classroom…</p>
          ) : (
            <>
              <p role="alert" className="text-sm text-danger">{loadError ?? "Could not load this classroom."}</p>
              <Button variant="secondary" className="mt-3" onClick={onBack}>Back to classroom home</Button>
            </>
          )}
        </div>
      </div>
    );
  }

  const cls = report.classroom;
  const summary = report.summary;
  const badge = statusBadge(report);
  const isLive = cls.live_state === "live" && !cls.closed;
  const liveLocked = cls.live_state === "ended" || cls.closed;
  const leaderboardEntries = report.leaderboard;

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-4" data-testid="teacher-room">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onBack} className="min-h-9">
          ← Classroom home
        </Button>
        <span className="text-[11px] text-faint">Updates every few seconds while this page is open</span>
      </div>

      <header className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
          <div className="min-w-0">
            <p className="eyebrow mb-1.5">OrthoScope Classroom · teacher</p>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="min-w-0 break-words font-display text-[28px] font-semibold leading-tight tracking-tight text-ink sm:text-[34px]">
                {cls.title}
              </h1>
              <span className={clsx("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em]", badge.className)}>
                {badge.dot && <span aria-hidden="true" className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-teal" />}
                {badge.label}
              </span>
            </div>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">
              {cls.closed
                ? "This classroom is closed for students. Reports remain available to download below."
                : isLive
                  ? "Live competition is on. Students see the anonymous leaderboard if it is enabled."
                  : cls.live_state === "ended"
                    ? "The live round has ended. Class answers are locked so final standings stay final; individual practice and adaptive review stay open. Students still see final standings when the leaderboard is enabled."
                    : "Students can join with the code. Start a live competition whenever you are ready."}
            </p>
            <p className="mt-2 text-[12px] leading-relaxed text-faint">
              No student accounts, names, emails or IP addresses. Students use auto-generated handles such as “Calm Otter 42”.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {!cls.closed && !liveLocked && !isLive && (
                <Button
                  variant="primary"
                  className="min-h-10 px-4"
                  disabled={busyAction !== null}
                  onClick={() => void runLiveAction("start")}
                >
                  {busyAction === "start" ? "Starting…" : "Start live competition"}
                </Button>
              )}
              {!cls.closed && isLive && (
                <Button
                  variant="danger"
                  className="min-h-10 px-4"
                  disabled={busyAction !== null}
                  onClick={() => void runLiveAction("end")}
                >
                  {busyAction === "end" ? "Ending…" : "End live competition"}
                </Button>
              )}
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface2 px-3 text-[12.5px] text-ink">
                <input
                  type="checkbox"
                  checked={leaderboardChoice ?? cls.leaderboard_enabled}
                  disabled={busyAction !== null}
                  onChange={(event) => void toggleLeaderboard(event.target.checked)}
                  className="h-4 w-4 accent-[var(--teal)]"
                />
                Anonymous leaderboard visible to students
              </label>
            </div>
            {cls.live_state === "ended" && !cls.closed && (
              <p className="mt-2 text-[12px] text-faint">A live competition can run once per classroom. Class answers are locked after the live round ends; create a new classroom for another live round.</p>
            )}

            {!cls.closed && (
              <div className="mt-3">
                {!confirmClose ? (
                  <Button variant="ghost" size="sm" onClick={() => setConfirmClose(true)} disabled={busyAction !== null}>
                    Close classroom for students
                  </Button>
                ) : (
                  <div role="group" aria-label="Confirm closing classroom" className="flex flex-wrap items-center gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2">
                    <span className="text-[12.5px] text-ink">Close for students? They can no longer join or submit answers.</span>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busyAction !== null}
                      onClick={() => void runLiveAction("close")}
                    >
                      {busyAction === "close" ? "Closing…" : "Confirm close"}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmClose(false)} disabled={busyAction !== null}>
                      Cancel
                    </Button>
                  </div>
                )}
              </div>
            )}

            {actionError && (
              <p role="alert" className="mt-3 rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] text-danger">
                {actionError}
              </p>
            )}
            {syncNote && (
              <p role="status" className="mt-3 rounded-lg border border-warn/40 bg-warn-soft px-3 py-2 text-[12.5px] text-ink">
                {syncNote}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-line bg-canvas p-4 text-canvas-ink">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] opacity-70">Class code</p>
            <p className="mt-1 font-mono text-[36px] font-semibold leading-none tracking-[0.1em]" data-testid="class-join-code">
              {formatJoinCode(cls.join_code)}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void copyText(cls.join_code, "code")}
                className="inline-flex h-8 items-center rounded border border-canvas-ink/25 px-2.5 text-xs font-medium text-canvas-ink transition-colors hover:bg-canvas-ink/10"
              >
                {copied === "code" ? "Code copied" : "Copy code"}
              </button>
              {joinUrl && (
                <button
                  type="button"
                  onClick={() => void copyText(joinUrl, "link")}
                  className="inline-flex h-8 items-center rounded border border-canvas-ink/25 px-2.5 text-xs font-medium text-canvas-ink transition-colors hover:bg-canvas-ink/10"
                >
                  {copied === "link" ? "Link copied" : "Copy join link"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowQr((value) => !value)}
                aria-expanded={showQr}
                className="inline-flex h-8 items-center rounded border border-canvas-ink/25 px-2.5 text-xs font-medium text-canvas-ink transition-colors hover:bg-canvas-ink/10"
              >
                {showQr ? "Hide QR code" : "Show QR code"}
              </button>
            </div>
            {showQr && (
              <div className="mt-3 rounded-lg bg-white p-2">
                {qr ? (
                  <svg
                    viewBox={`0 0 ${qr.size} ${qr.size}`}
                    role="img"
                    aria-label={`QR code to join classroom ${cls.join_code}`}
                    className="mx-auto block h-auto w-full max-w-[170px]"
                    shapeRendering="crispEdges"
                  >
                    <rect width={qr.size} height={qr.size} fill="#ffffff" />
                    <path d={qr.path} fill="#111111" />
                  </svg>
                ) : (
                  <p className="text-xs text-muted">QR code unavailable. Use the join link instead.</p>
                )}
                <p className="mt-1 text-center text-[10px] text-neutral-600">Scan to join · {cls.join_code}</p>
              </div>
            )}
            {joinUrl && <p className="mt-3 break-all text-[11px] leading-relaxed opacity-70">{joinUrl}</p>}
            <p className="mt-2 text-[11px] leading-relaxed opacity-70">
              Give students the six-digit code. No account or personal details needed.
            </p>
          </div>
        </div>
      </header>

      <section aria-label="Class overview" className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Class overview</h2>
          <span className="text-[11px] text-faint">Class-mode answers only · practice and adaptive excluded · browser-scored, not proctored</span>
        </div>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-line bg-surface2/50 p-3">
            <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">Participants</dt>
            <dd className="tnum mt-1 text-[26px] font-semibold leading-none text-ink">{summary.participants}</dd>
            <dd className="mt-1.5 text-[11.5px] text-muted">{summary.participants_with_class_answers} answered in class</dd>
          </div>
          <div className="rounded-lg border border-line bg-surface2/50 p-3">
            <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">Completed all</dt>
            <dd className="tnum mt-1 text-[26px] font-semibold leading-none text-ink">
              {summary.participants_completed}<span className="text-[15px] font-medium text-muted">/{summary.participants}</span>
            </dd>
            <dd className="mt-1.5 text-[11.5px] text-muted">{formatPercent(summary.completion_rate_pct)} completion rate</dd>
          </div>
          <div className="rounded-lg border border-line bg-surface2/50 p-3">
            <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">Average completion</dt>
            <dd className="tnum mt-1 text-[26px] font-semibold leading-none text-ink">{formatPercent(summary.average_completion_pct)}</dd>
            <dd className="mt-1.5 text-[11.5px] text-muted">{summary.total_questions} questions assigned</dd>
          </div>
          <div className="rounded-lg border border-line bg-surface2/50 p-3">
            <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-faint">Class accuracy</dt>
            <dd className="tnum mt-1 text-[26px] font-semibold leading-none text-ink">{formatPercent(summary.class_accuracy_pct)}</dd>
            <dd className="mt-1.5 text-[11.5px] text-muted">{summary.class_correct} of {summary.class_attempts} class answers</dd>
          </div>
        </dl>
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted">
          {summary.live_submissions} live submission{summary.live_submissions === 1 ? "" : "s"} · {summary.practice_attempts} practice answer{summary.practice_attempts === 1 ? "" : "s"} · {summary.adaptive_attempts} adaptive review answer{summary.adaptive_attempts === 1 ? "" : "s"}
        </p>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-faint">
          Correctness is scored in each student&apos;s browser for low-stakes classroom feedback and is not proctored. Treat accuracy as formative rather than exam-grade.
        </p>
      </section>

      <section aria-label="Download classroom reports" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-sm">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">Classroom reports</h2>
          <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
            Download current participation, accuracy, completion and misconception statistics. Anonymous handles only.
          </p>
          {downloadNote && <p role="status" className="mt-1 text-[11.5px] text-teal">{downloadNote}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => downloadReport("csv")} className="min-h-9">Download CSV</Button>
          <Button variant="secondary" onClick={() => downloadReport("md")} className="min-h-9">Download Markdown</Button>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-label="Anonymous leaderboard" className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Anonymous leaderboard</h2>
            <span className={clsx("rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide", cls.leaderboard_enabled ? "bg-teal-soft text-teal" : "bg-surface3 text-muted")}>
              {cls.leaderboard_enabled ? "Visible to students" : "Hidden from students"}
            </span>
          </div>
          {leaderboardEntries.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line bg-surface2/50 px-3 py-5 text-center text-[12.5px] leading-relaxed text-muted">
              No participants yet. Share the six-digit class code; learners appear here as soon as they join.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-[26px_minmax(0,1fr)_auto_auto] gap-2 px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-faint">
                <span>#</span>
                <span>Learner</span>
                <span className="text-right">Correct</span>
                <span className="pl-1 text-right">Time</span>
              </div>
              <ol className="space-y-1.5">
                {leaderboardEntries.map((entry) => (
                  <li key={`${entry.rank}-${entry.handle}`} className="grid grid-cols-[26px_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-lg border border-line bg-surface2/40 px-2.5 py-2">
                    <span className="tnum text-center text-xs font-semibold text-ink">{entry.rank}</span>
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-ink">{entry.handle}</p>
                      <p className="tnum mt-0.5 text-[10.5px] text-faint">
                        {entry.answered}/{entry.total} answered · {formatPercent(entry.completion_pct)} complete
                        {((entry.practice_attempts ?? 0) > 0 || (entry.adaptive_attempts ?? 0) > 0) &&
                          ` · practice ${entry.practice_attempts ?? 0} · adaptive ${entry.adaptive_attempts ?? 0}`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="tnum text-[12.5px] font-semibold text-ink">{entry.correct}/{entry.total}</p>
                      <p className="text-[10px] text-faint">correct</p>
                    </div>
                    <div className="pl-1 text-right">
                      <p className="tnum text-[12.5px] font-medium text-ink">{formatElapsed(entry.elapsed_ms)}</p>
                      <p className="text-[10px] text-faint">time</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-[11px] leading-relaxed text-faint">Ranked by class answers correct, then total time. Practice and adaptive answers do not affect rank.</p>
            </>
          )}
        </section>

        <section aria-label="Commonly misunderstood concepts" className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">Commonly misunderstood concepts</h2>
            <span className="rounded-full bg-surface3 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
              Below {report.low_accuracy_threshold_pct}%
            </span>
          </div>
          {report.misunderstood_concepts.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line bg-surface2/50 px-3 py-5 text-center text-[12.5px] leading-relaxed text-muted">
              No concepts are below {report.low_accuracy_threshold_pct}% class accuracy yet. Concepts appear here as soon as answers arrive and accuracy falls under the threshold.
            </p>
          ) : (
            <ul className="space-y-2">
              {report.misunderstood_concepts.map((concept) => (
                <li key={concept.concept} className="rounded-lg border border-line bg-surface2/40 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 break-words text-[12.5px] font-medium text-ink">{concept.concept}</p>
                    <span className={clsx("tnum shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", accuracyTone(concept.accuracy_pct))}>
                      {formatPercent(concept.accuracy_pct)}
                    </span>
                  </div>
                  <p className="tnum mt-1 text-[11px] text-muted">{concept.correct} of {concept.attempts} class answer{concept.attempts === 1 ? "" : "s"} correct</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface3" aria-hidden="true">
                    <div className="h-full rounded-full bg-danger" style={{ width: `${Math.max(2, concept.accuracy_pct)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-label="Question accuracy" className="rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Question accuracy</h2>
          <span className="text-[11px] text-faint">{report.questions.length} assigned questions · class answers only</span>
        </div>
        {report.questions.length === 0 ? (
          <p className="text-[12.5px] text-muted">No questions assigned.</p>
        ) : (
          <ul className="divide-y divide-line">
            {report.questions.map((question) => (
              <li key={question.question_id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[12.5px] font-medium leading-snug text-ink">{question.concept}</p>
                  <p className="mt-0.5 truncate text-[11px] text-faint">
                    {CLASSROOM_KIND_SHORT[question.kind] ?? question.kind} · {question.activity_label}
                  </p>
                </div>
                <div className="w-[74px] shrink-0 text-right">
                  <p className="tnum text-[11.5px] text-muted">{question.attempts} answer{question.attempts === 1 ? "" : "s"}</p>
                </div>
                <span className={clsx("tnum w-[54px] shrink-0 rounded-full px-2 py-0.5 text-center text-[11px] font-semibold", accuracyTone(question.accuracy_pct))}>
                  {formatPercent(question.accuracy_pct)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="rounded-xl border border-line bg-surface p-4 shadow-sm">
        <summary className="cursor-pointer text-sm font-semibold text-ink">Teacher access &amp; saved classroom</summary>
        <div className="mt-3 space-y-3 text-[12.5px] leading-relaxed text-muted">
          <p>
            This browser remembers your classroom. To open it on another device, enter the classroom ID and teacher key on the classroom home page. Anyone with the teacher key can view reports and control the live round, so keep it private.
          </p>
          <dl className="grid gap-2 sm:grid-cols-2">
            <div className="min-w-0 rounded-lg border border-line bg-surface2/50 p-3">
              <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-faint">Classroom ID</dt>
              <dd className="mt-1 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all font-mono text-[12px] text-ink">{cls.id}</code>
                <Button variant="secondary" size="sm" onClick={() => void copyText(cls.id, "id")}>
                  {copied === "id" ? "Copied" : "Copy"}
                </Button>
              </dd>
            </div>
            <div className="min-w-0 rounded-lg border border-line bg-surface2/50 p-3">
              <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-faint">Teacher key</dt>
              <dd className="mt-1 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all font-mono text-[12px] text-ink">{record.teacher_key}</code>
                <Button variant="secondary" size="sm" onClick={() => void copyText(record.teacher_key, "key")}>
                  {copied === "key" ? "Copied" : "Copy"}
                </Button>
              </dd>
            </div>
          </dl>
          <p className="text-[11.5px] text-faint">
            Stored locally in this browser only. The server stores hashes of the teacher key and participant tokens, not the raw values.
          </p>
        </div>
      </details>

      <section aria-label="Delete classroom" className="rounded-xl border border-danger/25 bg-surface p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">Delete classroom and anonymous data</h2>
            <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-muted">
              Permanently removes this classroom, its six-digit join code and all anonymous participant seats, answers and report data. This cannot be undone. Students in the room are signed out on their next refresh.
            </p>
          </div>
          {!confirmDelete && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busyAction !== null}
              onClick={() => setConfirmDelete(true)}
              className="min-h-9 shrink-0 text-danger"
            >
              Delete classroom…
            </Button>
          )}
        </div>
        {confirmDelete && (
          <div role="group" aria-label="Confirm deleting classroom" className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2.5">
            <span className="text-[12.5px] text-ink">
              Delete “{cls.title}” and all anonymous data? This cannot be undone.
            </span>
            <Button
              variant="danger"
              size="sm"
              disabled={busyAction !== null}
              onClick={() => void handleDelete()}
            >
              {busyAction === "delete" ? "Deleting…" : "Confirm delete"}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)} disabled={busyAction !== null}>
              Cancel
            </Button>
          </div>
        )}
      </section>

      <p className="text-center text-[11px] leading-relaxed text-faint">
        OrthoScope Classroom is an optional teaching tool. Draft annotations and documented cases are not medically reviewed and are not medical advice.
      </p>
    </div>
  );
}
