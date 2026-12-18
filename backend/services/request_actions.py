"""G1-3 요청 정리: 거절·무응답 해제(REQUEST-REJECT), 대기 취소(REQUEST-CANCEL), 상호 평가(REQUEST-REVIEW).

권한은 permissions.py, 응답 조립은 dto.py, 해제 로직은 lifecycle.release_selection을 재사용한다.
모든 쓰기는 BEGIN IMMEDIATE 한 트랜잭션이며 상태/버전 충돌은 409 STATE_CONFLICT다(계약 오류 코드).
"""
from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import timedelta

from backend.envelope import ApiError
from backend.models.db import db_time, transaction
from backend.schemas.requests import CancelBody, RejectBody, ReviewBody
from backend.services import clock
from backend.services.dto import loads, status_dto, NO_SHOW_GRACE
from backend.services.lifecycle import release_if_timed_out, release_selection, timed_out
from backend.services.permissions import (SELF, Actor, forbidden, require_assigned_ondal, require_consent,
                                          require_participant, require_request_access)
from backend.services.requests import conflict


def state_conflict(reason: str) -> ApiError:
    return conflict(reason, "STATE_CONFLICT")


def _row(conn: sqlite3.Connection, request_id: str):
    return conn.execute("SELECT * FROM help_requests WHERE id=?", (request_id,)).fetchone()


def _actor_id(actor: Actor) -> str | None:
    return actor.user["id"] if actor.user else None


def reject(conn: sqlite3.Connection, actor: Actor, request_id: str, p: RejectBody) -> dict:
    """declined: 지정 온달이 waiting에서 거절. timeout: 관리권자가 10분 경과를 확인하고 해제. 둘 다 waiting 유지·제외 기록."""
    now = clock.now()
    profile_id = None
    if p.reason == "declined":
        profile_id = require_assigned_ondal(conn, actor, request_id)
        if release_if_timed_out(conn, request_id):  # 10분이 이미 지나 해제됐다면 거절할 지정이 없다
            raise state_conflict("selection_timed_out")
    else:
        _, _, relation = require_request_access(conn, actor, request_id)
        require_consent(actor, relation)
    with transaction(conn):
        req = _row(conn, request_id)
        if req["status"] != "waiting" or req["ondal_id"] is None:
            raise state_conflict("not_selected_waiting")
        if req["version"] != p.expected_version:
            raise state_conflict("version_mismatch")
        if p.reason == "declined":
            if req["ondal_id"] != profile_id:
                raise forbidden()
        elif not timed_out(req, now):
            raise state_conflict("timeout_not_elapsed")  # 클라이언트 타이머만으로 해제하지 않는다
        if not release_selection(conn, req, p.reason, now):
            raise state_conflict("concurrent_update")
    row = _row(conn, request_id)
    data = status_dto(conn, row)
    data["excluded_ondal_ids"] = [e["ondal_id"] for e in loads(row["exclusions_json"], [])
                                  if isinstance(e, dict) and e.get("ondal_id")]
    return data


def cancel(conn: sqlite3.Connection, actor: Actor, request_id: str, p: CancelBody) -> dict:
    """waiting만 취소. 지정 해제, 열린 역공고 닫기, 가입 토큰 폐기를 한 트랜잭션으로 처리한다."""
    _, _, relation = require_request_access(conn, actor, request_id)
    require_consent(actor, relation)
    now_db = db_time(clock.now())
    with transaction(conn):
        req = _row(conn, request_id)
        if req["status"] != "waiting":
            raise state_conflict("not_waiting")
        if req["version"] != p.expected_version:
            raise state_conflict("version_mismatch")
        cur = conn.execute(
            "UPDATE help_requests SET status='canceled', cancel_reason=?, ondal_id=NULL, selected_at=NULL, "
            "version=version+1 WHERE id=? AND status='waiting' AND version=?",
            (p.reason, request_id, p.expected_version))
        if cur.rowcount != 1:
            raise state_conflict("concurrent_update")
        conn.execute("INSERT INTO event_logs(id,request_id,actor_user_id,event_type,server_at,is_seed) "
                     "VALUES(?,?,?,'canceled',?,0)", (str(uuid.uuid4()), request_id, _actor_id(actor), now_db))
        conn.execute("UPDATE recruitment_applications SET status='closed', updated_at=? WHERE status='applied' AND "
                     "recruitment_id IN (SELECT id FROM recruitment_posts WHERE request_id=? AND status='open')",
                     (now_db, request_id))
        conn.execute("UPDATE recruitment_posts SET status='closed', closed_at=? WHERE request_id=? AND status='open'",
                     (now_db, request_id))
        conn.execute("UPDATE visit_tokens SET revoked_at=? WHERE request_id=? AND purpose='join' "
                     "AND revoked_at IS NULL AND consumed_at IS NULL", (now_db, request_id))
    return status_dto(conn, _row(conn, request_id))


def review(conn: sqlite3.Connection, actor: Actor, request_id: str, p: ReviewBody) -> dict:
    """done 이후 참여자가 방향별 1회 평가. 어르신->온달만 평균·지수를 갱신하고 never_again은 같은 트랜잭션에서 차단한다.

    방향은 세션 관계로 결정한다(어르신 본인=elder_to_ondal, 지정 온달=ondal_to_elder). 보호자/센터 대리 평가는 403."""
    req, _, direction = require_participant(conn, actor, request_id)
    if p.direction != direction:
        raise forbidden("direction_mismatch")
    if direction == "elder_to_ondal":
        require_consent(actor, SELF)
    now_db = db_time(clock.now())
    with transaction(conn):
        req = _row(conn, request_id)
        if req["status"] != "done":
            raise state_conflict("not_done")
        if conn.execute("SELECT 1 FROM reviews WHERE request_id=? AND direction=?",
                        (request_id, direction)).fetchone():
            raise state_conflict("already_reviewed")
        conn.execute("INSERT INTO reviews(id,request_id,created_by_user_id,direction,stars,skipped,tags_json,created_at) "
                     "VALUES(?,?,?,?,?,?,?,?)",
                     (str(uuid.uuid4()), request_id, _actor_id(actor), direction, p.stars, int(p.skipped),
                      json.dumps(p.tags, separators=(",", ":")), now_db))
        ondal = conn.execute("SELECT ondal_index, rating_avg, rating_count FROM ondals WHERE id=?",
                             (req["ondal_id"],)).fetchone()
        index = ondal["ondal_index"]
        if direction == "elder_to_ondal" and not p.skipped:
            count = ondal["rating_count"]
            avg = min(5.0, (ondal["rating_avg"] * count + p.stars) / (count + 1))  # DDL CHECK 0~5 부동소수 오차 방지
            index = max(0.0, min(100.0, index + p.stars - 3))
            conn.execute("UPDATE ondals SET rating_avg=?, rating_count=rating_count+1, ondal_index=? WHERE id=?",
                         (avg, index, req["ondal_id"]))
        if p.never_again:
            conn.execute("INSERT OR IGNORE INTO blocks(id,senior_id,ondal_id,set_by_user_id,created_at) "
                         "VALUES(?,?,?,?,?)", (str(uuid.uuid4()), req["senior_id"], req["ondal_id"],
                                               _actor_id(actor), now_db))
    return {"review": {"direction": direction, "stars": p.stars, "skipped": p.skipped}, "ondal_index": index}


def no_show(conn: sqlite3.Connection, actor: Actor, request_id: str, p: dict | None) -> dict:
    """REQUEST-NOSHOW: accepted/moving에서 eta_at+30분 경과 후 요청 관리권자가 확인 취소한다."""
    _, _, relation = require_request_access(conn, actor, request_id)
    require_consent(actor, relation)
    if not p or not p.get("confirm"):
        raise ApiError(400, "CONFIRM_REQUIRED", "노쇼 취소는 확인이 필요합니다.", None)
    expected_version = p.get("expected_version")
    if expected_version is None:
        raise ApiError(400, "VALIDATION_ERROR", "expected_version이 필요합니다.", None)
    now = clock.now()
    now_db = db_time(now)
    with transaction(conn):
        req = _row(conn, request_id)
        if req["status"] not in ("accepted", "moving"):
            raise conflict("state", "GRACE_NOT_ELAPSED_OR_STATE_CONFLICT")
        if req["eta_at"] is None or now < clock.from_db(req["eta_at"]) + NO_SHOW_GRACE:
            raise conflict("grace_not_elapsed", "GRACE_NOT_ELAPSED_OR_STATE_CONFLICT")
        if req["version"] != expected_version:
            raise conflict("version_mismatch", "GRACE_NOT_ELAPSED_OR_STATE_CONFLICT")
        cur = conn.execute(
            "UPDATE help_requests SET status='canceled', cancel_reason='no_show', ondal_id=NULL, selected_at=NULL, "
            "version=version+1 WHERE id=? AND status IN ('accepted','moving') AND version=?",
            (request_id, expected_version))
        if cur.rowcount != 1:
            raise conflict("concurrent_update", "GRACE_NOT_ELAPSED_OR_STATE_CONFLICT")
        conn.execute("INSERT INTO event_logs(id,request_id,actor_user_id,event_type,server_at,is_seed) "
                     "VALUES(?,?,?,'canceled',?,0)",
                     (str(uuid.uuid4()), request_id, _actor_id(actor), now_db))
        conn.execute("UPDATE recruitment_applications SET status='closed', updated_at=? WHERE status='applied' AND "
                     "recruitment_id IN (SELECT id FROM recruitment_posts WHERE request_id=? AND status='open')",
                     (now_db, request_id))
        conn.execute("UPDATE recruitment_posts SET status='closed', closed_at=? WHERE request_id=? AND status='open'",
                     (now_db, request_id))
        conn.execute("UPDATE visit_tokens SET revoked_at=? WHERE request_id=? AND purpose='join' "
                     "AND revoked_at IS NULL AND consumed_at IS NULL", (now_db, request_id))
    data = status_dto(conn, _row(conn, request_id))
    data["can_create_new_request"] = True
    return data

