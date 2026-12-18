"""VISIT-CREATE/MANAGE와 JOIN-TOKEN/INFO/SUBMIT (G2). manage_token과 join_token은 서로 다른 토큰이다."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_actor, get_conn
from backend.schemas.visit import JoinSubmit, VisitCreate
from backend.services import visits

visits_router = APIRouter(prefix="/api/visits")
join_router = APIRouter(prefix="/api/join")


@visits_router.post("")
def create_visit(body: VisitCreate, request: Request, conn=Depends(get_conn)):
    return ok(request, visits.create(conn, body))


@visits_router.get("/{manage_token}")
def manage_visit(manage_token: str, request: Request, conn=Depends(get_conn)):
    return ok(request, visits.manage(conn, manage_token))


@visits_router.post("/{request_id}/join-token")
def issue_join_token(request_id: UUID, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, visits.issue_join_token(conn, actor, str(request_id)))


@join_router.get("/{join_token}")
def join_info(join_token: str, request: Request, conn=Depends(get_conn)):
    return ok(request, visits.join_info(conn, join_token))


@join_router.post("/{join_token}")
def join_submit(join_token: str, body: JoinSubmit, request: Request, conn=Depends(get_conn)):
    return ok(request, visits.join_submit(conn, join_token, body, request.app.state.settings.demo_mode))
