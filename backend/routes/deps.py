"""라우트 공통 의존성: 요청별 DB 연결, Bearer 세션 검증, X-Visit-Token(관리토큰)."""
from __future__ import annotations

from fastapi import Depends, Request

from backend.envelope import ApiError
from backend.models.db import connect
from backend.services import session as session_service
from backend.services import tokens as token_service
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
    """권한 검사용 Actor.

    - Bearer 세션: user 행을 채운다.
    - X-Visit-Token(관리토큰): user=None, visit_request_id=그 요청 하나로 제한한다. 목적이 manage인 토큰만 쓴다.
    - 둘을 동시에 보내면 400(common_spec). 만료·폐기·목적 불일치는 401이다.
    """
    visit_token = request.headers.get("x-visit-token")
    authorization = request.headers.get("authorization")
    if visit_token and authorization:
        raise ApiError(400, "VALIDATION_ERROR", "Bearer와 X-Visit-Token은 동시에 보낼 수 없습니다.")
    if visit_token:
        row = token_service.lookup(conn, visit_token, "manage")
        if row is None:
            raise ApiError(401, "UNAUTHENTICATED", "관리 링크가 만료되었거나 올바르지 않습니다.", None,
                           {"WWW-Authenticate": "Bearer"})
        return Actor(user=None, visit_request_id=row["request_id"])
    return Actor(user=session_service.authenticate(conn, authorization))

