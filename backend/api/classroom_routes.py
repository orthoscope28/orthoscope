"""Optional OrthoScope Classroom routes (/api/classrooms/*).

No accounts: teachers receive a one-time teacher key (sent as X-Classroom-Key
and stored only as a hash server-side). Students join with a six-digit code and
receive an anonymous handle plus participant token (X-Participant-Token, also
stored only as a hash). Responses never include tokens, hashes or IP addresses.
"""
from __future__ import annotations

from fastapi import APIRouter, Request

from backend.api.deps import services
from backend.schemas import (
    ClassroomAnswerCreate,
    ClassroomCreate,
    ClassroomJoinRequest,
    ClassroomLiveAction,
    ClassroomSettingsUpdate,
)

router = APIRouter(prefix="/api/classrooms")


@router.post("", status_code=201)
def create_classroom(body: ClassroomCreate, request: Request):
    return services(request).classrooms.create(body, request=request)


@router.post("/join")
def join_classroom(body: ClassroomJoinRequest, request: Request):
    return services(request).classrooms.join(body, request=request)


@router.get("/{classroom_id}/state")
def classroom_state(classroom_id: str, request: Request):
    return services(request).classrooms.state(classroom_id, request=request)


@router.post("/{classroom_id}/answers")
def classroom_answer(classroom_id: str, body: ClassroomAnswerCreate, request: Request):
    return services(request).classrooms.answer(classroom_id, body, request=request)


@router.get("/{classroom_id}/teacher")
def classroom_teacher_report(classroom_id: str, request: Request):
    return services(request).classrooms.teacher_report(classroom_id, request=request)


@router.post("/{classroom_id}/live")
def classroom_live(classroom_id: str, body: ClassroomLiveAction, request: Request):
    return services(request).classrooms.live_action(classroom_id, body.action, request=request)


@router.post("/{classroom_id}/settings")
def classroom_settings(classroom_id: str, body: ClassroomSettingsUpdate, request: Request):
    return services(request).classrooms.update_settings(classroom_id, body.leaderboard_enabled, request=request)


@router.delete("/{classroom_id}")
def delete_classroom(classroom_id: str, request: Request):
    return services(request).classrooms.delete_classroom(classroom_id, request=request)
