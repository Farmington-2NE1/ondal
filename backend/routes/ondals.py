"""ONDAL-PROFILE (G1), ONDAL-AVAILABILITY (G3 계약이지만 G1-3 범위로 요청됨). ONDAL-REQUESTS는 별도 작업."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.envelope import ok
from backend.routes.deps import current_actor, get_conn
from backend.schemas.ondals import AvailabilityBody
from backend.services import ondals as ondal_service
from backend.services.recruitment import recruit_list
from backend.services.permissions import Actor, _ondal_profile_id

router = APIRouter(prefix="/api/ondals")


@router.get("/{ondal_id}/profile")
def profile(ondal_id: UUID, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, ondal_service.get_profile(conn, actor, str(ondal_id)))


@router.patch("/{ondal_id}/availability")
def availability(ondal_id: UUID, body: AvailabilityBody, request: Request, actor=Depends(current_actor),
                 conn=Depends(get_conn)):
    return ok(request, ondal_service.update_availability(conn, actor, str(ondal_id), body))

@router.get("/{ondal_id}/requests", name="ONDAL-REQUESTS")
def oandal_requests_endpoint(ondal_id: UUID, request: Request,
                             actor: Actor = Depends(current_actor), conn=Depends(get_conn)):
    """GET /api/ondals/{ondal_id}/requests / G1
    이 온달에게 지정된 요청만 본인 ondal Bearer로 조회한다."""
    return ok(request, ondal_service.get_ondal_requests(conn, actor, str(ondal_id)))


@router.get("/{ondal_id}/recruitments", name="RECRUIT-LIST")
def recruit_list_endpoint(ondal_id: UUID, request: Request,
                          actor: Actor = Depends(current_actor), conn=Depends(get_conn)):
    """GET /api/ondals/{ondal_id}/recruitments / G3
    본인 온달에게 필수 조건 통과한 open 공고만 보여준다."""
    return ok(request, recruit_list(conn, actor, str(ondal_id)))
