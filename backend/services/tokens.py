"""목적별 방문 토큰(manage/join/share) 발급·조회.

256bit 난수 원문은 응답으로 한 번만 주고 DB에는 SHA-256 해시만 저장한다.
만료·폐기된 토큰은 조회되지 않는다(호출자가 404/401로 바꾼다). 소진(consumed) 여부는 용도에 따라 다르다.
"""
from __future__ import annotations

import re
import secrets
import sqlite3
import uuid
from datetime import datetime

from backend.models.db import db_time
from backend.services import clock
from backend.services.session import hash_token

TOKEN_FORMAT = re.compile(r"^[A-Za-z0-9_-]{16,128}$")


def issue(conn: sqlite3.Connection, request_id: str, purpose: str, ttl, now: datetime) -> tuple[str, datetime]:
    """호출자의 트랜잭션 안에서 토큰 행을 만들고 (평문 토큰, 만료 시각)을 돌려준다."""
    token = secrets.token_urlsafe(32)
    expires = now + ttl
    conn.execute("INSERT INTO visit_tokens(id,request_id,purpose,token_hash,created_at,expires_at) "
                 "VALUES(?,?,?,?,?,?)",
                 (str(uuid.uuid4()), request_id, purpose, hash_token(token), db_time(now), db_time(expires)))
    return token, expires


def lookup(conn: sqlite3.Connection, token: str, purpose: str, allow_consumed: bool = True):
    """해시로 토큰 행을 찾는다. 형식 오류·미존재·만료·폐기는 None(존재 여부를 알려 주지 않는다)."""
    if not TOKEN_FORMAT.match(token):
        return None
    row = conn.execute("SELECT * FROM visit_tokens WHERE token_hash=? AND purpose=?",
                       (hash_token(token), purpose)).fetchone()
    if row is None or row["revoked_at"] is not None or row["expires_at"] <= db_time(clock.now()):
        return None
    if not allow_consumed and row["consumed_at"] is not None:
        return None
    return row
