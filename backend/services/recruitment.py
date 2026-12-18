"""G3 역공고: RECRUIT-CREATE/LIST/APPLY/APPLICANTS."""
from __future__ import annotations

import sqlite3
import uuid
from datetime import timedelta

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.services import clock, matching
from backend.services.dto import api_time, category_experience, ondal_card_dict
from backend.services.permissions import (
    Actor,
    forbidden,
    not_found,
    require_consent,
    require_request_access,
)
from backend.services.requests import conflict

DEFAULT_TTL = timedelta(hours=24)


def _request_row(conn: sqlite3.Connection, request_id: str):
    return conn.execute("SELECT * FROM help_requests WHERE id=?", (request_id,)).fetchone()


def _post_row(conn: sqlite3.Connection, recruitment_id: str):
    return conn.execute("SELECT * FROM recruitment_posts WHERE id=?", (recruitment_id,)).fetchone()


def close_expired_posts(conn: sqlite3.Connection) -> None:
    """만료 시각이 지난 open 공고를 일괄 마감한다(지원 applied -> closed, 공고 open -> expired)."""
    now_db = db_time(clock.now())
    with transaction(conn):
        conn.execute(
            "UPDATE recruitment_applications SET status='closed', updated_at=? "
            "WHERE status='applied' AND recruitment_id IN "
            "(SELECT id FROM recruitment_posts WHERE status='open' AND expires_at<=?)",
            (now_db, now_db),
        )
        conn.execute(
            "UPDATE recruitment_posts SET status='expired', closed_at=? "
            "WHERE status='open' AND expires_at<=?",
            (now_db, now_db),
        )


def _applied_count(conn: sqlite3.Connection, recruitment_id: str) -> int:
    return conn.execute(
        "SELECT count(*) FROM recruitment_applications WHERE recruitment_id=? AND status='applied'",
        (recruitment_id,),
    ).fetchone()[0]


def _post_dto(conn: sqlite3.Connection, post_id: str, request_id: str, status: str, req, distance_km) -> dict:
    """공고 카드. category·시간·행정동·거리·차량 조건만 싣는다(민감 필드 금지)."""
    return {
        "id": post_id,
        "request_id": request_id,
        "status": status,
        "category": req["category"],
        "scheduled_at": api_time(req["scheduled_at"]),
        "duration_minutes": req["duration_minutes"],
        "dong_code": req["meeting_dong_code"],
        "distance_km": distance_km,
        "need_car": bool(req["need_car"]),
        "need_wheelchair": bool(req["need_wheelchair"]),
        "application_count": _applied_count(conn, post_id),
    }


def _home_to_meeting_km(senior, req) -> float | None:
    coords = (senior["lat"], senior["lng"], req["meeting_lat"], req["meeting_lng"])
    if None in coords:
        return None
    return round(matching.haversine_km(*coords), 2)


def recruit_create(conn: sqlite3.Connection, actor: Actor, request_id: str, p) -> dict:
    """RECRUIT-CREATE: 요청 관리권자가 open 공고를 연다. 요청당 open 공고는 1개."""
    request_id = str(request_id)
    _, senior, relation = require_request_access(conn, actor, request_id)
    require_consent(actor, relation)
    close_expired_posts(conn)
    expected_version = p.expected_version if hasattr(p, "expected_version") else p["expected_version"]
    now = clock.now()
    now_db = db_time(now)
    with transaction(conn):
        req_row = _request_row(conn, request_id)
        if req_row is None:
            raise not_found("요청이 없습니다.")
        if req_row["status"] != "waiting" or req_row["ondal_id"] is not None:
            raise ApiError(409, "STATE_CONFLICT", "대기 중·미지정 요청만 공고를 열 수 있습니다.", {"state": req_row["status"]})
        if req_row["version"] != expected_version:
            raise conflict("version_mismatch")
        existing = conn.execute(
            "SELECT id FROM recruitment_posts WHERE request_id=? AND status='open'",
            (request_id,),
        ).fetchone()
        if existing is not None:
            raise ApiError(409, "RECRUITMENT_ALREADY_OPEN", "이미 열린 역공고가 있습니다.", {"recruitment_id": existing["id"]})
        post_id = str(uuid.uuid4())
        ttl = min(now + DEFAULT_TTL, clock.from_db(req_row["scheduled_at"])) if req_row["scheduled_at"] else now + DEFAULT_TTL
        conn.execute(
            "INSERT INTO recruitment_posts(id,request_id,status,created_at,expires_at) VALUES(?,?,?,?,?)",
            (post_id, request_id, "open", now_db, db_time(ttl)),
        )
    return _post_dto(conn, post_id, request_id, "open", req_row, _home_to_meeting_km(senior, req_row))


def recruit_list(conn: sqlite3.Connection, actor: Actor, ondal_id: str) -> list[dict]:
    """RECRUIT-LIST: 본인 온달에게 필수 조건 통과한 open 공고만 보여준다."""
    ondal_id = str(ondal_id)
    if actor.user is None or actor.user["role"] != "ondal":
        raise forbidden()
    profile = conn.execute("SELECT * FROM ondals WHERE id=?", (ondal_id,)).fetchone()
    if profile is None:
        raise not_found("온달이 없습니다.")
    if profile["user_id"] != actor.user["id"]:
        raise forbidden()
    close_expired_posts(conn)
    now_db = db_time(clock.now())
    rows = conn.execute(
        "SELECT * FROM recruitment_posts WHERE status='open' AND expires_at > ? ORDER BY created_at ASC",
        (now_db,),
    ).fetchall()
    out = []
    for post in rows:
        req = _request_row(conn, post["request_id"])
        if req is None or req["status"] != "waiting" or req["ondal_id"] is not None:
            continue
        senior = conn.execute("SELECT * FROM seniors WHERE id=?", (req["senior_id"],)).fetchone()
        if senior is None:
            continue
        evaluated = matching.evaluate(conn, req, senior, only=ondal_id)
        if not evaluated or evaluated[0].reasons:
            continue
        dist = round(evaluated[0].distance_km, 2) if evaluated[0].distance_km is not None else None
        out.append(_post_dto(conn, post["id"], post["request_id"], post["status"], req, dist))
    return out


def recruit_apply(conn: sqlite3.Connection, actor: Actor, recruitment_id: str, p) -> dict:
    """RECRUIT-APPLY: 지원/철회 upsert. 같은 행, 재지원 허용, 수락은 아님."""
    recruitment_id = str(recruitment_id)
    if actor.user is None or actor.user["role"] != "ondal":
        raise forbidden()
    ondal = conn.execute("SELECT * FROM ondals WHERE user_id=?", (actor.user["id"],)).fetchone()
    if ondal is None:
        raise forbidden()
    close_expired_posts(conn)
    action = p.action if hasattr(p, "action") else p["action"]
    now_db = db_time(clock.now())
    with transaction(conn):
        post = _post_row(conn, recruitment_id)
        if post is None:
            raise not_found("공고가 없습니다.")
        if post["status"] != "open":
            raise ApiError(409, "STATE_CONFLICT", "마감된 공고입니다.", {"status": post["status"]})
        req = _request_row(conn, post["request_id"])
        if req is None or req["status"] != "waiting" or req["ondal_id"] is not None:
            raise ApiError(409, "STATE_CONFLICT", "대기 중 요청이 아닙니다.", None)
        senior = conn.execute("SELECT * FROM seniors WHERE id=?", (req["senior_id"],)).fetchone()
        if action == "apply":
            why = matching.ineligible_reasons(conn, req, senior, ondal["id"])
            if why:
                raise ApiError(400, "CANDIDATE_INELIGIBLE", "지원 조건을 만족하지 않습니다.", {"reasons": why})
            conn.execute(
                "INSERT INTO recruitment_applications(id,recruitment_id,ondal_id,status,created_at,updated_at) "
                "VALUES(?,?,?,'applied',?,?) ON CONFLICT(recruitment_id,ondal_id) "
                "DO UPDATE SET status='applied', updated_at=excluded.updated_at",
                (str(uuid.uuid4()), recruitment_id, ondal["id"], now_db, now_db),
            )
            app_status = "applied"
        else:
            conn.execute(
                "UPDATE recruitment_applications SET status='withdrawn', updated_at=? "
                "WHERE recruitment_id=? AND ondal_id=? AND status='applied'",
                (now_db, recruitment_id, ondal["id"]),
            )
            app_status = "withdrawn"
    return {"status": app_status, "recruitment_id": recruitment_id, "ondal_id": ondal["id"]}


def recruit_applicants(conn: sqlite3.Connection, actor: Actor, recruitment_id: str) -> list[dict]:
    """RECRUIT-APPLICANTS: 유효 지원만, 필수 조건 재검증, 추천과 동일한 정렬."""
    recruitment_id = str(recruitment_id)
    close_expired_posts(conn)
    post = _post_row(conn, recruitment_id)
    if post is None:
        raise not_found("공고가 없습니다.")
    req, senior, _ = require_request_access(conn, actor, post["request_id"])
    rows = conn.execute(
        "SELECT * FROM recruitment_applications WHERE recruitment_id=? AND status='applied'",
        (recruitment_id,),
    ).fetchall()
    applied_by_ondal = {app["ondal_id"]: app for app in rows}
    if not applied_by_ondal:
        return []
    evaluated = matching.evaluate(conn, req, senior)
    eligible = [c for c in evaluated if not c.reasons and c.row["id"] in applied_by_ondal]
    eligible.sort(key=lambda c: (-c.score, c.distance_km if c.distance_km is not None else 9999.0, c.row["id"]))
    exp_map = category_experience(conn, [c.row["id"] for c in eligible])
    out = []
    for c in eligible:
        ondal = c.row
        app = applied_by_ondal[ondal["id"]]
        card = ondal_card_dict(ondal, ondal["user_name"], exp_map.get(ondal["id"], 0))
        out.append({
            "ondal": card,
            "applied_at": api_time(app["updated_at"]),
            "distance_km": round(c.distance_km, 2) if c.distance_km is not None else None,
        })
    return out