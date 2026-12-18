"""SENIOR-DETAIL, SENIOR-ACTIVE, SENIOR-CREATE, SENIOR-UPDATE. SENIOR-REQUESTS는 별도 작업."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_actor, get_conn
from backend.schemas.seniors import SeniorCreate, SeniorUpdate
from backend.services import requests as request_service
from backend.services import senior_register
from backend.services import seniors as senior_service

router = APIRouter(prefix="/api/seniors")


@router.post("")
def senior_create(body: SeniorCreate, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, senior_register.register(conn, actor, body))


@router.get("/{senior_id}")
def senior_detail(senior_id: UUID, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, request_service.get_senior(conn, actor, str(senior_id)))


@router.patch("/{senior_id}")
def senior_update(senior_id: UUID, body: SeniorUpdate, request: Request, actor=Depends(current_actor),
                  conn=Depends(get_conn)):
    return ok(request, senior_service.update_senior(conn, actor, str(senior_id), body))


@router.get("/{senior_id}/active-request")
def senior_active(senior_id: UUID, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, request_service.get_active_request(conn, actor, str(senior_id)))

