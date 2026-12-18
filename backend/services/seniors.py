"""G2 어르신 정보 정정(SENIOR-UPDATE)과 센터 등록 목록(CENTER-SENIORS).

정정은 어르신 본인 또는 등록 센터만. 전화번호·user_id·signup_path는 바꾸지 않는다(가입 토큰은 JOIN-SUBMIT가 담당).
"""
from __future__ import annotations

import sqlite3

from backend.envelope import ApiError
from backend.models.db import transaction
from backend.schemas.seniors import SeniorUpdate
from backend.services.dto import senior_dto
from backend.services.permissions import CENTER, SELF, Actor, forbidden, require_senior_access

MAX_LIMIT = 100


def _invalid(field: str, reason: str) -> ApiError:
    return ApiError(400, "VALIDATION_ERROR", "입력 내용을 확인해 주세요.", {"field": field, "reason": reason})


def update_senior(conn: sqlite3.Connection, actor: Actor, senior_id: str, p: SeniorUpdate) -> dict:
    _, relation = require_senior_access(conn, actor, senior_id)
    if relation not in (SELF, CENTER):
        raise forbidden("self_or_center_required")  # 승인 보호자는 정정할 수 없다
    sets, args = [], []
    if p.name is not None:
        sets.append("name=?")
        args.append(p.name)
    if p.birth_year is not None:
        sets.append("birth_year=?")
        args.append(p.birth_year)
    if p.location is not None:
        loc = p.location
        if conn.execute("SELECT 1 FROM public_dong_stats WHERE dong_code=?", (loc.dong_code,)).fetchone() is None:
            raise _invalid("location.dong_code", "unknown_dong")
        sets += ["dong_code=?", "address=?", "lat=?", "lng=?", "coordinate_source=?"]
        args += [loc.dong_code, loc.address, loc.lat, loc.lng, loc.coordinate_source]
    if not sets:
        raise _invalid("body", "empty")
    with transaction(conn):
        conn.execute(f"UPDATE seniors SET {', '.join(sets)} WHERE id=?", (*args, senior_id))
    return senior_dto(conn.execute("SELECT * FROM seniors WHERE id=?", (senior_id,)).fetchone())


def center_seniors(conn: sqlite3.Connection, actor: Actor, center_id: str, limit: int, cursor: str | None) -> list[dict]:
    """자기 센터가 등록한 어르신만. id 오름차순 고정 정렬이라 cursor는 마지막 id다."""
    user = actor.user
    if user is None or user["role"] != "center":
        raise forbidden("center_required")
    if conn.execute("SELECT 1 FROM centers WHERE id=? AND user_id=?", (center_id, user["id"])).fetchone() is None:
        raise forbidden("not_own_center")
    if not 1 <= limit <= MAX_LIMIT:
        raise _invalid("limit", "range")
    sql, args = "SELECT * FROM seniors WHERE registered_center_id=?", [center_id]
    if cursor:
        sql += " AND id>?"
        args.append(cursor)
    sql += " ORDER BY id LIMIT ?"
    args.append(limit)
    return [senior_dto(r) for r in conn.execute(sql, args)]
