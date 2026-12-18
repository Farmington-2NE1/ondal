"""CENTER-SENIORS (G2). 자기 센터가 등록한 어르신 목록."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_actor, get_conn
from backend.services import seniors as senior_service

router = APIRouter(prefix="/api/centers")


@router.get("/{center_id}/seniors")
def center_seniors(center_id: UUID, request: Request, limit: int = 20, cursor: str | None = None,
                   actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, senior_service.center_seniors(conn, actor, str(center_id), limit, cursor))
