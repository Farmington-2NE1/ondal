"""G1-3 공유 링크: 발급(REQUEST-SHARE-TOKEN)과 공개 안심 타임라인(SHARE).

토큰은 256bit 난수, DB에는 SHA-256 해시만 저장하고 7일 뒤 만료한다. 공개 응답에는 category, scheduled_at, status,
eta_at, times, ondal_display_name, badges, condition만 싣는다(주소·좌표·전화·memo·토큰 제외).
"""
from __future__ import annotations

import re
import secrets
import sqlite3
import uuid

from backend.models.db import db_time, transaction
from backend.services import clock, matching
from backend.services.dto import api_time, mask_name, times_for
from backend.services.lifecycle import release_if_timed_out
from backend.services.permissions import VISIT_TOKEN, Actor, forbidden, not_found, require_consent, require_request_access
from backend.services.requests import SHARE_TTL
from backend.services.session import hash_token

TOKEN_FORMAT = re.compile(r"^[A-Za-z0-9_-]{16,128}$")


def issue_share_token(conn: sqlite3.Connection, actor: Actor, request_id: str) -> dict:
    """요청 관리권자(Bearer)만. 관리 토큰으로는 발급할 수 없다. 이전 링크는 원래 TTL까지 유지된다."""
    _, _, relation = require_request_access(conn, actor, request_id)
    if actor.user is None or relation == VISIT_TOKEN:
        raise forbidden("bearer_required")
    require_consent(actor, relation)
    now = clock.now()
    token = secrets.token_urlsafe(32)
    with transaction(conn):
        conn.execute("INSERT INTO visit_tokens(id,request_id,purpose,token_hash,created_at,expires_at) "
                     "VALUES(?,?,'share',?,?,?)",
                     (str(uuid.uuid4()), request_id, hash_token(token), db_time(now), db_time(now + SHARE_TTL)))
    return {"share_url": f"/share/{token}", "expires_in": int(SHARE_TTL.total_seconds())}


def view(conn: sqlite3.Connection, token: str) -> dict:
    """로그인 없이 공유 토큰으로 조회. 모르는/만료/폐기 토큰은 구분 없이 404로 같은 응답을 준다."""
    found = None
    if TOKEN_FORMAT.match(token):  # 형식이 틀려도 조회하지 않고 같은 404로 응답해 토큰 존재 여부를 알려 주지 않는다
        found = conn.execute("SELECT request_id, expires_at, revoked_at FROM visit_tokens "
                             "WHERE token_hash=? AND purpose='share'", (hash_token(token),)).fetchone()
    if found is None or found["revoked_at"] is not None or found["expires_at"] <= db_time(clock.now()):
        raise not_found()
    request_id = found["request_id"]
    release_if_timed_out(conn, request_id)  # 상태 조회 공통 preflight(10분 미수락 해제)
    req = conn.execute("SELECT * FROM help_requests WHERE id=?", (request_id,)).fetchone()
    ondal = None
    if req["ondal_id"]:
        ondal = conn.execute("SELECT o.*, u.name AS user_name FROM ondals o JOIN users u ON u.id=o.user_id "
                             "WHERE o.id=?", (req["ondal_id"],)).fetchone()
    return {"category": req["category"], "scheduled_at": api_time(req["scheduled_at"]), "status": req["status"],
            "eta_at": api_time(req["eta_at"]), "times": times_for(conn, request_id),
            "ondal_display_name": mask_name(ondal["user_name"]) if ondal else None,
            "badges": matching.badges(ondal) if ondal else [], "condition": req["condition"]}
