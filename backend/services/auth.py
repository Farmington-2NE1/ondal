"""모의 인증번호(0000) 발급·검증과 로그인 (AUTH-CODE, AUTH-LOGIN).

시연 전용 모의 인증이며 실제 본인인증이 아니다. APP_ENV=production에서는 0000 로그인을 거절한다.
전화번호/인증번호/토큰은 로그에 남기지 않는다(이 모듈은 로깅하지 않는다).
"""
from __future__ import annotations

import hmac
import math
import re
import secrets
import sqlite3
import uuid
from datetime import timedelta

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.services import clock
from backend.services.session import create_session, hash_token, session_user

DEMO_CODE = "0000"
CODE_TTL_SECONDS = 180
RESEND_SECONDS = 30
MAX_FAILURES = 3
SIGNUP_TTL_SECONDS = 600
PHONE_RE = re.compile(r"[0-9]{11}")


def _check_phone(phone: str) -> None:
    if not PHONE_RE.fullmatch(phone):
        raise ApiError(400, "INVALID_PHONE", "휴대폰 번호는 숫자 11자리여야 합니다.")


def issue_code(conn: sqlite3.Connection, phone: str, demo_mode: bool) -> dict:
    _check_phone(phone)
    now = clock.now()
    with transaction(conn):
        last = conn.execute("SELECT created_at FROM auth_challenges WHERE phone=? ORDER BY created_at DESC LIMIT 1",
                            (phone,)).fetchone()
        if last is not None:
            wait = RESEND_SECONDS - (now - clock.from_db(last["created_at"])).total_seconds()
            if wait > 0:
                retry = math.ceil(wait)
                raise ApiError(429, "RATE_LIMITED", "인증번호는 잠시 후 다시 요청할 수 있습니다.",
                               {"retry_after": retry}, {"Retry-After": str(retry)})
        challenge_id = str(uuid.uuid4())
        conn.execute("INSERT INTO auth_challenges(id,phone,expires_at,created_at) VALUES(?,?,?,?)",
                     (challenge_id, phone, db_time(now + timedelta(seconds=CODE_TTL_SECONDS)), db_time(now)))
    return {"challenge_id": challenge_id, "expires_in": CODE_TTL_SECONDS, "retry_after": RESEND_SECONDS,
            "demo_code": DEMO_CODE if demo_mode else None}


def _complete(conn: sqlite3.Connection, user, role: str, phone: str, challenge_id: str, now) -> dict:
    """코드가 맞았을 때: 기존 계정이면 세션, 미가입 번호면 signup_ticket."""
    now_db = db_time(now)
    if user is not None:
        if user["role"] != role:
            raise ApiError(409, "ROLE_MISMATCH", "이 번호는 다른 역할로 가입되어 있습니다.")
        token, expires = create_session(conn, user["id"], now)
        conn.execute("UPDATE auth_challenges SET role=?,verified_at=?,consumed_at=? WHERE id=?",
                     (role, now_db, now_db, challenge_id))
        return {"result": "authenticated", "access_token": token, "token_type": "bearer",
                "expires_at": clock.to_api(expires), "user": session_user(conn, user)}
    if role == "center":
        raise ApiError(403, "CENTER_SIGNUP_FORBIDDEN", "센터 계정은 공개 가입할 수 없습니다.")
    ticket = secrets.token_urlsafe(32)
    conn.execute("UPDATE auth_challenges SET role=?,verified_at=?,signup_ticket_hash=?,signup_expires_at=? WHERE id=?",
                 (role, now_db, hash_token(ticket), db_time(now + timedelta(seconds=SIGNUP_TTL_SECONDS)), challenge_id))
    return {"result": "signup_required", "signup_ticket": ticket, "role": role, "expires_in": SIGNUP_TTL_SECONDS}


def verify_challenge(conn: sqlite3.Connection, challenge_id: str, phone: str, code: str, demo_mode: bool) -> None:
    """인증번호만 검증한다(세션/티켓 없음). 현장 가입(JOIN-SUBMIT)이 쓴다.

    자기 트랜잭션을 연다 — 실패 횟수 증가가 커밋돼야 하기 때문이다. 성공하면 그 challenge를 소진한다.
    """
    _check_phone(phone)
    now = clock.now()
    failure: ApiError | None = None
    with transaction(conn):
        ch = conn.execute("SELECT * FROM auth_challenges WHERE id=?", (challenge_id,)).fetchone()
        if ch is None or ch["verified_at"] is not None or ch["expires_at"] <= db_time(now):
            raise ApiError(400, "CHALLENGE_EXPIRED", "인증번호가 만료되었거나 이미 사용되었습니다. 다시 요청해 주세요.")
        if ch["phone"] != phone:
            raise ApiError(400, "VALIDATION_ERROR", "인증 요청과 다른 번호입니다.", {"field": "phone"})
        if ch["failures"] >= MAX_FAILURES:
            raise ApiError(429, "CODE_ATTEMPTS_EXCEEDED", "인증번호 입력 횟수를 초과했습니다. 다시 요청해 주세요.")
        if demo_mode and hmac.compare_digest(code.encode("utf-8"), DEMO_CODE.encode("utf-8")):
            conn.execute("UPDATE auth_challenges SET verified_at=?, consumed_at=? WHERE id=?",
                         (db_time(now), db_time(now), challenge_id))
            return
        failures = ch["failures"] + 1
        conn.execute("UPDATE auth_challenges SET failures=? WHERE id=?", (failures, challenge_id))
        failure = ApiError(401, "INVALID_CODE", "인증번호가 올바르지 않습니다.",
                           {"remaining_attempts": MAX_FAILURES - failures})
    raise failure


def login(conn: sqlite3.Connection, role: str, phone: str, code: str, challenge_id: str, demo_mode: bool) -> dict:
    _check_phone(phone)
    now = clock.now()
    failure: ApiError | None = None
    result: dict = {}
    with transaction(conn):
        ch = conn.execute("SELECT * FROM auth_challenges WHERE id=?", (challenge_id,)).fetchone()
        if ch is None or ch["verified_at"] is not None or ch["expires_at"] <= db_time(now):
            raise ApiError(400, "CHALLENGE_EXPIRED", "인증번호가 만료되었거나 이미 사용되었습니다. 다시 요청해 주세요.")
        if ch["phone"] != phone:
            raise ApiError(400, "VALIDATION_ERROR", "인증 요청과 다른 번호입니다.", {"field": "phone"})
        if ch["failures"] >= MAX_FAILURES:
            raise ApiError(429, "CODE_ATTEMPTS_EXCEEDED", "인증번호 입력 횟수를 초과했습니다. 다시 요청해 주세요.")
        if demo_mode and hmac.compare_digest(code.encode("utf-8"), DEMO_CODE.encode("utf-8")):
            user = conn.execute("SELECT * FROM users WHERE phone=?", (phone,)).fetchone()
            result = _complete(conn, user, role, phone, challenge_id, now)
        else:
            failures = ch["failures"] + 1
            conn.execute("UPDATE auth_challenges SET failures=? WHERE id=?", (failures, challenge_id))
            # 실패 횟수 증가는 커밋돼야 하므로 with 블록을 정상 종료한 뒤 raise한다.
            failure = ApiError(401, "INVALID_CODE", "인증번호가 올바르지 않습니다.",
                               {"remaining_attempts": MAX_FAILURES - failures})
    if failure is not None:
        raise failure
    return result
