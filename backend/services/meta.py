"""health / meta-demo 조회 서비스(읽기 전용)."""
from __future__ import annotations

import sqlite3

from backend.envelope import ApiError
from backend.models.db import SCHEMA_VERSION
from backend.models.seed_data import CATEGORIES, seed_user_ids

POLL_MS = 2000
_ROLE_ORDER = {"elder": 0, "ondal": 1, "guardian": 2, "center": 3}


def health(conn: sqlite3.Connection, demo_mode: bool) -> dict:
    version = conn.execute("PRAGMA user_version").fetchone()[0]
    if version != SCHEMA_VERSION:
        raise ApiError(503, "DB_NOT_READY", "DB가 초기화되지 않았습니다. 관리자가 스키마/시드를 먼저 적재해야 합니다.",
                       {"schema_version": version})
    return {"status": "ok", "schema_version": version, "demo_mode": demo_mode}


def demo_meta(conn: sqlite3.Connection) -> dict:
    """시연 계정(시드 사용자만)·카테고리·동 대표좌표. 모의 계정 선택은 인증 우회가 아니다(login+세션 필요)."""
    ids = seed_user_ids()
    rows = conn.execute(f"SELECT name, phone, role FROM users WHERE id IN ({','.join('?' * len(ids))})", ids).fetchall()
    accounts = sorted(({"name": r["name"], "phone": r["phone"], "role": r["role"]} for r in rows),
                      key=lambda a: (_ROLE_ORDER[a["role"]], a["phone"]))
    dongs = [{"code": r["dong_code"], "name": r["name"], "lat": r["lat"], "lng": r["lng"],
              "coordinate_source": "demo" if r["data_source"] == "demo" else "unknown"}
             for r in conn.execute("SELECT dong_code, name, lat, lng, data_source FROM public_dong_stats ORDER BY rowid")]
    return {"accounts": accounts, "categories": list(CATEGORIES), "poll_ms": POLL_MS, "dongs": dongs}
