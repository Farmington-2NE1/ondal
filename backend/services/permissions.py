"""공통 권한 검사. 모든 senior/request 접근은 이 모듈을 거친다(엔드포인트별 중복 검사 금지).

관계는 Bearer 세션에서만 결정한다. body의 actor/user_id는 신뢰하지 않는다.
- self: 어르신 본인(role=elder, seniors.user_id == 세션 user id)
- guardian: 승인된(approved) family_connections의 보호자
- center: 어르신을 등록한(registered_center_id) 센터 계정
- visit_token: (G2) 해당 요청 한 건에 한정된 X-Visit-Token. Actor.visit_request_id로 확장한다.
"""
from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from backend.envelope import ApiError

SELF, GUARDIAN, CENTER, VISIT_TOKEN = "self", "guardian", "center", "visit_token"
_REQUESTED_BY = {SELF: "elder", GUARDIAN: "guardian", CENTER: "center"}


@dataclass(frozen=True)
class Actor:
    user: dict | None  # 세션 사용자 행(users.* + session_id). 방문 토큰 전용 호출이면 None(G2)
    visit_request_id: str | None = None  # G2: X-Visit-Token이 가리키는 요청 id


def forbidden(reason: str | None = None) -> ApiError:
    return ApiError(403, "FORBIDDEN", "접근 권한이 없습니다.", {"reason": reason} if reason else None)


def not_found() -> ApiError:
    return ApiError(404, "NOT_FOUND", "대상을 찾을 수 없습니다.")


def senior_relation(conn: sqlite3.Connection, actor: Actor, senior) -> str | None:
    user = actor.user
    if user is None:
        return None
    role = user["role"]
    if role == "elder" and senior["user_id"] is not None and senior["user_id"] == user["id"]:
        return SELF
    if role == "guardian" and conn.execute(
            "SELECT 1 FROM family_connections WHERE senior_id=? AND guardian_user_id=? AND status='approved'",
            (senior["id"], user["id"])).fetchone():
        return GUARDIAN
    if role == "center" and senior["registered_center_id"] and conn.execute(
            "SELECT 1 FROM centers WHERE id=? AND user_id=?", (senior["registered_center_id"], user["id"])).fetchone():
        return CENTER
    return None


def require_senior_access(conn: sqlite3.Connection, actor: Actor, senior_id: str):
    """(senior 행, 관계). 없으면 404, 권한 없으면 403."""
    senior = conn.execute("SELECT * FROM seniors WHERE id=?", (senior_id,)).fetchone()
    if senior is None:
        raise not_found()
    relation = senior_relation(conn, actor, senior)
    if relation is None:
        raise forbidden()
    return senior, relation


def require_request_access(conn: sqlite3.Connection, actor: Actor, request_id: str):
    """(request 행, senior 행, 관계). 요청 관리권자(본인/승인 보호자/등록센터/해당 방문 토큰)만 통과."""
    req = conn.execute("SELECT * FROM help_requests WHERE id=?", (request_id,)).fetchone()
    if req is None:
        raise not_found()
    senior = conn.execute("SELECT * FROM seniors WHERE id=?", (req["senior_id"],)).fetchone()
    relation = senior_relation(conn, actor, senior)
    if relation is None and actor.visit_request_id is not None and actor.visit_request_id == request_id:
        relation = VISIT_TOKEN  # G2에서 토큰 검증 결과를 Actor에 채우면 여기서 자동 적용
    if relation is None:
        raise forbidden()
    return req, senior, relation


def require_consent(actor: Actor, relation: str) -> None:
    """동의 전(users.consented_at IS NULL) 어르신 본인은 직접 요청·지정 등을 할 수 없다.
    등록센터/승인 보호자 대리는 허용한다."""
    if relation == SELF and actor.user["consented_at"] is None:
        raise forbidden("consent_required")


def requested_by_for(relation: str) -> str | None:
    return _REQUESTED_BY.get(relation)
