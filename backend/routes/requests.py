"""REQUEST-CREATE, REQUEST-RECOMMEND, REQUEST-SELECT (G1-1). 나머지 REQUEST-* 는 다음 작업."""
from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Request

from backend.envelope import ApiError, ok
from backend.routes.deps import current_actor, get_conn
from backend.schemas.requests import (AdvanceBody, CancelBody, CheckoutBody, EtaBody, RejectBody, RequestCreate,
                                      ReviewBody, SelectRequest)
from backend.services import lifecycle, request_actions, selection, sharing
from backend.services import requests as request_service

router = APIRouter(prefix="/api/requests")


@router.post("")
def create_request(body: RequestCreate, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, request_service.create_request(conn, actor, body))


@router.get("/{request_id}")
def detail(request_id: UUID, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, lifecycle.get_detail(conn, actor, str(request_id)))


@router.get("/{request_id}/status")
def status(request_id: UUID, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, lifecycle.get_status(conn, actor, str(request_id)))


@router.patch("/{request_id}/status")
def advance(request_id: UUID, body: AdvanceBody, request: Request, actor=Depends(current_actor),
            conn=Depends(get_conn)):
    data, extra = lifecycle.advance(conn, actor, str(request_id), body)
    return ok(request, data, **extra)


@router.patch("/{request_id}/eta")
def eta(request_id: UUID, body: EtaBody, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, lifecycle.update_eta(conn, actor, str(request_id), body))


@router.patch("/{request_id}/checkout")
def checkout(request_id: UUID, body: CheckoutBody, request: Request, actor=Depends(current_actor),
             conn=Depends(get_conn)):
    return ok(request, lifecycle.checkout(conn, actor, str(request_id), body))


@router.post("/{request_id}/reject")
def reject(request_id: UUID, body: RejectBody, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, request_actions.reject(conn, actor, str(request_id), body))


@router.patch("/{request_id}/cancel")
def cancel(request_id: UUID, body: CancelBody, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, request_actions.cancel(conn, actor, str(request_id), body))


@router.post("/{request_id}/no-show", name="REQUEST-NOSHOW")
def no_show_endpoint(request_id: UUID, request: Request, body: dict | None = None,                      actor=Depends(current_actor), conn=Depends(get_conn)):
    """POST /api/requests/{request_id}/no-show / G3
    확인 노쇼 취소. 수락 시 저장된 eta_at+30분, 미도착, accepted/moving, 신청권한·confirm=true 검증. 자동취소 없음."""
    if body is not None and "confirm" not in body:
        raise ApiError(400, "CONFIRM_REQUIRED", "confirm flag required.", {"confirm": True})
    return ok(request, request_actions.no_show(conn, actor, str(request_id), body))


@router.post("/{request_id}/reviews", name="REQUEST-REVIEW")
def review_endpoint(request_id: UUID, body: ReviewBody, request: Request, actor=Depends(current_actor),
                    conn=Depends(get_conn)):
    return ok(request, request_actions.review(conn, actor, str(request_id), body))


@router.post("/{request_id}/share-token")
def share_token(request_id: UUID, request: Request, body: dict | None = None, actor=Depends(current_actor),
                conn=Depends(get_conn)):
    if body:  # 계약 요청 본문은 {} 이다. 알 수 없는 필드는 400
        raise ApiError(400, "VALIDATION_ERROR", "요청 본문은 비어 있어야 합니다.")
    return ok(request, sharing.issue_share_token(conn, actor, str(request_id)))


@router.get("/{request_id}/recommendations")
def recommendations(request_id: UUID, request: Request, actor=Depends(current_actor), conn=Depends(get_conn)):
    return ok(request, selection.recommendations(conn, actor, str(request_id)))


@router.post("/{request_id}/select")
def select(request_id: UUID, body: SelectRequest, request: Request, actor=Depends(current_actor),
           conn=Depends(get_conn)):
    return ok(request, selection.select_ondal(conn, actor, str(request_id), body))
