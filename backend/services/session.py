    """세션: opaque Bearer 토큰(DB에는 SHA-256 해시만 저장, 12시간 만료). 토큰/전화번호는 로깅하지 않는다."""
from __future__ import annotations

import hashlib
import secrets
import sqlite3
import uuid
from datetime import datetime, timedelta

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.services import clock

SESSION_TTL = timedelta(hours=12)
_PROFILE_SQL = {
    "elder": "SELECT id FROM seniors WHERE user_id=?",
    "ondal": "SELECT id FROM ondals WHERE user_id=?",
    "center": "SELECT id FROM centers WHERE user_id=?",
}


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def unauthenticated() -> ApiError:
    return ApiError(401, "UNAUTHENTICATED", "로그인이 필요합니다.", None, {"WWW-Authenticate": "Bearer"})


def session_user(conn: sqlite3.Connection, user) -> dict:
    """SessionUser DTO. id=users.id, profile_id=역할 프로필 id(별개).

    guardian은 별도 프로필 테이블이 없어(db_schema 16테이블) profile_id에 users.id를 쓴다 — 계약 확인 필요.
    """
    role = user["role"]
    if role in _PROFILE_SQL:
        row = conn.execute(_PROFILE_SQL[role], (user["id"],)).fetchone()
        if row is None:
            raise ApiError(409, "STATE_CONFLICT", "역할 프로필이 없습니다.")
        profile_id = row["id"]
    else:
        profile_id = user["id"]
    return {"id": user["id"], "role": role, "profile_id": profile_id, "name": user["name"],
            "phone": user["phone"], "consent_required": user["consented_at"] is None}


def create_session(conn: sqlite3.Connection, user_id: str, now: datetime) -> tuple[str, datetime]:
    """호출자의 트랜잭션 안에서 세션 행을 만들고 (평문 토큰, 만료 시각)을 반환한다."""
    token = secrets.token_urlsafe(32)
    expires = now + SESSION_TTL
    conn.execute("INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,?)",
                 (str(uuid.uuid4()), user_id, hash_token(token), db_time(expires), db_time(now)))
    return token, expires


def authenticate(conn: sqlite3.Connection, authorization: str | None) -> dict:
    """Authorization: Bearer <token> -> 사용자 행(dict)+session_id. 없거나 만료/폐기면 401."""
    if not authorization:
        raise unauthenticated()
    scheme, _, token = authorization.partition(" ")
    token = token.strip()
    if scheme.lower() != "bearer" or not token:
        raise unauthenticated()
    row = conn.execute("SELECT s.id AS session_id, s.expires_at AS session_expires_at, s.revoked_at AS revoked_at, u.* "
                       "FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?",
                       (hash_token(token),)).fetchone()
    if row is None or row["revoked_at"] is not None or row["session_expires_at"] <= db_time(clock.now()):
        raise unauthenticated()
    return dict(row)


def logout(conn: sqlite3.Connection, session_id: str) -> dict:
    with transaction(conn):
        conn.execute("UPDATE sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL",
                     (db_time(clock.now()), session_id))
    return {"deleted": True}
