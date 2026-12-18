"""G1-1 추천(REQUEST-RECOMMEND)과 지정(REQUEST-SELECT). 후보 규칙은 matching.py 한 곳만 쓴다."""
from __future__ import annotations

import sqlite3
import uuid

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.schemas.requests import SelectRequest
from backend.services import clock, matching
from backend.services.dto import ondal_card_dict, status_dto
from backend.services.permissions import Actor, require_consent, require_request_access
from backend.services.requests import conflict


def _require_waiting(req) -> None:
    if req["status"] != "waiting":
        raise conflict("not_waiting")


def recommendations(conn: sqlite3.Connection, actor: Actor, request_id: str) -> list[dict]:
    """waiting에서만. 최대 3명. 카드에는 phone/상세 주소/좌표 없음. recommended 이벤트는 요청당 1회만 기록한다."""
    req, senior, relation = require_request_access(conn, actor, request_id)
    require_consent(actor, relation)
    _require_waiting(req)
    picked = matching.recommend(conn, req, senior)
    now = clock.now()
    if picked and req["ondal_id"] is None:
        with transaction(conn):  # event_server_once가 중복을 막는다. 이미 있으면 무시(INSERT OR IGNORE)
            conn.execute("INSERT OR IGNORE INTO event_logs(id,request_id,actor_user_id,event_type,server_at,is_seed) "
                         "VALUES(?,?,?,'recommended',?,0)",
                         (str(uuid.uuid4()), request_id, actor.user["id"] if actor.user else None, db_time(now)))
    recorded = conn.execute("SELECT server_at FROM event_logs WHERE request_id=? AND event_type='recommended'",
                            (request_id,)).fetchone()
    recommended_at = clock.to_api(clock.from_db(recorded["server_at"])) if recorded else clock.to_api(now)
    out = []
    for c in picked:
        card = ondal_card_dict(c.row, c.name, {})
        card["category_experience"] = _experience_of(conn, c.row["id"])
        out.append({"ondal": card, "distance_km": round(c.distance_km, 2), "score": round(c.score, 2),
                    "reasons": matching.explain(c), "badges": matching.badges(c.row), "recommended_at": recommended_at})
    return out


def _experience_of(conn: sqlite3.Connection, ondal_id: str) -> dict[str, int]:
    from backend.services.dto import category_experience
    return category_experience(conn, [ondal_id])[ondal_id]


def select_ondal(conn: sqlite3.Connection, actor: Actor, request_id: str, p: SelectRequest) -> dict:
    req, senior, relation = require_request_access(conn, actor, request_id)
    require_consent(actor, relation)
    if p.source != "recommendation":
        # 역공고 지원자 지정은 G3(RECRUIT-*)에서 지원 상태·공고 마감과 함께 구현한다. 지금은 열린 지원이 없다.
        raise ApiError(400, "CANDIDATE_INELIGIBLE", "역공고 지원자 지정은 아직 지원되지 않습니다.",
                       {"reason": "no_open_application"})
    now, ondal_id = clock.now(), str(p.ondal_id)
    now_db = db_time(now)
    with transaction(conn):
        req = conn.execute("SELECT * FROM help_requests WHERE id=?", (request_id,)).fetchone()
        _require_waiting(req)
        if req["version"] != p.expected_version:
            raise conflict("version_mismatch")
        if req["ondal_id"] is not None:
            raise conflict("already_selected")
        why = matching.ineligible_reasons(conn, req, senior, ondal_id)
        if why:
            raise ApiError(400, "CANDIDATE_INELIGIBLE", "지정할 수 없는 온달입니다.", {"reasons": why})
        cur = conn.execute(
            "UPDATE help_requests SET ondal_id=?, selected_at=?, version=version+1 "
            "WHERE id=? AND status='waiting' AND ondal_id IS NULL AND version=?",
            (ondal_id, now_db, request_id, p.expected_version))
        if cur.rowcount != 1:
            raise conflict("concurrent_update")
        conn.execute("INSERT INTO event_logs(id,request_id,actor_user_id,event_type,server_at,metadata_json,is_seed) "
                     "VALUES(?,?,?,'selected',?,?,0)",
                     (str(uuid.uuid4()), request_id, actor.user["id"] if actor.user else None, now_db,
                      '{"source":"recommendation"}'))
        # 열린 역공고가 있으면 마감(지원자 상태 closed). 공고 테이블은 G3 전까지 비어 있을 수 있다.
        conn.execute("UPDATE recruitment_applications SET status='closed', updated_at=? "
                     "WHERE status='applied' AND recruitment_id IN "
                     "(SELECT id FROM recruitment_posts WHERE request_id=? AND status='open')", (now_db, request_id))
        conn.execute("UPDATE recruitment_posts SET status='closed', closed_at=? WHERE request_id=? AND status='open'",
                     (now_db, request_id))
    return status_dto(conn, conn.execute("SELECT * FROM help_requests WHERE id=?", (request_id,)).fetchone())
