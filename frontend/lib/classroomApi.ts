/** Client calls for /api/classrooms/*. Keys and tokens travel only in headers. */
import { apiFetch } from "./api";
import type {
  ClassroomActivityPayload,
  ClassroomAnswerResponse,
  ClassroomCreatedResponse,
  ClassroomJoinResponse,
  ClassroomQuestionPayload,
  ClassroomReport,
  ClassroomStudentState,
} from "./classroom";

function hostHeaders(key: string): Record<string, string> {
  return { "X-Classroom-Key": key };
}

function participantHeaders(token: string): Record<string, string> {
  return { "X-Participant-Token": token };
}

export function createClassroom(payload: {
  title: string;
  leaderboard_enabled: boolean;
  activities: ClassroomActivityPayload[];
  questions: ClassroomQuestionPayload[];
}): Promise<ClassroomCreatedResponse> {
  const { title, leaderboard_enabled, activities, questions } = payload;
  return apiFetch<ClassroomCreatedResponse>("/api/classrooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, leaderboard_enabled, activities, questions }),
  });
}

export function joinClassroom(joinCode: string): Promise<ClassroomJoinResponse> {
  return apiFetch<ClassroomJoinResponse>("/api/classrooms/join", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ join_code: joinCode }),
  });
}

export function getStudentState(classroomId: string, token: string): Promise<ClassroomStudentState> {
  return apiFetch<ClassroomStudentState>(`/api/classrooms/${encodeURIComponent(classroomId)}/state`, {
    headers: participantHeaders(token),
  });
}

export function submitClassroomAnswer(
  classroomId: string,
  token: string,
  body: { question_id: string; correct: boolean; elapsed_ms: number; mode: "class" | "practice" | "adaptive" },
): Promise<ClassroomAnswerResponse> {
  return apiFetch<ClassroomAnswerResponse>(`/api/classrooms/${encodeURIComponent(classroomId)}/answers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...participantHeaders(token) },
    body: JSON.stringify(body),
  });
}

export function getTeacherReport(classroomId: string, teacherKey: string): Promise<ClassroomReport> {
  return apiFetch<ClassroomReport>(`/api/classrooms/${encodeURIComponent(classroomId)}/teacher`, {
    headers: hostHeaders(teacherKey),
  });
}

export function setClassroomLeaderboard(classroomId: string, teacherKey: string, enabled: boolean): Promise<ClassroomReport> {
  return apiFetch<ClassroomReport>(`/api/classrooms/${encodeURIComponent(classroomId)}/settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...hostHeaders(teacherKey) },
    body: JSON.stringify({ leaderboard_enabled: enabled }),
  });
}

export function classroomLiveAction(
  classroomId: string,
  teacherKey: string,
  action: "start" | "end" | "close",
): Promise<ClassroomReport> {
  return apiFetch<ClassroomReport>(`/api/classrooms/${encodeURIComponent(classroomId)}/live`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...hostHeaders(teacherKey) },
    body: JSON.stringify({ action }),
  });
}

export function deleteClassroom(
  classroomId: string,
  teacherKey: string,
): Promise<{ deleted: boolean; classroom_id: string }> {
  return apiFetch<{ deleted: boolean; classroom_id: string }>(`/api/classrooms/${encodeURIComponent(classroomId)}`, {
    method: "DELETE",
    headers: hostHeaders(teacherKey),
  });
}
