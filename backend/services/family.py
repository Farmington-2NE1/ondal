"""G2 가족 연결: FAMILY-CREATE/UPDATE/LIST와 가입·대리 등록 흐름의 pending 연결 생성.

보호자 연결은 항상 pending으로 시작하고 어르신 본인이 승인해야 효력이 생긴다(센터가 대신 승인하지 않는다).
pending은 24시간 뒤 expired다. 승인 전 보호자에게는 어르신 상세(주소·전화·생년)를 주지 않는다.
"""
from __future__ import annotations

import sqlite3
import uuid
from datetime import timedelta

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.schemas.family import FamilyCreate
from backend.services import clock
from backend.services.dto import connection_dto, mask_name, senior_dto
from backend.services.permissions import SELF, Actor, forbidden, not_found, senior_relation

FAMILY_TTL = timedelta(hours=24)
OPEN_STATUSES = ("pending", "approved")


def create_pending(conn: sqlite3.Connection, senior_id: str, guardian_phone: str, relation: str,
                   now, now_db: str) -> str:
    """호출자의 트랜잭션 안에서 pending 연결을 만든다. 보호자 계정이 이미 있으면 붙여 두되 승인은 별도다."""
    guardian = conn.execute("SELECT id FROM users WHERE phone=? AND role='guardian'", (guardian_phone,)).fetchone()
    connection_id = str(uuid.uuid4())
    conn.execute("INSERT INTO family_connections(id,guardian_user_id,guardian_phone,senior_id,relation,status,"
                 "expires_at,created_at) VALUES(?,?,?,?,?,'pending',?,?)",
                 (connection_id, guardian["id"] if guardian else None, guardian_phone, senior_id, relation,
                  db_time(now + FAMILY_TTL), now_db))
    return connection_id


def expire_pending(conn: sqlite3.Connection, ids: list[str], now_db: str) -> None:
    """24시간이 지난 pending을 expired로 표시한다. 만료 판정은 서버 시각으로만 한다."""
    if not ids:
        return
    marks = ",".join("?" * len(ids))
    with transaction(conn):
        conn.execute(f"UPDATE family_connections SET status='expired' "
                     f"WHERE id IN ({marks}) AND status='pending' AND expires_at<=?",
                     (*ids, now_db))


def request_connection(conn: sqlite3.Connection, actor: Actor, p: FamilyCreate) -> dict:
    user = actor.user
    if user is None or user["role"] != "guardian":
        raise forbidden("guardian_required")
    senior = conn.execute("SELECT id FROM seniors WHERE contact_phone=?", (p.senior_phone,)).fetchone()
    if senior is None:
        raise ApiError(404, "SENIOR_NOT_FOUND", "아직 가입하지 않은 어르신입니다.")
    now = clock.now()
    with transaction(conn):
        exists = conn.execute(
            "SELECT 1 FROM family_connections WHERE senior_id=? AND status IN ('pending','approved') "
            "AND (guardian_user_id=? OR guardian_phone=?)", (senior["id"], user["id"], user["phone"])).fetchone()
        if exists is not None:
            raise ApiError(409, "CONNECTION_EXISTS", "이미 연결을 요청한 어르신입니다.")
        # guardian_phone은 요청한 보호자 본인의 번호다(어르신 번호가 아니다). 계정이 있으면 바로 붙여 둔다.
        connection_id = create_pending(conn, senior["id"], user["phone"], p.relation, now, db_time(now))
        row = conn.execute("SELECT * FROM family_connections WHERE id=?", (connection_id,)).fetchone()
    return connection_dto(row)


def update_connection(conn: sqlite3.Connection, actor: Actor, connection_id: str, action: str) -> dict:
    """approve/reject는 어르신 본인만(pending·미만료), revoke는 승인 당사자(어르신 본인 또는 그 보호자)만."""
    row = conn.execute("SELECT * FROM family_connections WHERE id=?", (connection_id,)).fetchone()
    if row is None:
        raise not_found()
    now = clock.now()
    if row["status"] == "pending" and row["expires_at"] <= db_time(now):
        expire_pending(conn, [row["id"]], db_time(now))  # 만료 표시는 커밋한 뒤 알린다
        raise ApiError(409, "CONNECTION_EXPIRED", "연결 요청이 만료되었습니다. 다시 요청해 주세요.")
    senior = conn.execute("SELECT * FROM seniors WHERE id=?", (row["senior_id"],)).fetchone()
    is_senior_self = senior_relation(conn, actor, senior) == SELF
    user = actor.user
    is_guardian = user is not None and row["guardian_user_id"] == user["id"]

    if action in ("approve", "reject"):
        if not is_senior_self:
            raise forbidden("senior_required")
        if row["status"] != "pending":
            raise ApiError(409, "STATE_CONFLICT", "이미 처리된 연결입니다.")
        status = "approved" if action == "approve" else "rejected"
    else:  # revoke
        if not (is_senior_self or is_guardian):
            raise forbidden("party_required")
        if row["status"] not in OPEN_STATUSES:
            raise ApiError(409, "STATE_CONFLICT", "끊을 수 있는 연결이 아닙니다.")
        status = "revoked"

    with transaction(conn):
        cur = conn.execute("UPDATE family_connections SET status=?, responded_at=? WHERE id=? AND status=?",
                           (status, db_time(now), connection_id, row["status"]))
        if cur.rowcount != 1:
            raise ApiError(409, "STATE_CONFLICT", "연결 상태가 바뀌었습니다. 다시 조회해 주세요.")
        row = conn.execute("SELECT * FROM family_connections WHERE id=?", (connection_id,)).fetchone()
    return connection_dto(row)


def _select_rows(conn: sqlite3.Connection, actor: Actor) -> list:
    user = actor.user
    if user is None or user["role"] not in ("elder", "guardian"):
        raise forbidden("elder_or_guardian_required")
    if user["role"] == "elder":
        return conn.execute("SELECT * FROM family_connections WHERE senior_id IN "
                            "(SELECT id FROM seniors WHERE user_id=?) ORDER BY created_at DESC, id",
                            (user["id"],)).fetchall()
    return conn.execute("SELECT * FROM family_connections WHERE guardian_user_id=? ORDER BY created_at DESC, id",
                        (user["id"],)).fetchall()


def list_connections(conn: sqlite3.Connection, actor: Actor, status: str | None) -> list[dict]:
    """어르신은 자기 앞으로 온 연결, 보호자는 자기가 요청한 연결을 본다. 승인 전 보호자에게는 가린 이름만 준다."""
    rows = _select_rows(conn, actor)
    expire_pending(conn, [r["id"] for r in rows], db_time(clock.now()))
    rows = _select_rows(conn, actor)  # 만료 반영 후 다시 읽는다
    out = []
    for row in rows:
        if status is not None and row["status"] != status:
            continue
        senior = conn.execute("SELECT * FROM seniors WHERE id=?", (row["senior_id"],)).fetchone()
        if actor.user["role"] == "elder" or row["status"] == "approved":
            view = senior_dto(senior)
        else:
            view = {"id": senior["id"], "display_name": mask_name(senior["name"])}
        out.append(connection_dto(row, view))
    return out

