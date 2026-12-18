"""G1-3 온달 프로필(ONDAL-PROFILE)과 활동 조건 저장(ONDAL-AVAILABILITY).

프로필: 본인은 전체 프로필, 요청 관리권자(해당 온달이 지정된 요청의 어르신 관리자)는 phone/위치 없는 제한 카드만 본다.
활동 조건: 본인만, 전체 슬롯 교체. 진행 중 활동(accepted/moving/arrived)과 어긋나면 409 ACTIVE_REQUEST_CONFLICT.
"""
from __future__ import annotations

import json
import re
import sqlite3

from backend.envelope import ApiError
from backend.models.db import transaction
from backend.schemas.ondals import AvailabilityBody
from backend.services import clock, matching
from backend.services.dto import ondal_card, ondal_profile_dto, request_detail
from backend.services.permissions import Actor, forbidden, not_found, ondal_profile_id, senior_relation

MAX_SLOTS = 56
_TIME = re.compile(r"^(\d{2}):(\d{2})$")


def _ondal_row(conn: sqlite3.Connection, ondal_id: str):
    return conn.execute("SELECT o.*, u.name AS user_name FROM ondals o JOIN users u ON u.id=o.user_id WHERE o.id=?",
                        (ondal_id,)).fetchone()


LIVE_STATUSES = ("waiting", "accepted", "moving", "arrived")


def _manages_assigned_senior(conn: sqlite3.Connection, actor: Actor, ondal_id: str) -> bool:
    """이 온달이 현재 지정된 진행 중 요청의 어르신을 관리하는지. 완료/취소된 과거 요청(시드 포함)은 권한이 되지 않는다."""
    marks = ",".join("?" * len(LIVE_STATUSES))
    seniors = conn.execute("SELECT DISTINCT s.* FROM help_requests r JOIN seniors s ON s.id=r.senior_id "
                           f"WHERE r.ondal_id=? AND r.status IN ({marks})", (ondal_id, *LIVE_STATUSES)).fetchall()
    return any(senior_relation(conn, actor, s) is not None for s in seniors)


def get_profile(conn: sqlite3.Connection, actor: Actor, ondal_id: str) -> dict:
    row = _ondal_row(conn, ondal_id)
    if row is None:
        raise not_found()
    if ondal_profile_id(conn, actor) == ondal_id:
        return ondal_profile_dto(conn, row)
    if _manages_assigned_senior(conn, actor, ondal_id):
        return ondal_card(conn, ondal_id)  # phone·위치·좌표 없는 제한 카드
    raise forbidden()


def get_ondal_requests(conn: sqlite3.Connection, actor: Actor, ondal_id: str) -> list[dict]:
    """ONDAL-REQUESTS: 이 온달에게 지정된 요청 목록(본인 ondal Bearer만)."""
    if ondal_profile_id(conn, actor) != ondal_id:
        raise forbidden()
    rows = conn.execute(
        "SELECT * FROM help_requests WHERE ondal_id=? ORDER BY created_at ASC", (ondal_id,)).fetchall()
    out = []
    for r in rows:
        s = conn.execute("SELECT * FROM seniors WHERE id=?", (r["senior_id"],)).fetchone()
        out.append(request_detail(conn, r, s, for_ondal=True))
    return out


def invalid_availability(reason: str, **extra) -> ApiError:
    return ApiError(400, "INVALID_AVAILABILITY", "활동 가능 시간과 지역을 확인해 주세요.", {"reason": reason, **extra})


def _minute(text: str) -> int | None:
    m = _TIME.match(text)
    if not m:
        return None
    h, mi = int(m[1]), int(m[2])
    return None if mi > 59 or h > 24 or (h == 24 and mi) else h * 60 + mi


def validated_slots(slots) -> list[dict]:
    """슬롯 형식·범위·겹침을 검증해 정규화한다(가입과 활동 조건 저장이 함께 쓴다)."""
    if len(slots) > MAX_SLOTS:
        raise invalid_availability("too_many_slots")
    parsed: dict[int, list[tuple[int, int]]] = {}
    for s in slots:
        start, end = _minute(s.start_time), _minute(s.end_time)
        if not 0 <= s.weekday <= 6:
            raise invalid_availability("weekday_range")
        if start is None or end is None:
            raise invalid_availability("time_format")
        if start >= end:
            raise invalid_availability("start_not_before_end")  # 자정 통과는 두 슬롯으로 나눠 보낸다
        parsed.setdefault(s.weekday, []).append((start, end))
    for wd, items in parsed.items():
        items.sort()
        if any(items[i][0] < items[i - 1][1] for i in range(1, len(items))):
            raise invalid_availability("overlap", weekday=wd)
    return [{"weekday": s.weekday, "start_time": s.start_time, "end_time": s.end_time}
            for s in sorted(slots, key=lambda s: (s.weekday, _minute(s.start_time)))]


def validated_dongs(conn: sqlite3.Connection, codes: list[str]) -> list[str]:
    """동 코드 목록 검증(중복·개수·존재)."""
    if not codes or len(set(codes)) != len(codes) or len(codes) > 20:
        raise invalid_availability("dong_codes")
    for code in codes:
        if not code or len(code) > 64 or conn.execute("SELECT 1 FROM public_dong_stats WHERE dong_code=?",
                                                      (code,)).fetchone() is None:
            raise invalid_availability("unknown_dong")
    return codes


def _conflicts(conn: sqlite3.Connection, ondal_id: str, availability_json: str, p: AvailabilityBody) -> list[dict]:
    marks = ",".join("?" * len(matching.BUSY_STATUSES))
    out = []
    for r in conn.execute(f"SELECT * FROM help_requests WHERE ondal_id=? AND status IN ({marks})",
                          (ondal_id, *matching.BUSY_STATUSES)):
        why = []
        if not p.active:
            why.append("inactive")
        if r["meeting_dong_code"] not in p.dong_codes:
            why.append("region")
        if r["need_car"] and not p.has_car:
            why.append("no_car")
        if r["need_wheelchair"] and not p.wheelchair_capable:
            why.append("no_wheelchair")
        if not matching.window_fits(availability_json, clock.from_db(r["scheduled_at"]), r["duration_minutes"]):
            why.append("unavailable_time")
        if why:
            out.append({"request_id": r["id"], "reasons": why})
    return out


def update_availability(conn: sqlite3.Connection, actor: Actor, ondal_id: str, p: AvailabilityBody) -> dict:
    if _ondal_row(conn, ondal_id) is None:
        raise not_found()
    if ondal_profile_id(conn, actor) != ondal_id:
        raise forbidden()
    slots = validated_slots(p.slots)
    dongs = validated_dongs(conn, p.dong_codes)
    availability_json = json.dumps(slots, ensure_ascii=False, separators=(",", ":"))
    with transaction(conn):
        conflicts = _conflicts(conn, ondal_id, availability_json, p)
        if conflicts:
            raise ApiError(409, "ACTIVE_REQUEST_CONFLICT", "진행 중인 활동과 맞지 않는 조건입니다.",
                           {"conflicts": conflicts})
        conn.execute("UPDATE ondals SET active=?, dong_codes_json=?, availability_json=?, has_car=?, "
                     "wheelchair_capable=? WHERE id=?",
                     (int(p.active), json.dumps(dongs, ensure_ascii=False, separators=(",", ":")), availability_json,
                      int(p.has_car), int(p.wheelchair_capable), ondal_id))
    return {"ondal": ondal_profile_dto(conn, _ondal_row(conn, ondal_id)), "slots": slots, "conflicts": []}
