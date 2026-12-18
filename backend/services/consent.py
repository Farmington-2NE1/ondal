"""G2 동의: USER-CONSENT 저장과 가입 시 동의 직렬화.

필수는 privacy·matching_share이고, 위치 기반 활동을 하는 온달은 location_activity도 필수다. notify는 선택이다.
"""
from __future__ import annotations

import json
import sqlite3

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.schemas.consent import ConsentIn
from backend.services import clock
from backend.services.permissions import forbidden


def consent_json(c: ConsentIn) -> str:
    return json.dumps({"privacy": c.privacy, "matching_share": c.matching_share,
                       "location_activity": c.location_activity, "notify": c.notify, "version": c.version},
                      ensure_ascii=False, separators=(",", ":"))


def require_consent(c: ConsentIn, need_location_activity: bool) -> None:
    missing = c.missing_required(need_location_activity=need_location_activity)
    if missing:
        raise ApiError(400, "CONSENT_REQUIRED", "필수 항목에 동의해 주세요.", {"missing": missing})


def save_consent(conn: sqlite3.Connection, session: dict, user_id: str, c: ConsentIn) -> dict:
    """본인 Bearer만. 등록 대리(센터/현장)로 만들어진 프로필의 consented_at도 함께 채운다."""
    if session["id"] != user_id:
        raise forbidden("self_required")
    require_consent(c, session["role"] == "ondal")
    now = clock.now()
    now_db = db_time(now)
    with transaction(conn):
        conn.execute("UPDATE users SET consent_json=?, consented_at=? WHERE id=?",
                     (consent_json(c), now_db, user_id))
        if session["role"] == "elder":
            conn.execute("UPDATE seniors SET consented_at=? WHERE user_id=?", (now_db, user_id))
    return {"consented_at": clock.to_api(now), "consent_required": False}
