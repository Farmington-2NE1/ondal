"""G1-2 요청 진행: 상세/상태 조회, 수락·출발·도착, ETA 수정, 완료.

권한은 permissions.py, 응답 조립은 dto.py, 일정/조건 재검증은 matching.py를 재사용한다.
모든 상태 변경은 BEGIN IMMEDIATE 한 트랜잭션(UPDATE + event_logs [+ help_count])이다.
10분 미수락 해제는 조회/변경 공통 preflight이며 클라이언트 타이머에 의존하지 않는다. 노쇼는 경고만 하고 자동 취소하지 않는다.
"""
from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timedelta

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.schemas.requests import AdvanceBody, CheckoutBody, EtaBody
from backend.services import clock, matching
from backend.services.dto import loads, request_detail, status_dto
from backend.services.permissions import ONDAL, Actor, forbidden, require_assigned_ondal, require_request_view
from backend.services.requests import conflict

SELECT_TIMEOUT = timedelta(minutes=10)
FAR_METERS = 500
CONDITIONS = ("normal", "caution", "danger")
VERSION_CODE = "VERSION_OR_TIME_CONFLICT"


def _row(conn: sqlite3.Connection, request_id: str):
    return conn.execute("SELECT * FROM help_requests WHERE id=?", (request_id,)).fetchone()


def invalid_transition(reason: str) -> ApiError:
    return ApiError(400, "INVALID_TRANSITION_OR_ETA", "요청 상태 또는 도착 예정 시각을 확인해 주세요.", {"reason": reason})


def timed_out(row, now: datetime) -> bool:
    return (row["status"] == "waiting" and row["ondal_id"] is not None and row["selected_at"] is not None
            and clock.from_db(row["selected_at"]) + SELECT_TIMEOUT <= now)


def release_selection(conn: sqlite3.Connection, row, reason: str, now: datetime) -> bool:
    """호출자의 BEGIN IMMEDIATE 안에서 지정을 해제한다(waiting 유지). 제외 목록에는 온달당 한 번만 사유를 남긴다."""
    exclusions = [e for e in loads(row["exclusions_json"], []) if isinstance(e, dict)]
    if not any(e.get("ondal_id") == row["ondal_id"] for e in exclusions):
        exclusions.append({"ondal_id": row["ondal_id"], "reason": reason, "at": db_time(now)})
    cur = conn.execute(
        "UPDATE help_requests SET ondal_id=NULL, selected_at=NULL, exclusions_json=?, version=version+1 "
        "WHERE id=? AND status='waiting' AND ondal_id=? AND version=?",
        (json.dumps(exclusions, ensure_ascii=False, separators=(",", ":")), row["id"], row["ondal_id"],
         row["version"]))
    return cur.rowcount == 1


def release_if_timed_out(conn: sqlite3.Connection, request_id: str) -> bool:
    """10분 미수락 지정 해제 preflight. 해제하면 True. waiting을 유지하고 제외 목록에 timeout 사유를 남긴다."""
    now = clock.now()
    row = _row(conn, request_id)
    if row is None or not timed_out(row, now):
        return False
    with transaction(conn):
        row = _row(conn, request_id)  # 잠근 뒤 다시 읽어 동시 수락/해제와 겹치지 않게 한다
        if not timed_out(row, now):
            return False
        return release_selection(conn, row, "timeout", now)


def _event(conn: sqlite3.Connection, request_id: str, actor: Actor, event_type: str, now: datetime) -> None:
    conn.execute("INSERT INTO event_logs(id,request_id,actor_user_id,event_type,server_at,is_seed) VALUES(?,?,?,?,?,0)",
                 (str(uuid.uuid4()), request_id, actor.user["id"], event_type, db_time(now)))


def get_detail(conn: sqlite3.Connection, actor: Actor, request_id: str) -> dict:
    req, senior, relation = require_request_view(conn, actor, request_id)
    return request_detail(conn, req, senior, for_ondal=relation == ONDAL)


def get_status(conn: sqlite3.Connection, actor: Actor, request_id: str) -> dict:
    require_request_view(conn, actor, request_id)
    release_if_timed_out(conn, request_id)
    return status_dto(conn, _row(conn, request_id))


def _assigned_after_preflight(conn: sqlite3.Connection, actor: Actor, request_id: str) -> str:
    profile_id = require_assigned_ondal(conn, actor, request_id)
    if release_if_timed_out(conn, request_id):
        raise conflict("selection_timed_out", VERSION_CODE)  # 해제는 이미 커밋됐다
    return profile_id


def _future_eta(text: str | None, now: datetime) -> datetime:
    """timezone이 있는 미래 ISO 시각만 허용한다."""
    if not text:
        raise invalid_transition("eta_required")
    try:
        eta = datetime.fromisoformat(text)
    except ValueError:
        raise invalid_transition("eta_invalid") from None
    if eta.tzinfo is None:
        raise invalid_transition("eta_timezone_required")
    if eta <= now:
        raise invalid_transition("eta_in_the_past")
    return eta


def _status_of(conn: sqlite3.Connection, request_id: str) -> dict:
    return status_dto(conn, _row(conn, request_id))


def _reference_point(conn: sqlite3.Connection, req) -> tuple[float, float] | None:
    """도착 거리 기준: 만남 장소 좌표, 없으면 어르신 집 좌표. 둘 다 없으면 None(검사 생략)."""
    if req["meeting_lat"] is not None and req["meeting_lng"] is not None:
        return req["meeting_lat"], req["meeting_lng"]
    senior = conn.execute("SELECT lat, lng FROM seniors WHERE id=?", (req["senior_id"],)).fetchone()
    if senior is not None and senior["lat"] is not None and senior["lng"] is not None:
        return senior["lat"], senior["lng"]
    return None


def advance(conn: sqlite3.Connection, actor: Actor, request_id: str, p: AdvanceBody) -> tuple[dict, dict]:
    """REQUEST-ADVANCE. (RequestStatus, meta 추가값)을 돌려준다."""
    profile_id = _assigned_after_preflight(conn, actor, request_id)
    now = clock.now()
    if p.status not in ("accepted", "moving", "arrived"):
        raise invalid_transition("unsupported_target")
    if p.status != "accepted" and p.eta_at is not None:
        raise invalid_transition("eta_not_allowed")  # 출발/도착은 저장된 ETA를 쓴다. 수정은 REQUEST-ETA
    if p.status != "arrived" and (p.place is not None or p.override_far):
        raise invalid_transition("place_not_allowed")
    eta = _future_eta(p.eta_at, now) if p.status == "accepted" else None
    expected_from = {"accepted": "waiting", "moving": "accepted", "arrived": "moving"}[p.status]

    extra: dict = {}
    with transaction(conn):
        req = _row(conn, request_id)
        if req["version"] != p.expected_version:
            raise conflict("version_mismatch", VERSION_CODE)
        if req["ondal_id"] != profile_id:
            raise forbidden()
        if req["status"] != expected_from:
            raise invalid_transition(f"{req['status']}_to_{p.status}")
        sets, args = "status=?, version=version+1", [p.status]
        if p.status == "accepted":
            senior = conn.execute("SELECT * FROM seniors WHERE id=?", (req["senior_id"],)).fetchone()
            why = matching.ineligible_reasons(conn, req, senior, profile_id)  # 승인·활성·조건·일정 충돌 재검증
            if "schedule_conflict" in why:
                raise conflict("schedule_conflict", VERSION_CODE)
            if why:
                raise forbidden("ondal_ineligible")
            sets += ", eta_at=?"
            args.append(db_time(eta))
        elif p.status == "arrived":
            ref = _reference_point(conn, req)
            if p.place is None:
                extra["location_unverified"] = True
            else:
                if ref is not None:
                    meters = matching.haversine_km(p.place.lat, p.place.lng, *ref) * 1000
                    if meters > FAR_METERS and not p.override_far:
                        raise ApiError(409, "FAR_FROM_MEETING", "만나는 곳에서 멀리 있습니다. 맞다면 확인 후 다시 보내 주세요.",
                                       {"distance_m": round(meters)})
                sets += ", arrived_lat=?, arrived_lng=?"
                args += [p.place.lat, p.place.lng]
        cur = conn.execute(f"UPDATE help_requests SET {sets} WHERE id=? AND version=? AND status=? AND ondal_id=?",
                           (*args, request_id, p.expected_version, expected_from, profile_id))
        if cur.rowcount != 1:
            raise conflict("concurrent_update", VERSION_CODE)
        _event(conn, request_id, actor, p.status, now)
    return _status_of(conn, request_id), extra


def update_eta(conn: sqlite3.Connection, actor: Actor, request_id: str, p: EtaBody) -> dict:
    """REQUEST-ETA. accepted/moving에서 미래 ETA만. 노쇼 판정은 마지막 저장값 기준이다."""
    profile_id = _assigned_after_preflight(conn, actor, request_id)
    if p.eta_at <= clock.now():
        raise ApiError(400, "VALIDATION_ERROR", "도착 예정 시각은 현재 이후여야 합니다.",
                       {"field": "eta_at", "reason": "in_the_past"})
    with transaction(conn):
        req = _row(conn, request_id)
        if req["ondal_id"] != profile_id:
            raise forbidden()
        if req["status"] not in ("accepted", "moving") or req["version"] != p.expected_version:
            raise conflict("state_or_version", "STATE_CONFLICT")
        cur = conn.execute("UPDATE help_requests SET eta_at=?, version=version+1 "
                           "WHERE id=? AND version=? AND status IN ('accepted','moving') AND ondal_id=?",
                           (db_time(p.eta_at), request_id, p.expected_version, profile_id))
        if cur.rowcount != 1:
            raise conflict("concurrent_update", "STATE_CONFLICT")
    return _status_of(conn, request_id)


def checkout(conn: sqlite3.Connection, actor: Actor, request_id: str, p: CheckoutBody) -> dict:
    """REQUEST-CHECKOUT. arrived에서만. 완료·이벤트·도움 횟수 증가가 한 트랜잭션이다."""
    profile_id = require_assigned_ondal(conn, actor, request_id)
    if p.condition not in CONDITIONS:
        raise ApiError(400, "CONDITION_REQUIRED", "어르신 상태를 선택해 주세요.", {"allowed": list(CONDITIONS)})
    now = clock.now()
    with transaction(conn):
        req = _row(conn, request_id)
        if req["ondal_id"] != profile_id:
            raise forbidden()
        if req["status"] != "arrived" or req["version"] != p.expected_version:
            raise conflict("state_or_version")
        cur = conn.execute("UPDATE help_requests SET status='done', condition=?, memo=?, version=version+1 "
                           "WHERE id=? AND version=? AND status='arrived' AND ondal_id=?",
                           (p.condition, p.memo, request_id, p.expected_version, profile_id))
        if cur.rowcount != 1:
            raise conflict("concurrent_update")
        _event(conn, request_id, actor, "done", now)
        conn.execute("UPDATE ondals SET help_count=help_count+1 WHERE id=?", (profile_id,))
        arrived = conn.execute("SELECT server_at FROM event_logs WHERE request_id=? AND event_type='arrived'",
                               (request_id,)).fetchone()
    minutes = max(0, int((now - clock.from_db(arrived["server_at"])).total_seconds() // 60)) if arrived else 0
    row = _row(conn, request_id)
    senior = conn.execute("SELECT * FROM seniors WHERE id=?", (row["senior_id"],)).fetchone()
    return {"request": request_detail(conn, row, senior, for_ondal=True), "activity_minutes": minutes}
