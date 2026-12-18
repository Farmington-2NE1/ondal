"""G3 역공고 API: RECRUIT-CREATE, RECRUIT-APPLY, RECRUIT-APPLICANTS.

RECRUIT-LIST(GET /api/ondals/{ondal_id}/recruitments)는 backend/routes/ondals.py에 등록되어 있다.
"""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_actor, get_conn
from backend.schemas.recruitment import ApplyBody, RecruitCreateBody
from backend.services.permissions import Actor
from backend.services.recruitment import recruit_applicants, recruit_apply, recruit_create

router = APIRouter(prefix="/api")


@router.post("/requests/{request_id}/recruitment", name="RECRUIT-CREATE")
def recruit_create_endpoint(request_id: UUID, body: RecruitCreateBody, request: Request,
                            actor: Actor = Depends(current_actor), conn=Depends(get_conn)):
    """POST /api/requests/{request_id}/recruitment / G3"""
    return ok(request, recruit_create(conn, actor, str(request_id), body))


@router.post("/recruitments/{recruitment_id}/applications", name="RECRUIT-APPLY")
def recruit_apply_endpoint(recruitment_id: UUID, body: ApplyBody, request: Request,
                           actor: Actor = Depends(current_actor), conn=Depends(get_conn)):
    """POST /api/recruitments/{recruitment_id}/applications / G3"""
    return ok(request, recruit_apply(conn, actor, str(recruitment_id), body))


@router.get("/recruitments/{recruitment_id}/applications", name="RECRUIT-APPLICANTS")
def recruit_applicants_endpoint(recruitment_id: UUID, request: Request,
                                actor: Actor = Depends(current_actor), conn=Depends(get_conn)):
    """GET /api/recruitments/{recruitment_id}/applications / G3"""
    return ok(request, recruit_applicants(conn, actor, str(recruitment_id)))