"""규칙 기반 매칭(LLM 미사용). 추천(REQUEST-RECOMMEND)과 지정 재검증(REQUEST-SELECT)이 같은 evaluate()를 쓴다.

1단계 필수 필터: 승인·활성, 지역(dong_codes), 반경 3.0km(어르신 집 좌표 기준), 가능 시간(Asia/Seoul 주간 슬롯에
[시작, 종료) 전체 포함), 차량/휠체어, 청소년 제한, 양방향 차단, 요청 제외목록, 수락 일정 충돌.
2단계 점수: 100*(0.35*clamp(1-d/3)+0.25*rating+0.20*experience+0.20*index/100). 정렬은 원점수 내림차순,
동점은 거리 오름차순 -> ondal_id 오름차순. 반올림은 표시용 2자리만.
지역 필터는 요청의 만남 장소(meeting_dong_code)가 온달의 dong_codes에 있는지로 판단한다(거리는 집 좌표 기준).
Asia/Seoul은 DST가 없어 고정 +09:00(clock.KST)을 쓴다.
"""
from __future__ import annotations

import math
import sqlite3
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from backend.models.db import db_time
from backend.services import clock
from backend.services.dto import loads

MAX_KM = 3.0
MAX_RESULTS = 3
TEEN_CATEGORIES = frozenset({"device", "housework", "companion"})
TEEN_MODES = frozenset({"remote", "center_supervised"})
BUSY_STATUSES = ("accepted", "moving", "arrived")
W_DISTANCE, W_RATING, W_EXPERIENCE, W_INDEX = 0.35, 0.25, 0.20, 0.20


@dataclass
class Candidate:
    row: sqlite3.Row
    name: str
    distance_km: float | None
    score: float | None
    experience: int
    reasons: list[str] = field(default_factory=list)  # 부적격 사유(비어 있으면 적격)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 6371.0088 * 2 * math.asin(math.sqrt(a))


def _minutes(text) -> int | None:
    try:
        h, m = str(text).split(":")
        h, m = int(h), int(m)
    except ValueError:
        return None
    return h * 60 + m if 0 <= h <= 24 and 0 <= m < 60 else None


def weekly_slots(availability_json: str | None) -> dict[int, list[tuple[int, int]]]:
    """availability_json -> {weekday(월0~일6): 병합된 (시작분, 종료분)}. 형식 오류 슬롯은 무시한다(=가능 시간 아님)."""
    days: dict[int, list[tuple[int, int]]] = {}
    for slot in loads(availability_json, []):
        if not isinstance(slot, dict):
            continue
        wd, start, end = slot.get("weekday"), _minutes(slot.get("start_time")), _minutes(slot.get("end_time"))
        if not isinstance(wd, int) or isinstance(wd, bool) or not 0 <= wd <= 6 or start is None or end is None:
            continue
        if end == 0 and start > 0:
            end = 1440  # "00:00"을 종료로 쓰면 자정
        if end > start:
            days.setdefault(wd, []).append((start, end))
    for wd, items in days.items():
        merged: list[tuple[int, int]] = []
        for s, e in sorted(items):
            if merged and s <= merged[-1][1]:
                merged[-1] = (merged[-1][0], max(merged[-1][1], e))
            else:
                merged.append((s, e))
        days[wd] = merged
    return days


def window_fits(availability_json: str | None, start: datetime, duration_minutes: int) -> bool:
    """[start, start+duration) 전체가 KST 요일별 슬롯 안에 들어가는지. 자정을 넘으면 날짜별로 쪼개 검사한다."""
    slots = weekly_slots(availability_json)
    cur = start.astimezone(clock.KST)
    end = cur + timedelta(minutes=duration_minutes)
    while cur < end:
        day_start = cur.replace(hour=0, minute=0, second=0, microsecond=0)
        seg_end = min(end, day_start + timedelta(days=1))
        s = (cur - day_start).total_seconds() / 60
        e = (seg_end - day_start).total_seconds() / 60
        if not any(a <= s and e <= b for a, b in slots.get(cur.weekday(), [])):
            return False
        cur = seg_end
    return True


def score(distance_km: float, rating_avg: float, rating_count: int, experience: int, ondal_index: float) -> float:
    """원점수(반올림 안 함). 평가 0건은 prior 0.5, 경험은 동일 카테고리 완료 20회에서 포화."""
    rating = rating_avg / 5 if rating_count > 0 else 0.5
    return 100 * (W_DISTANCE * max(0.0, min(1.0, 1 - distance_km / MAX_KM)) + W_RATING * rating
                  + W_EXPERIENCE * min(experience / 20, 1) + W_INDEX * ondal_index / 100)


def sort_key(c: Candidate) -> tuple:
    """원점수 내림차순 -> 거리 오름차순 -> ondal_id 오름차순."""
    return (-c.score, c.distance_km, c.row["id"])


def _teen_ok(o, req) -> bool:
    return (req["category"] in TEEN_CATEGORIES and not req["need_car"] and not req["need_wheelchair"]
            and o["guardian_consented_at"] is not None and req["meeting_mode"] in TEEN_MODES)


def evaluate(conn: sqlite3.Connection, req, senior, only: str | None = None) -> list[Candidate]:
    """모든(또는 only 지정) 온달을 평가한다. reasons가 비어 있는 후보만 적격이다."""
    sql = "SELECT o.*, u.name AS user_name FROM ondals o JOIN users u ON u.id=o.user_id"
    rows = conn.execute(sql + (" WHERE o.id=?" if only else ""), (only,) if only else ()).fetchall()
    ids = [r["id"] for r in rows]
    blocked = {r[0] for r in conn.execute("SELECT ondal_id FROM blocks WHERE senior_id=?", (senior["id"],))}
    excluded = {e.get("ondal_id") for e in loads(req["exclusions_json"], []) if isinstance(e, dict)}
    start = clock.from_db(req["scheduled_at"])
    end = start + timedelta(minutes=req["duration_minutes"])
    busy: dict[str, list[tuple[datetime, datetime]]] = {}
    if ids:
        marks = ",".join("?" * len(ids))
        for b in conn.execute("SELECT ondal_id, scheduled_at, duration_minutes FROM help_requests "
                              f"WHERE status IN ({','.join('?' * len(BUSY_STATUSES))}) AND id<>? AND ondal_id IN ({marks})",
                              (*BUSY_STATUSES, req["id"], *ids)):
            b_start = clock.from_db(b["scheduled_at"])
            busy.setdefault(b["ondal_id"], []).append((b_start, b_start + timedelta(minutes=b["duration_minutes"])))
    from backend.services.dto import category_experience  # 순환 import 방지

    experience = category_experience(conn, ids)
    out: list[Candidate] = []
    for o in rows:
        why: list[str] = []
        if o["approval_status"] != "approved":
            why.append("not_approved")
        if o["active"] != 1:
            why.append("inactive")
        if req["meeting_dong_code"] not in loads(o["dong_codes_json"], []):
            why.append("region")
        if req["need_car"] and not o["has_car"]:
            why.append("no_car")
        if req["need_wheelchair"] and not o["wheelchair_capable"]:
            why.append("no_wheelchair")
        if o["ondal_type"] == "teenager" and not _teen_ok(o, req):
            why.append("teen_restricted")
        coords = (senior["lat"], senior["lng"], o["lat"], o["lng"])
        distance = haversine_km(*coords) if None not in coords else None
        if distance is None:
            why.append("no_coordinates")
        elif distance > MAX_KM:
            why.append("too_far")
        if not window_fits(o["availability_json"], start, req["duration_minutes"]):
            why.append("unavailable_time")
        if o["id"] in blocked:
            why.append("blocked")
        if o["id"] in excluded:
            why.append("excluded")
        if any(start < b_end and b_start < end for b_start, b_end in busy.get(o["id"], [])):
            why.append("schedule_conflict")
        exp = experience[o["id"]].get(req["category"], 0)
        pts = None if why else score(distance, o["rating_avg"], o["rating_count"], exp, o["ondal_index"])
        out.append(Candidate(o, o["user_name"], distance, pts, exp, why))
    return out


def recommend(conn: sqlite3.Connection, req, senior) -> list[Candidate]:
    eligible = [c for c in evaluate(conn, req, senior) if not c.reasons]
    return sorted(eligible, key=sort_key)[:MAX_RESULTS]


def ineligible_reasons(conn: sqlite3.Connection, req, senior, ondal_id: str) -> list[str]:
    """지정 재검증. 비어 있으면 적격, 'not_found'면 존재하지 않는 온달."""
    found = evaluate(conn, req, senior, only=ondal_id)
    return found[0].reasons if found else ["not_found"]


def explain(c: Candidate) -> list[str]:
    """실제 점수 구성요소 중 기여가 큰 순서로 최대 2개의 규칙 기반 설명(LLM 미사용)."""
    o = c.row
    parts = [(W_DISTANCE * max(0.0, min(1.0, 1 - c.distance_km / MAX_KM)),
              f"{round(c.distance_km * 1000)}m 거리" if c.distance_km < 1 else f"{c.distance_km:.1f}km 거리")]
    if c.experience > 0:
        parts.append((W_EXPERIENCE * min(c.experience / 20, 1), f"동일 도움 경험 {c.experience}회"))
    if o["rating_count"] > 0:
        parts.append((W_RATING * o["rating_avg"] / 5, f"평점 {o['rating_avg']:.1f}"))
    parts.append((W_INDEX * o["ondal_index"] / 100, f"온달 지수 {o['ondal_index']:.0f}"))
    return [text for _, text in sorted(parts, key=lambda p: -p[0])[:2]]


def badges(o) -> list[str]:
    return ["시연 검증"] if o["verification_level"] == "demo_verified" else []


def now_db() -> str:
    return db_time(clock.now())

