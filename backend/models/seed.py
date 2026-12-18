"""시드 적재 (G0-1). 명시적으로 호출할 때만 실행된다 — 서버 기동 시 자동 호출/초기화 금지.

- 단일 BEGIN IMMEDIATE 트랜잭션. 고정 UUID5 id가 전부 있으면 삽입하지 않고(False),
  전혀 없으면 적재(True), 일부만 있으면 SeedError(운영 데이터 자동 삭제 없음 -> 로컬 관리자 reset 안내).
- CLI: python -m backend.models.seed  (data/ondal.db에 스키마 보장 후 시드 적재)
"""
from __future__ import annotations

import sqlite3

from backend.models.db import init_db
from backend.models.seed_data import build_plan

# 적재 순서(FK 안전): users -> centers -> ondals -> seniors -> 동통계 -> 요청 -> 이벤트
INSERT_ORDER = ("users", "centers", "ondals", "seniors", "public_dong_stats", "help_requests", "event_logs")
PK = {t: "id" for t in INSERT_ORDER}
PK["public_dong_stats"] = "dong_code"


class SeedError(RuntimeError):
    """시드 일부만 존재하는 등 자동 복구할 수 없는 상태."""


def _existing_ids(conn: sqlite3.Connection, table: str) -> set[str]:
    sql = f"SELECT {PK[table]} FROM {table}"
    if table in ("help_requests", "event_logs"):
        sql += " WHERE is_seed=1"
    return {r[0] for r in conn.execute(sql)}


def _insert(conn: sqlite3.Connection, table: str, rows: list[dict]) -> None:
    if not rows:
        return
    cols = list(rows[0])
    sql = f"INSERT INTO {table}({','.join(cols)}) VALUES({','.join('?' * len(cols))})"
    conn.executemany(sql, [tuple(r[c] for c in cols) for r in rows])


def seed_database(conn: sqlite3.Connection) -> bool:
    """시드를 적재하면 True, 이미 완전히 있으면 False."""
    plan = build_plan()
    conn.execute("BEGIN IMMEDIATE")
    try:
        state = {}
        for table in INSERT_ORDER:
            planned = {r[PK[table]] for r in plan[table]}
            state[table] = len(planned & _existing_ids(conn, table)), len(planned)
        if all(found == total for found, total in state.values()):
            conn.execute("ROLLBACK")
            return False
        if any(found for found, _ in state.values()):
            raise SeedError(f"시드가 일부만 존재한다{state}. 자동 삭제하지 않는다. 로컬 관리자 reset 절차를 사용할 것.")
        for table in INSERT_ORDER:
            _insert(conn, table, plan[table])
        conn.execute("COMMIT")
        return True
    except BaseException:
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise


def main() -> None:
    from backend.config import load_settings  # 서버와 같은 ONDAL_DB_PATH 설정을 따른다

    conn = init_db(load_settings().db_path)
    try:
        loaded = seed_database(conn)
    finally:
        conn.close()
    print("seed loaded" if loaded else "seed already present (no changes)")


if __name__ == "__main__":
    main()
