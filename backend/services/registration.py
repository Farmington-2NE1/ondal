"""G2 직접 가입(AUTH-REGISTER): 역할별 3경로.

signup_ticket은 AUTH-LOGIN이 새 번호에 발급한 10분짜리 티켓이다(해시만 저장). 센터는 공개 가입할 수 없다.
가입은 users + 역할 프로필 + (어르신)가족 연결 + 티켓 소진 + 세션 발급을 한 BEGIN IMMEDIATE 트랜잭션으로 처리한다.
"""
from __future__ import annotations

import json
import sqlite3
import uuid

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.schemas.register import RegisterBody
from backend.services import clock, family
from backend.services.consent import consent_json, require_consent
from backend.services.ondals import validated_dongs, validated_slots
from backend.services.session import create_session, hash_token, session_user


def _ticket_challenge(conn: sqlite3.Connection, ticket: str, role: str):
    """가입 티켓을 검증한다. 미발급·만료·이미 사용·역할 불일치는 모두 401 INVALID_SIGNUP_TICKET."""
    row = conn.execute("SELECT * FROM auth_challenges WHERE signup_ticket_hash=?", (hash_token(ticket),)).fetchone()
    if (row is None or row["consumed_at"] is not None or row["role"] != role or row["signup_expires_at"] is None
            or row["signup_expires_at"] <= db_time(clock.now())):
        raise ApiError(401, "INVALID_SIGNUP_TICKET", "가입 요청이 만료되었습니다. 처음부터 다시 시도해 주세요.")
    return row


def register(conn: sqlite3.Connection, body: RegisterBody) -> dict:
    """성공하면 로그인 상태(Authenticated)를 바로 돌려준다."""
    if body.role == "center":
        raise ApiError(403, "CENTER_SIGNUP_FORBIDDEN", "센터 계정은 공개 가입할 수 없습니다.")
    require_consent(body.consent, need_location_activity=body.role == "ondal")
    now = clock.now()
    now_db = db_time(now)
    with transaction(conn):
        challenge = _ticket_challenge(conn, body.signup_ticket, body.role)
        phone = challenge["phone"]
        if conn.execute("SELECT 1 FROM users WHERE phone=?", (phone,)).fetchone() is not None:
            raise ApiError(409, "PHONE_ALREADY_EXISTS", "이미 가입된 번호입니다.")
        user_id = str(uuid.uuid4())
        conn.execute("INSERT INTO users(id,role,phone,name,consent_json,consented_at,created_at) "
                     "VALUES(?,?,?,?,?,?,?)",
                     (user_id, body.role, phone, body.profile.name, consent_json(body.consent), now_db, now_db))
        _create_profile(conn, body, user_id, phone, now, now_db)
        conn.execute("UPDATE auth_challenges SET consumed_at=? WHERE id=?", (now_db, challenge["id"]))
        token, expires = create_session(conn, user_id, now)
    user = conn.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
    return {"result": "authenticated", "access_token": token, "token_type": "bearer",
            "expires_at": clock.to_api(expires), "user": session_user(conn, user)}


def _create_profile(conn: sqlite3.Connection, body: RegisterBody, user_id: str, phone: str, now, now_db: str) -> str:
    """역할 프로필을 만들고 profile_id를 돌려준다(호출자의 트랜잭션 안에서만)."""
    p = body.profile
    if body.role == "elder":
        loc = p.location
        disability = None if p.disability is None else int(p.disability)
        # 센터 대리 등록(proxy)·첫 방문(visit)으로 만들어진 미가입 prospect는 새로 만들지 않고 이어 붙인다.
        prospect = conn.execute("SELECT id FROM seniors WHERE user_id IS NULL AND contact_phone=?",
                                (phone,)).fetchone()
        if prospect is not None:
            conn.execute("UPDATE seniors SET user_id=?, name=?, birth_year=?, disability=?, dong_code=?, address=?, "
                         "lat=?, lng=?, coordinate_source=?, consented_at=? WHERE id=?",
                         (user_id, p.name, p.birth_year, disability, loc.dong_code, loc.address, loc.lat, loc.lng,
                          loc.coordinate_source, now_db, prospect["id"]))
            if p.guardian_phone:
                family.create_pending(conn, prospect["id"], p.guardian_phone, p.relation or "가족", now, now_db)
            return prospect["id"]
        senior_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO seniors(id,user_id,name,birth_year,contact_phone,disability,dong_code,address,lat,lng,"
            "coordinate_source,signup_path,registered_center_id,join_helper_id,consented_at,created_at) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,'direct',NULL,NULL,?,?)",
            (senior_id, user_id, p.name, p.birth_year, phone, disability,
             loc.dong_code, loc.address, loc.lat, loc.lng, loc.coordinate_source, now_db, now_db))
        if p.guardian_phone:
            family.create_pending(conn, senior_id, p.guardian_phone, p.relation or "가족", now, now_db)
        return senior_id

    if body.role == "ondal":
        ondal_id, loc = str(uuid.uuid4()), p.location
        slots = validated_slots(p.availability_slots)
        dongs = validated_dongs(conn, p.dong_codes)
        # 청소년은 보호자 동의 증거(시연 체크+서버 시각)가 있어야 approved, 없으면 pending(추천 제외)이다.
        teen = p.ondal_type == "teenager"
        approved = not teen or p.guardian_consent
        conn.execute(
            "INSERT INTO ondals(id,user_id,birth_year,ondal_type,skills_json,dong_codes_json,availability_json,"
            "has_car,wheelchair_capable,active,approval_status,guardian_consented_at,verification_level,photo_url,"
            "intro,lat,lng,dong_code,address,coordinate_source,ondal_index,help_count,rating_avg,rating_count) "
            "VALUES(?,?,?,?,?,?,?,?,?,1,?,?,'unverified',?,?,?,?,?,?,?,50,0,0,0)",
            (ondal_id, user_id, p.birth_year, p.ondal_type, json.dumps(p.skills), json.dumps(dongs),
             json.dumps(slots), int(p.has_car), int(p.wheelchair_capable),
             "approved" if approved else "pending", now_db if (teen and p.guardian_consent) else None,
             p.photo_url, p.intro, loc.lat, loc.lng, loc.dong_code, loc.address, loc.coordinate_source))
        return ondal_id

    senior = conn.execute("SELECT id FROM seniors WHERE contact_phone=?", (p.senior_phone,)).fetchone()
    if senior is None:
        raise ApiError(404, "SENIOR_NOT_FOUND", "아직 가입하지 않은 어르신입니다.")
    # 센터 대리 등록의 비상연락처처럼 계정 없이 pending이 있으면 그 연결에 이 사용자를 붙인다(새로 만들지 않음).
    linked = conn.execute("SELECT id FROM family_connections WHERE senior_id=? AND guardian_phone=? "
                          "AND guardian_user_id IS NULL AND status='pending'", (senior["id"], phone)).fetchone()
    if linked is not None:
        conn.execute("UPDATE family_connections SET guardian_user_id=? WHERE id=?", (user_id, linked["id"]))
        return user_id
    existing = conn.execute("SELECT 1 FROM family_connections WHERE senior_id=? AND status IN ('pending','approved') "
                            "AND (guardian_user_id=? OR guardian_phone=?)",
                            (senior["id"], user_id, phone)).fetchone()
    if existing is not None:
        raise ApiError(409, "CONNECTION_EXISTS", "이미 연결을 요청한 어르신입니다.")
    family.create_pending(conn, senior["id"], phone, p.relation, now, now_db)
    return user_id

