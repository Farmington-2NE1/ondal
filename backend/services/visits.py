"""G2 첫 방문: VISIT-CREATE(공개 신청)과 VISIT-MANAGE(관리토큰 조회).

비로그인 신청은 prospect 어르신(signup_path=visit)과 first_visit 요청을 만들고 7일 관리토큰을 발급한다.
관리토큰은 X-Visit-Token으로 그 요청 하나에만 쓰인다(조회·추천·선택·대기취소).
"""
from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import timedelta

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.schemas.visit import JoinSubmit, VisitCreate
from backend.services import clock, tokens
from backend.services.auth import verify_challenge
from backend.services.consent import consent_json, require_consent
from backend.services.dto import loads, mask_name, request_detail
from backend.services.lifecycle import release_if_timed_out
from backend.services.permissions import not_found, require_assigned_ondal
from backend.services.requests import PAST_GRACE, conflict
from backend.services.session import create_session, session_user

MANAGE_TTL = timedelta(days=7)
JOIN_TTL = timedelta(seconds=1800)
RATE_WINDOW = timedelta(seconds=30)


def missing(field: str, reason: str) -> ApiError:
    return ApiError(400, "MISSING_FIELDS", "신청 내용을 확인해 주세요.", {"field": field, "reason": reason})


def _applicant_phone(row) -> str | None:
    return (loads(row["visit_applicant_json"], {}) or {}).get("phone")


def _rate_limited(conn: sqlite3.Connection, phone: str, now) -> bool:
    rows = conn.execute("SELECT visit_applicant_json FROM help_requests WHERE requested_by='applicant' AND created_at > ?",
                        (db_time(now - RATE_WINDOW),)).fetchall()
    return any(_applicant_phone(r) == phone for r in rows)


def _duplicate(conn: sqlite3.Connection, p: VisitCreate) -> bool:
    """같은 번호의 기존 계정·prospect는 409. 번호가 없으면 이름+주소+신청자 번호로 중복 의심만 알린다(자동 합치지 않음)."""
    if p.senior.phone:
        if conn.execute("SELECT 1 FROM users WHERE phone=?", (p.senior.phone,)).fetchone() is not None:
            return True
        return conn.execute("SELECT 1 FROM seniors WHERE contact_phone=?", (p.senior.phone,)).fetchone() is not None
    loc = p.senior.location
    rows = conn.execute("SELECT r.visit_applicant_json FROM help_requests r JOIN seniors s ON s.id=r.senior_id "
                        "WHERE r.requested_by='applicant' AND s.name=? AND s.address=? AND s.dong_code=?",
                        (p.senior.name, loc.address, loc.dong_code)).fetchall()
    return any(_applicant_phone(r) == p.applicant.phone for r in rows)


def create(conn: sqlite3.Connection, p: VisitCreate) -> dict:
    now = clock.now()
    if p.extra_category == "first_visit":
        raise missing("extra_category", "first_visit_not_allowed")
    if p.scheduled_at < now - PAST_GRACE:
        raise missing("scheduled_at", "in_the_past")
    loc = p.senior.location
    if conn.execute("SELECT 1 FROM public_dong_stats WHERE dong_code=?", (loc.dong_code,)).fetchone() is None:
        raise missing("senior.location.dong_code", "unknown_dong")
    if _rate_limited(conn, p.applicant.phone, now):
        raise ApiError(429, "RATE_LIMITED", "잠시 후 다시 신청해 주세요.",
                       {"retry_after": int(RATE_WINDOW.total_seconds())},
                       {"Retry-After": str(int(RATE_WINDOW.total_seconds()))})
    now_db = db_time(now)
    senior_id, request_id = str(uuid.uuid4()), str(uuid.uuid4())
    applicant = json.dumps(p.applicant.model_dump(), ensure_ascii=False, separators=(",", ":"))
    with transaction(conn):
        if _duplicate(conn, p):
            raise ApiError(409, "EXISTING_ACCOUNT_OR_DUPLICATE_VISIT", "이미 신청했거나 가입한 번호입니다.")
        conn.execute("INSERT INTO seniors(id,user_id,name,birth_year,contact_phone,disability,dong_code,address,"
                     "lat,lng,coordinate_source,signup_path,registered_center_id,join_helper_id,consented_at,"
                     "created_at) VALUES(?,NULL,?,NULL,?,NULL,?,?,?,?,?,'visit',NULL,NULL,NULL,?)",
                     (senior_id, p.senior.name, p.senior.phone, loc.dong_code, loc.address, loc.lat, loc.lng,
                      loc.coordinate_source, now_db))
        conn.execute(
            "INSERT INTO help_requests(id,client_request_id,senior_id,created_by_user_id,requested_by,category,"
            "scheduled_at,duration_minutes,meeting_dong_code,meeting_address,meeting_lat,meeting_lng,"
            "meeting_coordinate_source,meeting_mode,need_car,need_wheelchair,notes,extra_category,status,version,"
            "created_at,visit_applicant_json,is_seed) "
            "VALUES(?,?,?,NULL,'applicant','first_visit',?,?,?,?,?,?,?,?,0,0,?,?,'waiting',1,?,?,0)",
            (request_id, str(uuid.uuid4()), senior_id, db_time(p.scheduled_at), p.duration_minutes, loc.dong_code,
             loc.address, loc.lat, loc.lng, loc.coordinate_source, loc.mode, p.notes, p.extra_category, now_db,
             applicant))
        conn.execute("INSERT INTO event_logs(id,request_id,actor_user_id,event_type,server_at,is_seed) "
                     "VALUES(?,?,NULL,'request_confirmed',?,0)", (str(uuid.uuid4()), request_id, now_db))
        token, expires = tokens.issue(conn, request_id, "manage", MANAGE_TTL, now)
    return {"request_id": request_id, "manage_url": f"/visit/{token}", "manage_token": token,
            "expires_at": clock.to_api(expires)}


def manage(conn: sqlite3.Connection, token: str) -> dict:
    """관리토큰으로 신청 상태를 본다. join/share 원문 토큰은 응답에 넣지 않는다."""
    row = tokens.lookup(conn, token, "manage")
    if row is None:
        raise not_found()
    release_if_timed_out(conn, row["request_id"])  # 상태 조회 공통 preflight(10분 미수락 해제)
    req = conn.execute("SELECT * FROM help_requests WHERE id=?", (row["request_id"],)).fetchone()
    senior = conn.execute("SELECT * FROM seniors WHERE id=?", (req["senior_id"],)).fetchone()
    return {"request": request_detail(conn, req, senior, for_ondal=False), "joined": senior["user_id"] is not None}


def _state(req, senior) -> str:
    """early(도착 전) / ready(도착, 가입 가능) / joined(이미 가입) / closed(끝남)."""
    if senior["user_id"] is not None:
        return "joined"
    if req["status"] in ("done", "canceled"):
        return "closed"
    return "ready" if req["status"] == "arrived" else "early"


def _phone_hint(phone: str | None) -> str:
    return f"{phone[:3]}-****-{phone[-4:]}" if phone and len(phone) == 11 else ""


def join_info(conn: sqlite3.Connection, token: str) -> dict:
    """가입토큰으로 어르신 가린 이름·전화 힌트·상태만 본다(전체 번호·관리토큰 금지). 소진된 토큰도 상태는 볼 수 있다."""
    row = tokens.lookup(conn, token, "join")
    if row is None:
        raise not_found()
    req = conn.execute("SELECT * FROM help_requests WHERE id=?", (row["request_id"],)).fetchone()
    senior = conn.execute("SELECT * FROM seniors WHERE id=?", (req["senior_id"],)).fetchone()
    return {"senior_display_name": mask_name(senior["name"]), "phone_hint": _phone_hint(senior["contact_phone"]),
            "state": _state(req, senior)}


def issue_join_token(conn: sqlite3.Connection, actor, request_id: str) -> dict:
    """도착한 지정 온달만. 30분·일회용이고 새로 만들면 앞의 미사용 토큰은 폐기한다."""
    require_assigned_ondal(conn, actor, request_id)
    now = clock.now()
    with transaction(conn):
        req = conn.execute("SELECT status FROM help_requests WHERE id=?", (request_id,)).fetchone()
        if req is None:
            raise not_found()
        if req["status"] != "arrived":
            raise conflict("not_arrived", "STATE_CONFLICT")
        conn.execute("UPDATE visit_tokens SET revoked_at=? WHERE request_id=? AND purpose='join' "
                     "AND consumed_at IS NULL AND revoked_at IS NULL", (db_time(now), request_id))
        token, _ = tokens.issue(conn, request_id, "join", JOIN_TTL, now)
    return {"join_url": f"/join/{token}", "expires_in": int(JOIN_TTL.total_seconds())}


def join_submit(conn: sqlite3.Connection, token: str, p: JoinSubmit, demo_mode: bool) -> dict:
    """현장 가입 완료. arrived+미사용 토큰+본인 번호+동의가 모두 맞을 때만 사용자 연결·토큰 소진을 원자 처리한다.

    가입만으로 요청을 done으로 바꾸지 않는다(완료는 온달 체크아웃이 결정한다)."""
    row = tokens.lookup(conn, token, "join", allow_consumed=False)
    if row is None:
        raise ApiError(404, "JOIN_TOKEN_INVALID", "쓸 수 없는 가입 링크입니다.")
    require_consent(p.consent, need_location_activity=False)
    verify_challenge(conn, p.challenge_id, p.phone, p.code, demo_mode)  # 별도 트랜잭션(401 INVALID_CODE)
    now, loc = clock.now(), p.location
    now_db = db_time(now)
    with transaction(conn):
        row = tokens.lookup(conn, token, "join", allow_consumed=False)  # 잠근 뒤 재확인(이중 제출 방지)
        if row is None:
            raise ApiError(404, "JOIN_TOKEN_INVALID", "쓸 수 없는 가입 링크입니다.")
        req = conn.execute("SELECT * FROM help_requests WHERE id=?", (row["request_id"],)).fetchone()
        senior = conn.execute("SELECT * FROM seniors WHERE id=?", (req["senior_id"],)).fetchone()
        if req["status"] != "arrived" or senior["user_id"] is not None:
            raise ApiError(409, "PHONE_OR_STATE_CONFLICT", "지금은 가입을 마칠 수 없습니다.")
        if senior["contact_phone"] is not None and senior["contact_phone"] != p.phone:
            raise ApiError(409, "PHONE_OR_STATE_CONFLICT", "신청할 때 적은 번호와 다릅니다.")
        taken = (conn.execute("SELECT 1 FROM users WHERE phone=?", (p.phone,)).fetchone() is not None
                 or conn.execute("SELECT 1 FROM seniors WHERE contact_phone=? AND id<>?",
                                 (p.phone, senior["id"])).fetchone() is not None)
        if taken:
            raise ApiError(409, "PHONE_OR_STATE_CONFLICT", "이미 가입된 번호입니다.")
        user_id = str(uuid.uuid4())
        conn.execute("INSERT INTO users(id,role,phone,name,consent_json,consented_at,created_at) "
                     "VALUES(?,?,?,?,?,?,?)",
                     (user_id, "elder", p.phone, p.name, consent_json(p.consent), now_db, now_db))
        conn.execute("UPDATE seniors SET user_id=?, name=?, birth_year=?, contact_phone=?, dong_code=?, address=?, "
                     "lat=?, lng=?, coordinate_source=?, join_helper_id=?, consented_at=? WHERE id=?",
                     (user_id, p.name, p.birth_year, p.phone, loc.dong_code, loc.address, loc.lat, loc.lng,
                      loc.coordinate_source, req["ondal_id"], now_db, senior["id"]))
        cur = conn.execute("UPDATE visit_tokens SET consumed_at=? WHERE id=? AND consumed_at IS NULL "
                           "AND revoked_at IS NULL", (now_db, row["id"]))
        if cur.rowcount != 1:
            raise ApiError(404, "JOIN_TOKEN_INVALID", "쓸 수 없는 가입 링크입니다.")
        session_token, expires = create_session(conn, user_id, now)
    user = conn.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
    return {"result": "authenticated", "access_token": session_token, "token_type": "bearer",
            "expires_at": clock.to_api(expires), "user": session_user(conn, user)}

