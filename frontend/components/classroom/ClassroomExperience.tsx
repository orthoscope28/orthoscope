"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { clsx } from "clsx";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ApiError, isStaticEducation } from "@/lib/api";
import { getStudentState, getTeacherReport, joinClassroom } from "@/lib/classroomApi";
import { usePageView } from "@/lib/hooks";
import {
  formatJoinCode,
  type ClassroomCreatedResponse,
  type ClassroomReport,
  type ClassroomStudentState,
  type SavedClassroomRecord,
} from "@/lib/classroom";
import { CreateClassroomForm } from "./CreateClassroomForm";
import { StudentRoom } from "./StudentRoom";
import { TeacherRoom } from "./TeacherRoom";

const TEACHER_STORAGE_KEY = "orthoscope-classroom-teachers-v1";
const STUDENT_STORAGE_PREFIX = "orthoscope-classroom-student-v1:";

interface StudentSession {
  classroomId: string;
  token: string;
  joinCode: string;
  state: ClassroomStudentState;
}

interface StoredStudentSeat {
  classroomId: string;
  token: string;
}

function readTeachers(): SavedClassroomRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TEACHER_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedClassroomRecord =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as SavedClassroomRecord).id === "string" &&
          typeof (item as SavedClassroomRecord).teacher_key === "string" &&
          typeof (item as SavedClassroomRecord).join_code === "string" &&
          typeof (item as SavedClassroomRecord).title === "string",
      )
      .map((item) => ({
        id: item.id,
        teacher_key: item.teacher_key,
        join_code: item.join_code,
        title: item.title,
      }));
  } catch {
    return [];
  }
}

function persistTeachers(list: SavedClassroomRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TEACHER_STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: the classroom stays usable in this tab */
  }
}

function readStudentSeat(joinCode: string): StoredStudentSeat | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${STUDENT_STORAGE_PREFIX}${joinCode}`);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const seat = parsed as StoredStudentSeat;
    if (typeof seat.classroomId !== "string" || typeof seat.token !== "string") return null;
    return { classroomId: seat.classroomId, token: seat.token };
  } catch {
    return null;
  }
}

function persistStudentSeat(joinCode: string, seat: StoredStudentSeat) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${STUDENT_STORAGE_PREFIX}${joinCode}`, JSON.stringify(seat));
  } catch {
    /* storage unavailable: joining still works for this page view */
  }
}

function clearStudentSeat(joinCode: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${STUDENT_STORAGE_PREFIX}${joinCode}`);
  } catch {
    /* ignore */
  }
}

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  return fallback;
}

export function ClassroomExperience() {
  usePageView("educators");
  const searchParams = useSearchParams();
  const rawJoinParam = searchParams.get("join") ?? "";
  const joinParam = rawJoinParam.replace(/\D/g, "").slice(0, 6);
  const roleParam = searchParams.get("role") ?? "";

  const [booting, setBooting] = useState(true);
  const [floatView, setFloatView] = useState<"home" | "create">("home");
  const [teachers, setTeachers] = useState<SavedClassroomRecord[]>([]);
  const [activeTeacher, setActiveTeacher] = useState<{ record: SavedClassroomRecord; report: ClassroomReport | null } | null>(null);
  const [studentSession, setStudentSession] = useState<StudentSession | null>(null);
  const [joinCode, setJoinCode] = useState(joinParam);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinBusy, setJoinBusy] = useState(false);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [homeNotice, setHomeNotice] = useState<string | null>(null);
  const [resumeOpen, setResumeOpen] = useState(false);
  const [resumeId, setResumeId] = useState("");
  const [resumeKey, setResumeKey] = useState("");
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [resumeBusy, setResumeBusy] = useState(false);

  // Load saved classrooms and resume a student seat from a join link or saved browser seat.
  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      const saved = readTeachers();
      if (cancelled) return;
      setTeachers(saved);
      if (joinParam.length === 6) {
        const seat = readStudentSeat(joinParam);
        if (seat) {
          try {
            const state = await getStudentState(seat.classroomId, seat.token);
            if (cancelled) return;
            setStudentSession({ classroomId: seat.classroomId, token: seat.token, joinCode: joinParam, state });
            setBooting(false);
            return;
          } catch (err) {
            if (cancelled) return;
            if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
              clearStudentSeat(joinParam);
              setJoinError("Your previous seat expired. Enter the class code to join again.");
            } else {
              setJoinError(errorMessage(err, "Could not reach the classroom service. Check your connection and try again."));
            }
          }
        }
      }
      if (roleParam === "teacher" && saved.length === 0) setFloatView("create");
      setBooting(false);
    };
    void boot();
    return () => {
      cancelled = true;
    };
  }, [joinParam, roleParam]);

  function saveTeacherList(next: SavedClassroomRecord[]) {
    persistTeachers(next);
    setTeachers(next);
  }

  async function handleJoinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (joinBusy) return;
    setJoinError(null);
    setHomeNotice(null);
    if (joinCode.length !== 6) {
      setJoinError("Enter the six-digit class code.");
      return;
    }
    setJoinBusy(true);
    try {
      // Reuse this browser's anonymous seat when it is still valid.
      const seat = readStudentSeat(joinCode);
      if (seat) {
        try {
          const state = await getStudentState(seat.classroomId, seat.token);
          setStudentSession({ classroomId: seat.classroomId, token: seat.token, joinCode, state });
          return;
        } catch (err) {
          if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
            clearStudentSeat(joinCode);
          } else {
            setJoinError(errorMessage(err, "Could not reach the classroom service. Check your connection and try again."));
            return;
          }
        }
      }
      const joined = await joinClassroom(joinCode);
      const session: StudentSession = {
        classroomId: joined.state.classroom.id,
        token: joined.participant_token,
        joinCode,
        state: joined.state,
      };
      persistStudentSeat(joinCode, { classroomId: session.classroomId, token: session.token });
      setStudentSession(session);
    } catch (err) {
      setJoinError(errorMessage(err, "Could not join the classroom. Check the code and try again."));
    } finally {
      setJoinBusy(false);
    }
  }

  function handleStudentLeave(info?: { message?: string; fresh?: boolean }) {
    if (studentSession) {
      if (info?.message) {
        clearStudentSeat(studentSession.joinCode);
        setJoinError(info.message);
      }
      if (info?.fresh) {
        clearStudentSeat(studentSession.joinCode);
        setJoinError(null);
        setHomeNotice("Student seat cleared on this device. Join again with the class code to get a new anonymous handle.");
      }
      setJoinCode(studentSession.joinCode);
    }
    setStudentSession(null);
    setFloatView("home");
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function handleClassroomCreated(result: ClassroomCreatedResponse) {
    const record: SavedClassroomRecord = {
      id: result.classroom.id,
      teacher_key: result.teacher_key,
      join_code: result.classroom.join_code,
      title: result.classroom.title,
    };
    const next = [record, ...teachers.filter((item) => item.id !== record.id)];
    saveTeacherList(next);
    setActiveTeacher({ record, report: result.report });
    setHomeError(null);
    setHomeNotice(null);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function openTeacherClassroom(record: SavedClassroomRecord) {
    setHomeError(null);
    setHomeNotice(null);
    setActiveTeacher({ record, report: null });
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function handleTeacherAuthError(recordId: string, message: string) {
    const next = teachers.filter((item) => item.id !== recordId);
    saveTeacherList(next);
    setActiveTeacher(null);
    setFloatView("home");
    setHomeNotice(null);
    setHomeError(message);
  }

  function handleClassroomDeleted(info: { id: string; title: string }) {
    saveTeacherList(teachers.filter((item) => item.id !== info.id));
    setActiveTeacher(null);
    setFloatView("home");
    setHomeError(null);
    setHomeNotice(`Deleted “${info.title}”. Its join code, participant seats and all anonymous answer data were removed.`);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function handleTeacherSessionUpdate(updated: SavedClassroomRecord) {
    setTeachers((prev) => {
      const existing = prev.find((item) => item.id === updated.id);
      if (existing && existing.join_code === updated.join_code && existing.title === updated.title) return prev;
      const next = existing
        ? prev.map((item) =>
            item.id === updated.id ? { ...item, join_code: updated.join_code, title: updated.title } : item,
          )
        : [updated, ...prev];
      persistTeachers(next);
      return next;
    });
    setActiveTeacher((prev) => {
      if (!prev || prev.record.id !== updated.id) return prev;
      if (prev.record.join_code === updated.join_code && prev.record.title === updated.title) return prev;
      return { ...prev, record: { ...prev.record, join_code: updated.join_code, title: updated.title } };
    });
  }

  function removeSavedClassroom(id: string) {
    saveTeacherList(teachers.filter((item) => item.id !== id));
  }

  async function handleResumeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (resumeBusy) return;
    setResumeError(null);
    const id = resumeId.trim();
    const key = resumeKey.trim();
    if (!id || !key) {
      setResumeError("Enter both the classroom ID and the teacher key.");
      return;
    }
    setResumeBusy(true);
    try {
      const report = await getTeacherReport(id, key);
      const record: SavedClassroomRecord = {
        id: report.classroom.id,
        teacher_key: key,
        join_code: report.classroom.join_code,
        title: report.classroom.title,
      };
      const next = [record, ...teachers.filter((item) => item.id !== record.id)];
      saveTeacherList(next);
      setActiveTeacher({ record, report });
      setResumeId("");
      setResumeKey("");
      setResumeError(null);
      setResumeOpen(false);
      setHomeError(null);
      setHomeNotice(null);
      window.scrollTo({ top: 0, behavior: "auto" });
    } catch (err) {
      setResumeError(errorMessage(err, "Could not open that classroom. Check the ID and teacher key."));
    } finally {
      setResumeBusy(false);
    }
  }

  if (studentSession) {
    return (
      <StudentRoom
        key={`${studentSession.classroomId}:${studentSession.token}`}
        classroomId={studentSession.classroomId}
        token={studentSession.token}
        initialState={studentSession.state}
        onLeave={handleStudentLeave}
      />
    );
  }

  if (activeTeacher) {
    return (
      <TeacherRoom
        key={activeTeacher.record.id}
        record={activeTeacher.record}
        initialReport={activeTeacher.report}
        onBack={() => {
          setActiveTeacher(null);
          setFloatView("home");
          window.scrollTo({ top: 0, behavior: "auto" });
        }}
        onAuthError={(message) => handleTeacherAuthError(activeTeacher.record.id, message)}
        onSessionUpdate={handleTeacherSessionUpdate}
        onDeleted={handleClassroomDeleted}
      />
    );
  }

  const teacherFocusedCreate = roleParam === "teacher" && floatView === "create";

  if (booting) {
    return (
      <div className="mx-auto w-full max-w-[1080px]">
        <div className="rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
          <p role="status" className="text-sm text-muted">Loading OrthoScope Classroom…</p>
        </div>
      </div>
    );
  }

  if (isStaticEducation()) {
    return (
      <div className="mx-auto w-full max-w-[1080px]">
        <div className="rounded-xl border border-line bg-surface p-6 shadow-sm">
          <h1 className="font-display text-[28px] font-semibold text-ink">OrthoScope Classroom</h1>
          <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-muted">
            Live classrooms need the hosted OrthoScope app and its classroom service. This offline education edition keeps the lesson pathways, assignment builder and printable materials on the Educators page.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5" data-testid="classroom-home">
      <header className="border-b border-line pb-4">
        <p className="eyebrow mb-2">Educators · optional</p>
        <h1 className="font-display text-[32px] font-semibold leading-[1.08] tracking-tight text-ink sm:text-[40px]">
          OrthoScope Classroom
        </h1>
        <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-muted">
          Run a live or self-paced class with existing quizzes, anatomical identification exercises and clinical cases. Teachers get participation, accuracy and misconception reports. Students join with a six-digit code—no account or personal details. Class answers are scored in the browser for low-stakes feedback and are not proctored.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-muted">
          {["Six-digit join code", "Anonymous handles", "Live leaderboard and practice modes", "Adaptive review of missed questions"].map((item) => (
            <span key={item} className="rounded-full border border-line bg-surface px-2.5 py-1">{item}</span>
          ))}
        </div>
      </header>

      {homeNotice && (
        <p role="status" data-testid="classroom-home-notice" className="rounded-lg border border-teal/40 bg-teal-soft px-3 py-2.5 text-[13px] text-ink">
          {homeNotice}
        </p>
      )}
      {homeError && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-2.5 text-[13px] text-danger">
          {homeError}
        </p>
      )}

      <div className={clsx("grid gap-4", !teacherFocusedCreate && "lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]")}>
        <section
          aria-labelledby="join-classroom-heading"
          className={clsx("h-fit rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5", teacherFocusedCreate && "hidden")}
        >
          <p className="eyebrow mb-1.5">Students</p>
          <h2 id="join-classroom-heading" className="font-display text-[26px] font-semibold leading-tight tracking-tight text-ink">
            Join with a class code
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            Enter the six-digit code from your teacher. You will get an anonymous handle such as “Calm Otter 42”. No account, real name, email address or phone number is needed.
          </p>
          <form onSubmit={(event) => void handleJoinSubmit(event)} className="mt-4 space-y-3" noValidate>
            <div>
              <label htmlFor="classroom-join-code" className="mb-1 block text-[13px] font-medium text-ink">
                Six-digit class code
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="classroom-join-code"
                  name="join_code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  enterKeyHint="go"
                  placeholder="123 456"
                  maxLength={7}
                  value={formatJoinCode(joinCode)}
                  onChange={(event) => setJoinCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  aria-invalid={joinError ? true : undefined}
                  aria-describedby="classroom-join-hint"
                  className="h-11 w-full rounded-lg border border-line-strong bg-bg px-3 font-mono text-[20px] font-semibold tracking-[0.18em] text-ink outline-none placeholder:text-faint focus:border-teal focus:ring-2 focus:ring-teal/20 sm:flex-1"
                />
                <Button
                  type="submit"
                  variant="primary"
                  disabled={joinBusy || joinCode.length !== 6}
                  className="min-h-11 px-4 text-[13.5px] sm:w-auto"
                >
                  {joinBusy ? "Joining…" : "Join classroom"}
                </Button>
              </div>
              <p id="classroom-join-hint" className="mt-1.5 text-[11.5px] leading-relaxed text-faint">
                Your teacher shares the code or a join link. If you are already in this classroom on this device, you return with the same anonymous handle.
              </p>
            </div>
            {joinError && (
              <p role="alert" className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] text-danger">
                {joinError}
              </p>
            )}
          </form>

          <div className="mt-4 flex items-start gap-2 rounded-lg border border-line bg-surface2/50 px-3 py-2.5 text-[11.5px] leading-relaxed text-muted">
            <ShieldCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-teal" />
            <p>No sign-in. Practice and adaptive answers stay out of class stats and the leaderboard. The leaderboard is anonymous and can be turned off by your teacher. On a shared device, use Switch student inside the room to clear the seat.</p>
          </div>
        </section>

        <section
          aria-labelledby="teacher-classroom-heading"
          className={floatView === "create" ? "min-w-0" : "rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5"}
        >
          {floatView === "create" ? (
            <CreateClassroomForm onCreated={handleClassroomCreated} onCancel={() => setFloatView("home")} />
          ) : (
            <>
              <p className="eyebrow mb-1.5">Teachers</p>
              <h2 id="teacher-classroom-heading" className="font-display text-[26px] font-semibold leading-tight tracking-tight text-ink">
                Run a classroom
              </h2>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                Create a classroom with a six-digit join code. Assign lesson quizzes, anatomical identification exercises and clinical cases, run a live competition, and download reports. No teacher account is needed.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="primary" className="min-h-10 px-4" onClick={() => { setFloatView("create"); setHomeError(null); }}>
                  Create a classroom
                </Button>
                <Button variant="secondary" className="min-h-10 px-4" onClick={() => setResumeOpen((open) => !open)} aria-expanded={resumeOpen}>
                  Open with ID and key
                </Button>
              </div>

              {resumeOpen && (
                <form onSubmit={(event) => void handleResumeSubmit(event)} className="mt-3 space-y-2.5 rounded-lg border border-line bg-surface2/50 p-3" noValidate>
                  <p className="text-[12px] leading-relaxed text-muted">
                    Use the classroom ID and private teacher key saved when you created the classroom on another device.
                  </p>
                  <div>
                    <label htmlFor="resume-classroom-id" className="mb-1 block text-[12px] font-medium text-ink">Classroom ID</label>
                    <input
                      id="resume-classroom-id"
                      type="text"
                      value={resumeId}
                      onChange={(event) => setResumeId(event.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      className="h-10 w-full rounded-lg border border-line-strong bg-bg px-3 font-mono text-[13px] text-ink outline-none focus:border-teal focus:ring-2 focus:ring-teal/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="resume-teacher-key" className="mb-1 block text-[12px] font-medium text-ink">Teacher key</label>
                    <input
                      id="resume-teacher-key"
                      type="password"
                      value={resumeKey}
                      onChange={(event) => setResumeKey(event.target.value)}
                      autoComplete="off"
                      className="h-10 w-full rounded-lg border border-line-strong bg-bg px-3 font-mono text-[13px] text-ink outline-none focus:border-teal focus:ring-2 focus:ring-teal/20"
                    />
                  </div>
                  {resumeError && (
                    <p role="alert" className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-[12.5px] text-danger">
                      {resumeError}
                    </p>
                  )}
                  <Button type="submit" variant="primary" disabled={resumeBusy} className="min-h-10 px-4">
                    {resumeBusy ? "Checking…" : "Open classroom"}
                  </Button>
                </form>
              )}

              <div className="mt-5 border-t border-line pt-4">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h3 className="text-[13px] font-semibold text-ink">Saved on this browser</h3>
                  {teachers.length > 0 && <span className="tnum text-[11px] text-faint">{teachers.length} classroom{teachers.length === 1 ? "" : "s"}</span>}
                </div>
                {teachers.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-line bg-surface2/40 px-3 py-4 text-center text-[12px] leading-relaxed text-muted">
                    No saved classrooms yet. Create one, or open one with its classroom ID and teacher key.
                  </p>
                ) : (
                  <ul className="max-h-[260px] space-y-1.5 overflow-y-auto">
                    {teachers.map((record) => (
                      <li key={record.id} className="flex items-center gap-2 rounded-lg border border-line bg-surface2/40 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-ink">{record.title}</p>
                          <p className="tnum mt-0.5 text-[11px] text-muted">
                            Code {formatJoinCode(record.join_code)} · ID <span className="font-mono">{record.id}</span>
                          </p>
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => openTeacherClassroom(record)} className="min-h-8 shrink-0">
                          Open
                        </Button>
                        <button
                          type="button"
                          onClick={() => removeSavedClassroom(record.id)}
                          aria-label={`Remove ${record.title} from this browser`}
                          title="Remove from this browser only"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-[11px] leading-relaxed text-faint">
                  Saved only in this browser. Use the classroom ID and teacher key to open a classroom on another device. Removing a saved classroom from this browser does not delete it on the server; open the classroom to delete it and its anonymous data.
                </p>
              </div>
            </>
          )}
        </section>
      </div>

      <section aria-labelledby="classroom-privacy-heading" className="rounded-xl border border-line bg-surface2/50 p-4">
        <h2 id="classroom-privacy-heading" className="text-[13px] font-semibold text-ink">Student privacy by design</h2>
        <ul className="mt-2 grid gap-1.5 pl-4 text-[12px] leading-relaxed text-muted marker:text-teal sm:grid-cols-2">
          <li>No student accounts and no names, email addresses, phone numbers or IP addresses are collected.</li>
          <li>Each student gets an auto-generated anonymous handle; the optional leaderboard shows handles only.</li>
          <li>Teacher keys and student tokens are stored as hashes on the server; raw values stay with the teacher or student browser.</li>
          <li>Practice and adaptive answers never count toward class completion, accuracy or the leaderboard.</li>
          <li>Class answers are scored in each student&apos;s browser for low-stakes feedback and are not proctored; use accuracy as formative guidance.</li>
          <li>Teachers can delete a classroom and its anonymous data at any time. Closed classrooms are removed automatically after 30 days by default.</li>
        </ul>
      </section>
    </div>
  );
}
