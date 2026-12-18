"""SYS-HEALTH, META-DEMO (G0). META-RESET은 G4."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from backend.envelope import ApiError, ok
from backend.routes.deps import get_conn
from backend.services import meta as meta_service

router = APIRouter(prefix="/api")


@router.get("/health")
def health(request: Request, conn=Depends(get_conn)):
    return ok(request, meta_service.health(conn, request.app.state.settings.demo_mode))


@router.get("/meta/demo")
def meta_demo(request: Request, conn=Depends(get_conn)):
    if not request.app.state.settings.demo_mode:
        raise ApiError(404, "NOT_FOUND", "시연 환경에서만 제공됩니다.")
    return ok(request, meta_service.demo_meta(conn))
