"""G1-3 센터 대리 등록(SENIOR-CREATE). 등록 센터는 세션에서만 결정하고 body를 믿지 않는다.

senior.user_id=null, signup_path=proxy, registered_center_id=센터. 비상연락처가 있으면 가족 연결을 pending으로 만든다
(자동 승인 없음, 24시간 만료). 중복 번호는 409 DUPLICATE_SENIOR이며 같은 센터가 등록한 경우에만 기존 senior_id를 알려 준다.
"""
from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import timedelta

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.schemas.seniors import SeniorCreate
from backend.services import clock
from backend.services.dto import senior_dto
from backend.services.permissions import Actor, forbidden

CONNECTION_TTL = timedelta(hours=24)


def _invalid(field: str, reason: str) -> ApiError:
    return ApiError(400, "VALIDATION_ERROR", "입력 내용을 확인해 주세요.", {"field": field, "reason": reason})


def register(conn: sqlite3.Connection, actor: Actor, p: SeniorCreate) -> dict:
    user = actor.user
    center = None
    if user is not None and user["role"] == "center":
        center = conn.execute("SELECT id FROM centers WHERE user_id=?", (user["id"],)).fetchone()
    if center is None:
        raise forbidden()
    if not p.id_checked:
        raise _invalid("id_checked", "required")
    if p.phone is None and p.emergency_contact is None:
        raise ApiError(400, "EMERGENCY_CONTACT_REQUIRED", "휴대폰이 없으면 비상연락처가 필요합니다.")
    loc = p.location
    if conn.execute("SELECT 1 FROM public_dong_stats WHERE dong_code=?", (loc.dong_code,)).fetchone() is None:
        raise _invalid("location.dong_code", "unknown_dong")
    now = clock.now()
    now_db, senior_id = db_time(now), str(uuid.uuid4())
    emergency = None if p.emergency_contact is None else json.dumps(
        p.emergency_contact.model_dump(), ensure_ascii=False, separators=(",", ":"))
    with transaction(conn):
        if p.phone is not None:
            dup = conn.execute("SELECT id, registered_center_id FROM seniors WHERE contact_phone=?", (p.phone,)).fetchone()
            account = conn.execute("SELECT 1 FROM users WHERE phone=?", (p.phone,)).fetchone()
            if dup is not None or account is not None:
                same_center = dup is not None and dup["registered_center_id"] == center["id"]
                raise ApiError(409, "DUPLICATE_SENIOR", "이미 등록된 번호입니다.",
                               {"senior_id": dup["id"]} if same_center else None)
        conn.execute(
            "INSERT INTO seniors(id,user_id,name,birth_year,contact_phone,disability,dong_code,address,lat,lng,"
            "coordinate_source,emergency_json,signup_path,registered_center_id,join_helper_id,consented_at,created_at) "
            "VALUES(?,NULL,?,?,?,NULL,?,?,?,?,?,?,'proxy',?,NULL,NULL,?)",
            (senior_id, p.name, p.birth_year, p.phone, loc.dong_code, loc.address, loc.lat, loc.lng,
             loc.coordinate_source, emergency, center["id"], now_db))
        connection_status = None
        if p.emergency_contact is not None:
            guardian = conn.execute("SELECT id FROM users WHERE phone=? AND role='guardian'",
                                    (p.emergency_contact.phone,)).fetchone()
            conn.execute("INSERT INTO family_connections(id,guardian_user_id,guardian_phone,senior_id,relation,status,"
                         "expires_at,created_at) VALUES(?,?,?,?,?,'pending',?,?)",
                         (str(uuid.uuid4()), guardian["id"] if guardian else None, p.emergency_contact.phone, senior_id,
                          p.emergency_contact.relation, db_time(now + CONNECTION_TTL), now_db))
            connection_status = "pending"
    row = conn.execute("SELECT * FROM seniors WHERE id=?", (senior_id,)).fetchone()
    return {"senior": senior_dto(row), "connection_status": connection_status}
