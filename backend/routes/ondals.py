"""ONDAL-PROFILE (G1), ONDAL-AVAILABILITY (G3 계약이지만 G1-3 범위로 요청됨). ONDAL-REQUESTS는 별도 작업."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_actor, get_conn
from backend.schemas.ondals import AvailabilityBody
from backend.services import ondals as ondal_service

router = APIRouter(prefix="/api/ondals")


@router.get("/{ondal_id}/profile")
def profile(ondal_id: UUID, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, ondal_service.get_profile(conn, actor, str(ondal_id)))


@router.patch("/{ondal_id}/availability")
def availability(ondal_id: UUID, body: AvailabilityBody, request: Request, actor=Depends(current_actor),
                 conn=Depends(get_conn)):
    return ok(request, ondal_service.update_availability(conn, actor, str(ondal_id), body))
