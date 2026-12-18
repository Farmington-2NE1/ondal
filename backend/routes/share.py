"""SHARE (G1). 로그인 없이 공유 토큰 URL로만 조회한다. 토큰이 URL에 있으므로 Referrer를 보내지 않고 캐시하지 않는다."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import get_conn
from backend.services import sharing

router = APIRouter(prefix="/api/share")


@router.get("/{share_token}")
def shared(share_token: str, request: Request, conn=Depends(get_conn)):
    response = ok(request, sharing.view(conn, share_token))
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response
