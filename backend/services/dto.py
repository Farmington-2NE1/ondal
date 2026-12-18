"""응답 DTO 조립(읽기 전용). 전화번호·상세 주소는 권한 있는 DTO(senior_dto)에만 싣는다.

추천 카드/온달 카드에는 phone·상세 주소·좌표를 넣지 않는다(common_spec 민감 DTO 분리).
"""
from __future__ import annotations

import json
import sqlite3
from datetime import timedelta

from backend.services import clock

# event_logs 상태 이벤트 -> Request.times 키 (selected는 상태가 아니므로 제외)
STATE_EVENTS = {"request_confirmed": "waiting", "accepted": "accepted", "moving": "moving",
                "arrived": "arrived", "done": "done", "canceled": "canceled"}
NO_SHOW_GRACE = timedelta(minutes=30)


def api_time(text: str | None) -> str | None:
    return None if text is None else clock.to_api(clock.from_db(text))


def loads(text, default):
    try:
        return json.loads(text) if text is not None else default
    except (TypeError, ValueError):
        return default


def _bool(value):
    return None if value is None else bool(value)


def location_dto(dong_code, address, lat, lng, coordinate_source, mode="in_person") -> dict:
    return {"dong_code": dong_code, "address": address, "lat": lat, "lng": lng,
            "coordinate_source": coordinate_source, "mode": mode}


def senior_dto(row) -> dict:
    """권한 확인(본인/승인 보호자/등록센터)을 통과한 호출자에게만 사용한다."""
    return {"id": row["id"], "user_id": row["user_id"], "name": row["name"], "birth_year": row["birth_year"],
            "contact_phone": row["contact_phone"],
            "location": location_dto(row["dong_code"], row["address"], row["lat"], row["lng"], row["coordinate_source"]),
            "disability": _bool(row["disability"]), "emergency_contact": loads(row["emergency_json"], None),
            "signup_path": row["signup_path"], "registered_center_id": row["registered_center_id"],
            "join_helper_id": row["join_helper_id"], "consented_at": api_time(row["consented_at"])}


def category_experience(conn: sqlite3.Connection, ondal_ids: list[str]) -> dict[str, dict[str, int]]:
    """온달별 카테고리별 완료 횟수(done)."""
    out: dict[str, dict[str, int]] = {i: {} for i in ondal_ids}
    if ondal_ids:
        marks = ",".join("?" * len(ondal_ids))
        for r in conn.execute("SELECT ondal_id, category, count(*) AS n FROM help_requests "
                              f"WHERE status='done' AND ondal_id IN ({marks}) GROUP BY ondal_id, category", ondal_ids):
            out[r["ondal_id"]][r["category"]] = r["n"]
    return out


def ondal_card_dict(row, name: str, experience: dict[str, int]) -> dict:
    return {"id": row["id"], "name": name, "ondal_type": row["ondal_type"], "skills": loads(row["skills_json"], []),
            "has_car": bool(row["has_car"]), "wheelchair_capable": bool(row["wheelchair_capable"]),
            "approval_status": row["approval_status"], "verification_level": row["verification_level"],
            "photo_url": row["photo_url"], "intro": row["intro"], "ondal_index": row["ondal_index"],
            "help_count": row["help_count"], "rating_avg": row["rating_avg"], "rating_count": row["rating_count"],
            "category_experience": experience}


def ondal_card(conn: sqlite3.Connection, ondal_id: str) -> dict | None:
    row = conn.execute("SELECT o.*, u.name AS user_name FROM ondals o JOIN users u ON u.id=o.user_id WHERE o.id=?",
                       (ondal_id,)).fetchone()
    if row is None:
        return None
    return ondal_card_dict(row, row["user_name"], category_experience(conn, [ondal_id])[ondal_id])


def times_for(conn: sqlite3.Connection, request_id: str) -> dict:
    marks = ",".join("?" * len(STATE_EVENTS))
    rows = conn.execute(f"SELECT event_type, server_at FROM event_logs WHERE request_id=? AND event_type IN ({marks})",
                        (request_id, *STATE_EVENTS)).fetchall()
    return {STATE_EVENTS[r["event_type"]]: api_time(r["server_at"]) for r in rows}


def arrived_place(row) -> dict | None:
    # 계약에 구조가 확정되지 않았다(예제는 항상 null). 좌표가 저장된 경우에만 lat/lng를 노출한다.
    if row["arrived_lat"] is None:
        return None
    return {"lat": row["arrived_lat"], "lng": row["arrived_lng"]}


def request_dto(conn: sqlite3.Connection, row, senior_row) -> dict:
    return {"id": row["id"], "senior_id": row["senior_id"], "ondal_id": row["ondal_id"],
            "requested_by": row["requested_by"], "created_by_user_id": row["created_by_user_id"],
            "category": row["category"], "scheduled_at": api_time(row["scheduled_at"]),
            "duration_minutes": row["duration_minutes"],
            "meeting": location_dto(row["meeting_dong_code"], row["meeting_address"], row["meeting_lat"],
                                    row["meeting_lng"], row["meeting_coordinate_source"], row["meeting_mode"]),
            "need_car": bool(row["need_car"]), "need_wheelchair": bool(row["need_wheelchair"]), "notes": row["notes"],
            "extra_category": row["extra_category"], "status": row["status"], "version": row["version"],
            "created_at": api_time(row["created_at"]), "selected_at": api_time(row["selected_at"]),
            "eta_at": api_time(row["eta_at"]), "times": times_for(conn, row["id"]), "arrived_place": arrived_place(row),
            "condition": row["condition"], "memo": row["memo"], "cancel_reason": row["cancel_reason"],
            "draft_id": row["draft_id"], "senior": senior_dto(senior_row),
            "ondal": ondal_card(conn, row["ondal_id"]) if row["ondal_id"] else None}


def status_dto(conn: sqlite3.Connection, row) -> dict:
    """계약의 RequestStatus. 10분 미수락 자동 해제 preflight는 REQUEST-STATUS 구현 때 추가한다."""
    exclusions = [e for e in loads(row["exclusions_json"], []) if isinstance(e, dict)]
    no_show = False
    if row["status"] in ("accepted", "moving") and row["eta_at"]:
        no_show = clock.now() >= clock.from_db(row["eta_at"]) + NO_SHOW_GRACE
    return {"request_id": row["id"], "status": row["status"], "version": row["version"], "ondal_id": row["ondal_id"],
            "eta_at": api_time(row["eta_at"]), "times": times_for(conn, row["id"]),
            "timeout_warning": any(e.get("reason") == "timeout" for e in exclusions),
            "need_reselect": row["status"] == "waiting" and row["ondal_id"] is None,
            "no_show_warning": no_show, "cancel_reason": row["cancel_reason"]}

