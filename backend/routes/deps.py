"""라우트 공통 의존성: 요청별 DB 연결, Bearer 세션 검증."""
from __future__ import annotations

from fastapi import Depends, Request

from backend.envelope import ApiError
from backend.models.db import connect
from backend.services import session as session_service
from backend.services.permissions import Actor


def get_conn(request: Request):
    # 요청마다 연결 1개. sync 의존성/엔드포인트가 다른 스레드에서 실행될 수 있어 check_same_thread=False.
    conn = connect(request.app.state.settings.db_path, check_same_thread=False)
    try:
        yield conn
    finally:
        conn.close()


def current_session(request: Request, conn=Depends(get_conn)) -> dict:
    """Bearer 세션의 사용자 행(dict, session_id 포함). body의 user/actor id는 인증 근거가 아니다."""
    return session_service.authenticate(conn, request.headers.get("authorization"))


def current_actor(request: Request, conn=Depends(get_conn)) -> Actor:
    """권한 검사용 Actor. Bearer 세션 기반.

    확장 자리(G2): X-Visit-Token만 보낸 경우 토큰을 검증해 Actor(user=None, visit_request_id=...)를 돌려준다.
    Bearer와 X-Visit-Token을 동시에 보내면 400(common_spec). 지금은 방문 토큰을 지원하지 않아 401이다.
    """
    if request.headers.get("x-visit-token") and request.headers.get("authorization"):
        raise ApiError(400, "VALIDATION_ERROR", "Bearer와 X-Visit-Token은 동시에 보낼 수 없습니다.")
    return Actor(user=session_service.authenticate(conn, request.headers.get("authorization")))
