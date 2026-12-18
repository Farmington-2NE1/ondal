"""G1-1 요청 서비스: 어르신 조회(SENIOR-DETAIL/ACTIVE)와 요청 생성(REQUEST-CREATE).

권한은 permissions.py, 응답 조립은 dto.py를 공유한다. 추천/지정은 selection.py.
상태 변경은 BEGIN IMMEDIATE 한 트랜잭션(INSERT/UPDATE + event_logs)이다.
"""
from __future__ import annotations

import secrets
import sqlite3
import uuid
from datetime import timedelta

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.schemas.requests import RequestCreate
from backend.services import clock
from backend.services.dto import request_dto, senior_dto
from backend.services.permissions import (Actor, forbidden, require_consent, require_senior_access,
                                          requested_by_for)
from backend.services.session import hash_token

PAST_GRACE = timedelta(minutes=5)
SHARE_TTL = timedelta(days=7)
ACTIVE_STATUSES = ("waiting", "accepted", "moving", "arrived")
_ACTIVE_MARKS = ",".join("?" * len(ACTIVE_STATUSES))


def invalid(field: str, reason: str) -> ApiError:
    return ApiError(400, "MISSING_FIELDS_OR_UNSUPPORTED", "요청 내용을 확인해 주세요.", {"field": field, "reason": reason})


def conflict(reason: str, code: str = "STATE_OR_VERSION_CONFLICT") -> ApiError:
    return ApiError(409, code, "요청 상태가 변경되었습니다. 다시 조회해 주세요.", {"reason": reason})


def get_senior(conn: sqlite3.Connection, actor: Actor, senior_id: str) -> dict:
    senior, _ = require_senior_access(conn, actor, senior_id)
    return senior_dto(senior)


def get_active_request(conn: sqlite3.Connection, actor: Actor, senior_id: str) -> dict | None:
    senior, _ = require_senior_access(conn, actor, senior_id)
    row = conn.execute(f"SELECT * FROM help_requests WHERE senior_id=? AND status IN ({_ACTIVE_MARKS})",
                       (senior_id, *ACTIVE_STATUSES)).fetchone()
    return None if row is None else request_dto(conn, row, senior)


def _same_content(row, p: RequestCreate, actor_id: str) -> bool:
    m = p.meeting
    return (row["senior_id"] == str(p.senior_id) and row["created_by_user_id"] == actor_id
            and row["requested_by"] == p.requested_by and row["draft_id"] == (str(p.draft_id) if p.draft_id else None)
            and row["category"] == p.category and row["scheduled_at"] == db_time(p.scheduled_at)
            and row["duration_minutes"] == p.duration_minutes and row["meeting_dong_code"] == m.dong_code
            and row["meeting_address"] == m.address and row["meeting_lat"] == m.lat and row["meeting_lng"] == m.lng
            and row["meeting_coordinate_source"] == m.coordinate_source and row["meeting_mode"] == m.mode
            and bool(row["need_car"]) == p.need_car and bool(row["need_wheelchair"]) == p.need_wheelchair
            and row["notes"] == p.notes and row["extra_category"] == p.extra_category)


def _replay(conn, row, senior, p: RequestCreate, actor_id: str) -> dict:
    """같은 client_request_id: 동일 내용이면 기존 결과, 다르면 409.
    share 토큰은 해시만 저장하므로 재전송 응답의 share_url은 null이다(새 링크는 REQUEST-SHARE-TOKEN)."""
    if not _same_content(row, p, actor_id):
        raise conflict("client_request_id_reused", "IDEMPOTENCY_CONFLICT")
    return {"request": request_dto(conn, row, senior), "share_url": None}


def _validate(conn: sqlite3.Connection, p: RequestCreate, senior, now) -> None:
    if p.extra_category == "first_visit":
        raise invalid("extra_category", "first_visit_not_allowed")
    if p.scheduled_at < now - PAST_GRACE:
        raise invalid("scheduled_at", "in_the_past")
    if conn.execute("SELECT 1 FROM public_dong_stats WHERE dong_code=?", (p.meeting.dong_code,)).fetchone() is None:
        raise invalid("meeting.dong_code", "unknown_dong")
    if p.draft_id is not None and conn.execute("SELECT 1 FROM ai_drafts WHERE id=? AND senior_id=?",
                                               (str(p.draft_id), senior["id"])).fetchone() is None:
        raise invalid("draft_id", "unknown_draft")


def create_request(conn: sqlite3.Connection, actor: Actor, p: RequestCreate) -> dict:
    senior, relation = require_senior_access(conn, actor, str(p.senior_id))
    require_consent(actor, relation)  # 동의 전 본인 직접 요청 차단(센터/승인 보호자 대리는 허용)
    if p.requested_by == "applicant":
        raise invalid("requested_by", "applicant_not_allowed")  # 방문 신청은 VISIT-CREATE
    if requested_by_for(relation) != p.requested_by:
        raise forbidden("requested_by_mismatch")  # 요청자는 body가 아니라 세션 관계로 결정한다
    actor_id, cid, now = actor.user["id"], str(p.client_request_id), clock.now()

    existing = conn.execute("SELECT * FROM help_requests WHERE client_request_id=?", (cid,)).fetchone()
    if existing is not None:
        return _replay(conn, existing, senior, p, actor_id)
    _validate(conn, p, senior, now)

    request_id, token = str(uuid.uuid4()), secrets.token_urlsafe(32)  # 256bit 난수, DB에는 해시만
    now_db, m = db_time(now), p.meeting
    existing = active = None
    with transaction(conn):
        existing = conn.execute("SELECT * FROM help_requests WHERE client_request_id=?", (cid,)).fetchone()
        if existing is None:
            active = conn.execute(f"SELECT id FROM help_requests WHERE senior_id=? AND status IN ({_ACTIVE_MARKS})",
                                  (senior["id"], *ACTIVE_STATUSES)).fetchone()
        if existing is None and active is None:
            conn.execute(
                "INSERT INTO help_requests(id,client_request_id,senior_id,created_by_user_id,requested_by,category,"
                "scheduled_at,duration_minutes,meeting_dong_code,meeting_address,meeting_lat,meeting_lng,"
                "meeting_coordinate_source,meeting_mode,need_car,need_wheelchair,notes,extra_category,status,version,"
                "created_at,draft_id,is_seed) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'waiting',1,?,?,0)",
                (request_id, cid, senior["id"], actor_id, p.requested_by, p.category, db_time(p.scheduled_at),
                 p.duration_minutes, m.dong_code, m.address, m.lat, m.lng, m.coordinate_source, m.mode,
                 int(p.need_car), int(p.need_wheelchair), p.notes, p.extra_category, now_db,
                 str(p.draft_id) if p.draft_id else None))
            conn.execute("INSERT INTO event_logs(id,request_id,actor_user_id,event_type,server_at,is_seed) "
                         "VALUES(?,?,?,'request_confirmed',?,0)", (str(uuid.uuid4()), request_id, actor_id, now_db))
            conn.execute("INSERT INTO visit_tokens(id,request_id,purpose,token_hash,created_at,expires_at) "
                         "VALUES(?,?,'share',?,?,?)",
                         (str(uuid.uuid4()), request_id, hash_token(token), now_db, db_time(now + SHARE_TTL)))
    if existing is not None:  # 동시 재전송이 먼저 커밋된 경우
        return _replay(conn, existing, senior, p, actor_id)
    if active is not None:
        raise ApiError(409, "ACTIVE_REQUEST_EXISTS", "이미 진행 중인 요청이 있습니다.", {"request_id": active["id"]})
    row = conn.execute("SELECT * FROM help_requests WHERE id=?", (request_id,)).fetchone()
    return {"request": request_dto(conn, row, senior), "share_url": f"/share/{token}"}

