"""USER-CONSENT (G2). 첫 로그인 동의 저장. user_id는 SessionUser.id(profile_id 아님)다."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_session, get_conn
from backend.schemas.consent import ConsentBody
from backend.services import consent as consent_service

router = APIRouter(prefix="/api/users")


@router.patch("/{user_id}/consent")
def save_consent(user_id: UUID, body: ConsentBody, request: Request, session=Depends(current_session),
                 conn=Depends(get_conn)):
    return ok(request, consent_service.save_consent(conn, session, str(user_id), body.consent))
