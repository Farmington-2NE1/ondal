"""REQUEST-CREATE, REQUEST-RECOMMEND, REQUEST-SELECT (G1-1). 나머지 REQUEST-* 는 다음 작업."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_actor, get_conn
from backend.schemas.requests import RequestCreate, SelectRequest
from backend.services import requests as request_service
from backend.services import selection

router = APIRouter(prefix="/api/requests")


@router.post("")
def create_request(body: RequestCreate, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, request_service.create_request(conn, actor, body))


@router.get("/{request_id}/recommendations")
def recommendations(request_id: UUID, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, selection.recommendations(conn, actor, str(request_id)))


@router.post("/{request_id}/select")
def select(request_id: UUID, body: SelectRequest, request: Request, actor=Depends(current_actor),
           conn=Depends(get_conn)):
    return ok(request, selection.select_ondal(conn, actor, str(request_id), body))
