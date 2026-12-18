"""FAMILY-CREATE/UPDATE/LIST (G2). 승인·거절은 어르신 본인, 해제는 승인 당사자(어르신·보호자)다."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.envelope import ApiError, ok
from backend.routes.deps import current_actor, get_conn
from backend.schemas.family import FamilyCreate, FamilyUpdate
from backend.services import family

router = APIRouter(prefix="/api/family")
STATUSES = ("pending", "approved", "rejected", "expired", "revoked")


@router.get("/connections")
def list_connections(request: Request, status: str | None = None, actor=Depends(current_actor),
                     conn=Depends(get_conn)):
    if status is not None and status not in STATUSES:
        raise ApiError(400, "VALIDATION_ERROR", "status 값을 확인해 주세요.", {"field": "status"})
    return ok(request, family.list_connections(conn, actor, status))


@router.post("/connections")
def create_connection(body: FamilyCreate, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, family.request_connection(conn, actor, body))


@router.patch("/connections/{connection_id}")
def update_connection(connection_id: UUID, body: FamilyUpdate, request: Request, actor=Depends(current_actor),
                      conn=Depends(get_conn)):
    return ok(request, family.update_connection(conn, actor, str(connection_id), body.action))
