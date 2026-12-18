"""G3 Block management: BLOCK-CREATE, BLOCK-LIST, BLOCK-DELETE."""
from __future__ import annotations

import sqlite3
import uuid

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.services import clock
from backend.services.permissions import forbidden, not_found


def _done_pair_exists(conn: sqlite3.Connection, senior_id: str, ondal_id: str) -> bool:
    row = conn.execute(
        "SELECT 1 FROM help_requests WHERE status='done' AND senior_id=? AND ondal_id=? LIMIT 1",
        (senior_id, ondal_id),
    ).fetchone()
    return row is not None


def _profile_id_by_user(conn: sqlite3.Connection, actor_user_id: str) -> tuple[str | None, str | None]:
    user = conn.execute("SELECT role FROM users WHERE id=?", (actor_user_id,)).fetchone()
    if user is None or user["role"] not in ("elder", "ondal"):
        return None, None
    if user["role"] == "elder":
        row = conn.execute("SELECT id FROM seniors WHERE user_id=?", (actor_user_id,)).fetchone()
        return (row["id"] if row else None), None
    row = conn.execute("SELECT id FROM ondals WHERE user_id=?", (actor_user_id,)).fetchone()
    return None, (row["id"] if row else None)


def create_block(conn: sqlite3.Connection, actor, target_type: str, target_id: str) -> dict:
    """BLOCK-CREATE. target_type은 'elder'|'ondal'. 완료 참여 관계가 있어야 한다."""
    if target_type not in ("elder", "ondal"):
        raise ApiError(400, "VALIDATION_ERROR", "target_type은 'elder' 또는 'ondal'이어야 합니다.",
                       {"target_type": target_type})
    if actor.user is None:
        raise forbidden()
    role = actor.user["role"]
    if role not in ("elder", "ondal"):
        raise forbidden()
    target_is_ondal = target_type == "ondal"
    target_is_elder = target_type == "elder"
    if target_is_ondal:
        target = conn.execute("SELECT * FROM ondals WHERE id=?", (target_id,)).fetchone()
    else:
        target = conn.execute("SELECT * FROM seniors WHERE id=?", (target_id,)).fetchone()
    if target is None:
        raise not_found()
    actor_sid, actor_oid = _profile_id_by_user(conn, actor.user["id"])
    senior_id = target_id if target_is_elder else actor_sid
    ondal_id = target_id if target_is_ondal else actor_oid
    if senior_id is None or ondal_id is None or not _done_pair_exists(conn, senior_id, ondal_id):
        raise forbidden("no_completed_participation")
    now_db = db_time(clock.now())
    with transaction(conn):
        existing = conn.execute(
            "SELECT * FROM blocks WHERE senior_id=? AND ondal_id=? AND set_by_user_id=?",
            (senior_id, ondal_id, actor.user["id"]),
        ).fetchone()
        if existing is not None:
            return {"id": existing["id"], "target_type": target_type, "target_id": target_id}
        block_id = str(uuid.uuid4())
        conn.execute(
            "INSERT INTO blocks(id,senior_id,ondal_id,set_by_user_id,created_at) VALUES(?,?,?,?,?)",
            (block_id, senior_id, ondal_id, actor.user["id"], now_db),
        )
    return {"id": block_id, "target_type": target_type, "target_id": target_id}


def list_blocks(conn: sqlite3.Connection, actor) -> list[dict]:
    """BLOCK-LIST. 본인이 설정한 차단만, 설정자 기준으로."""
    if actor.user is None:
        raise forbidden()
    role = actor.user["role"]
    rows = conn.execute(
        "SELECT * FROM blocks WHERE set_by_user_id=? ORDER BY created_at DESC",
        (actor.user["id"],),
    ).fetchall()
    out = []
    for r in rows:
        if role == "elder":
            target_type, target_id = "ondal", r["ondal_id"]
            row = conn.execute(
                "SELECT u.name FROM ondals o JOIN users u ON u.id=o.user_id WHERE o.id=?",
                (target_id,),
            ).fetchone()
        else:
            target_type, target_id = "elder", r["senior_id"]
            row = conn.execute("SELECT name FROM seniors WHERE id=?", (target_id,)).fetchone()
        out.append({
            "id": r["id"],
            "target_type": target_type,
            "target_id": target_id,
            "display_name": row["name"] if row else None,
        })
    return out


def delete_block(conn: sqlite3.Connection, actor, block_id: str) -> None:
    """BLOCK-DELETE. 설정자만 삭제한다."""
    if actor.user is None:
        raise forbidden()
    with transaction(conn):
        row = conn.execute("SELECT * FROM blocks WHERE id=?", (block_id,)).fetchone()
        if row is None:
            raise not_found()
        if row["set_by_user_id"] != actor.user["id"]:
            raise forbidden()
        conn.execute("DELETE FROM blocks WHERE id=?", (block_id,))