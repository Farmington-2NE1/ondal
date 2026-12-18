"""시드 데이터 생성 (순수 함수, DB 접근 없음). 전부 가명·시연 번호이며 고정 UUID5를 쓴다.

주의: 과거 요청 200건은 시연용 시드(is_seed=1)이며 실제 측정 데이터가 아니다.
ondals.rating_avg/rating_count는 시드 집계값이고 reviews 행이 뒷받침하지 않는다.
"""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone

from backend.models.db import db_time

NAMESPACE = uuid.UUID("0a5e6d1c-7b3f-5a4e-8c21-3d9f4b6e7a10")

CATEGORIES = ("hospital", "shopping", "device", "welfare_center", "housework", "companion", "vehicle", "first_visit")
DATASET_VERSION = "demo-v1"
CONSENT_JSON = json.dumps({"terms": True, "privacy": True}, separators=(",", ":"))

DONGS = (
    {"code": "demo-haengun", "name": "샘플동", "lat": 37.4815, "lng": 126.9565, "households": 1000},
    {"code": "demo-dong2", "name": "샘플2동", "lat": 37.4890, "lng": 126.9650, "households": 1200},
    {"code": "demo-dong3", "name": "샘플3동", "lat": 37.4740, "lng": 126.9480, "households": 900},
)
FACILITY_NAMES = ("시연복지관", "시연보건소")

N_SENIORS, N_ONDALS, N_REQUESTS = 10, 20, 200
BASE_CREATED = datetime(2026, 10, 1, tzinfo=timezone.utc)
FIRST_SCHEDULED = datetime(2026, 11, 1, 1, 0, tzinfo=timezone.utc)
ONDAL_TYPES = ("adult", "university_student", "adult", "teenager", "active_senior")
BIRTH_YEAR = {"adult": 1988, "university_student": 2004, "teenager": 2010, "active_senior": 1957}


def sid(kind: str, key) -> str:
    return str(uuid.uuid5(NAMESPACE, f"{kind}:{key}"))


def seed_user_ids() -> list[str]:
    """시드 사용자 id(어르신→온달→보호자→센터 순서가 아니라 생성 규칙 그대로). /meta/demo 계정 목록용."""
    return ([sid("user_elder", n) for n in range(1, N_SENIORS + 1)]
            + [sid("user_guardian", n) for n in range(1, 3)]
            + [sid("user_center", 1)]
            + [sid("user_ondal", n) for n in range(1, N_ONDALS + 1)])


def _j(value) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def _place(dong_idx: int, n: int) -> tuple[str, float, float, str]:
    d = DONGS[dong_idx]
    lat = round(d["lat"] + ((n * 37) % 7 - 3) * 0.0008, 6)
    lng = round(d["lng"] + ((n * 53) % 7 - 3) * 0.0008, 6)
    return d["code"], lat, lng, f"{d['name']} 시연길 {n}"


def _phone(base: int, n: int) -> str:
    return f"0100000{base + n:04d}"  # 01000000001 형태(11자리 숫자, 시연번호)


def build_plan() -> dict[str, list[dict]]:
    """테이블명 -> 행 목록(FK 안전 순서). 같은 호출은 항상 같은 결과를 낸다."""
    created = db_time(BASE_CREATED)
    plan: dict[str, list[dict]] = {t: [] for t in (
        "users", "centers", "ondals", "seniors", "help_requests", "event_logs", "public_dong_stats")}

    # ---- 사용자/프로필 ----
    for n in range(1, N_SENIORS + 1):
        plan["users"].append(dict(id=sid("user_elder", n), role="elder", phone=_phone(0, n), name=f"샘플어르신{n:02d}",
                                  consent_json=CONSENT_JSON, consented_at=created, created_at=created))
    for n in range(1, 3):
        plan["users"].append(dict(id=sid("user_guardian", n), role="guardian", phone=_phone(900, n), name=f"샘플보호자{n:02d}",
                                  consent_json=CONSENT_JSON, consented_at=created, created_at=created))
    plan["users"].append(dict(id=sid("user_center", 1), role="center", phone=_phone(800, 1), name="샘플센터01",
                              consent_json=CONSENT_JSON, consented_at=created, created_at=created))
    for n in range(1, N_ONDALS + 1):
        plan["users"].append(dict(id=sid("user_ondal", n), role="ondal", phone=_phone(100, n), name=f"샘플온달{n:02d}",
                                  consent_json=CONSENT_JSON, consented_at=created, created_at=created))
    plan["centers"].append(dict(id=sid("center", 1), user_id=sid("user_center", 1), name="샘플센터01",
                                dong_codes_json=_j([d["code"] for d in DONGS])))

    seniors = []
    for n in range(1, N_SENIORS + 1):
        code, lat, lng, addr = _place(n % 3, n)
        row = dict(id=sid("senior", n), user_id=sid("user_elder", n), name=f"샘플어르신{n:02d}", birth_year=1940 + n,
                   contact_phone=_phone(0, n), disability=1 if n == 3 else 0, dong_code=code, address=addr, lat=lat, lng=lng,
                   coordinate_source="demo", signup_path="direct", consented_at=created, created_at=created)
        seniors.append(row)
    plan["seniors"] = seniors

    ondals = []
    for n in range(1, N_ONDALS + 1):
        otype = ONDAL_TYPES[(n - 1) % 5]
        code, lat, lng, addr = _place((n + 1) % 3, 20 + n)
        has_car = int(n % 3 == 0)
        skills = [CATEGORIES[(n + k) % 7] for k in range(3)]
        if has_car and "vehicle" not in skills:
            skills.append("vehicle")
        slots = [dict(weekday=d, start_time="09:00", end_time="18:00") for d in range(5)]
        if n % 3 == 0:
            slots += [dict(weekday=5, start_time="10:00", end_time="17:00"), dict(weekday=6, start_time="10:00", end_time="17:00")]
        ondals.append(dict(
            id=sid("ondal", n), user_id=sid("user_ondal", n), birth_year=BIRTH_YEAR[otype] + (n % 2), ondal_type=otype,
            skills_json=_j(skills), dong_codes_json=_j([code]), availability_json=_j(slots), has_car=has_car,
            wheelchair_capable=int(n % 4 == 0), active=0 if n == 20 else 1,
            approval_status="pending" if n == 19 else "approved",
            guardian_consented_at=created if otype == "teenager" else None,
            intro=f"샘플온달{n:02d} 시연용 소개", lat=lat, lng=lng, dong_code=code, address=addr, coordinate_source="demo",
            ondal_index=float(60 + (n * 7) % 35), help_count=0, rating_avg=round(3.8 + ((n * 3) % 13) * 0.1, 1), rating_count=0))
    plan["ondals"] = ondals

    # ---- 동 통계(시연 샘플, 출처 demo) ----
    for k, d in enumerate(DONGS):
        facilities = [dict(id=sid("facility", f"{k}:{m}"), name=name, lat=round(d["lat"] + (m + 1) * 0.001, 6),
                           lng=round(d["lng"] + (m + 1) * 0.001, 6), data_source="demo", dataset_version=DATASET_VERSION)
                      for m, name in enumerate(FACILITY_NAMES)]
        plan["public_dong_stats"].append(dict(dong_code=d["code"], name=d["name"], households=d["households"], year=2026,
                                              dataset_version=DATASET_VERSION, data_source="demo", lat=d["lat"], lng=d["lng"],
                                              facilities_json=_j(facilities)))

    _build_requests(plan)
    return plan


def _build_requests(plan: dict[str, list[dict]]) -> None:
    """과거 요청 200건(done 160 / canceled 40)과 상태 이벤트. 모두 is_seed=1.

    i%10==4: waiting 직접 취소(user_cancel, 온달 없음) / i%10==9: 수락 후 노쇼 취소(ETA+30분, no_show)
    그 외: accepted->moving->arrived->done. 청소년 온달은 배정하지 않는다.
    """
    t0 = datetime(2026, 11, 1, tzinfo=timezone.utc)
    seniors, ondals = plan["seniors"], plan["ondals"]
    eligible = [o for o in ondals if o["approval_status"] == "approved" and o["active"] == 1 and o["ondal_type"] != "teenager"]
    cars = [o for o in eligible if o["has_car"] == 1]
    ondal_user = {o["id"]: sid("user_ondal", k + 1) for k, o in enumerate(ondals)}
    done_count: dict[str, int] = {}

    def ev(rid, etype, at, actor, uid_n):
        plan["event_logs"].append(dict(id=sid("event", f"{uid_n}:{etype}"), request_id=rid, actor_user_id=actor,
                                       event_type=etype, server_at=db_time(at), is_seed=1, metadata_json="{}"))

    for i in range(N_REQUESTS):
        k = i + 1
        senior = seniors[i % N_SENIORS]
        category = CATEGORIES[i % 8]
        need_car = int(category == "vehicle")
        pool = cars if need_car else eligible
        ondal = pool[(i * 7) % len(pool)]
        rid = sid("request", k)
        c = t0 + timedelta(hours=4 * i)
        duration = (30, 60, 90)[i % 3]
        kind = "waiting_cancel" if i % 10 == 4 else "no_show" if i % 10 == 9 else "done"
        row = dict(id=rid, senior_id=senior["id"], ondal_id=None, created_by_user_id=senior["user_id"], requested_by="elder",
                   category=category, scheduled_at=db_time(c + timedelta(minutes=45)), duration_minutes=duration,
                   meeting_dong_code=senior["dong_code"], meeting_address=senior["address"], meeting_lat=senior["lat"],
                   meeting_lng=senior["lng"], meeting_coordinate_source="demo", need_car=need_car, need_wheelchair=0,
                   notes="시연용 시드 요청", status="canceled", version=2, created_at=db_time(c), selected_at=None, eta_at=None,
                   arrived_lat=None, arrived_lng=None, condition=None, memo="", cancel_reason=None, is_seed=1)
        ev(rid, "request_confirmed", c, senior["user_id"], k)
        ev(rid, "recommended", c + timedelta(seconds=20), None, k)
        if kind == "waiting_cancel":
            row["cancel_reason"] = "user_cancel"
            ev(rid, "canceled", c + timedelta(minutes=3), senior["user_id"], k)
        else:
            ou = ondal_user[ondal["id"]]
            sel, acc, eta = c + timedelta(minutes=1), c + timedelta(minutes=5), c + timedelta(minutes=45)
            row.update(ondal_id=ondal["id"], selected_at=db_time(sel), eta_at=db_time(eta))
            ev(rid, "selected", sel, senior["user_id"], k)
            ev(rid, "accepted", acc, ou, k)
            if kind == "no_show":
                row.update(cancel_reason="no_show", version=3)
                ev(rid, "canceled", eta + timedelta(minutes=30), senior["user_id"], k)
            else:
                arrived = c + timedelta(minutes=47)
                row.update(status="done", version=5, condition="caution" if i % 17 == 0 else "normal",
                           memo="시연용 완료 메모", arrived_lat=senior["lat"], arrived_lng=senior["lng"])
                ev(rid, "moving", c + timedelta(minutes=30), ou, k)
                ev(rid, "arrived", arrived, ou, k)
                ev(rid, "done", arrived + timedelta(minutes=duration), ou, k)
                done_count[ondal["id"]] = done_count.get(ondal["id"], 0) + 1
        plan["help_requests"].append(row)

    for o in ondals:  # 시드 집계값(reviews 행 없음): 완료 건수 = 활동/평가 횟수
        o["help_count"] = o["rating_count"] = done_count.get(o["id"], 0)
