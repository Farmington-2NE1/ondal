"""SQLite 연결과 스키마 보장 (G0-1). docs/db_schema.md 16테이블 기준.

- 연결마다 foreign_keys=ON, busy_timeout=5000.
- 스키마 버전은 PRAGMA user_version(=1). 기존 DB를 자동으로 지우거나 초기화하지 않는다.
- DB 시각은 고정폭 UTC 문자열(YYYY-MM-DDTHH:MM:SS.mmmZ). API용 +09:00 변환은 상위 계층 몫.
"""
from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from backend.models.ddl import DDL

SCHEMA_VERSION = 1
DEFAULT_DB_PATH = Path(__file__).resolve().parents[2] / "data" / "ondal.db"

TABLES = (
    "users", "centers", "seniors", "ondals", "auth_challenges", "sessions",
    "family_connections", "ai_drafts", "help_requests", "reviews", "blocks",
    "visit_tokens", "recruitment_posts", "recruitment_applications",
    "event_logs", "public_dong_stats",
)


class SchemaError(RuntimeError):
    """기존 DB의 스키마 버전/상태가 예상과 다를 때."""


def db_time(value: datetime) -> str:
    """timezone-aware datetime -> 고정폭 UTC 문자열."""
    if value.tzinfo is None:
        raise ValueError("timezone-aware datetime이 필요하다")
    utc = value.astimezone(timezone.utc)
    return utc.strftime("%Y-%m-%dT%H:%M:%S.") + f"{utc.microsecond // 1000:03d}Z"


def connect(db_path: str | Path | None = None, check_same_thread: bool = True) -> sqlite3.Connection:
    """연결 생성. 미지정 시 data/ondal.db. 테스트는 임시 경로/':memory:'를 주입한다.

    autocommit 모드(isolation_level=None)이며 트랜잭션은 호출자가 BEGIN/COMMIT으로 명시한다.
    """
    target = DEFAULT_DB_PATH if db_path is None else db_path
    if str(target) != ":memory:":
        Path(target).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), isolation_level=None, check_same_thread=check_same_thread)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 5000")
    return conn


@contextmanager
def transaction(conn: sqlite3.Connection):
    """짧은 BEGIN IMMEDIATE 트랜잭션. 예외 시 롤백, 정상 종료 시 커밋."""
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield conn
    except BaseException:
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise
    else:
        conn.execute("COMMIT")


def init_schema(conn: sqlite3.Connection) -> bool:
    """빈 DB(user_version=0)에만 DDL을 만들고 True. 이미 v1이면 아무것도 하지 않고 False.

    기존 테이블을 삭제/재생성하지 않는다. 알 수 없는 상태면 SchemaError.
    """
    version = conn.execute("PRAGMA user_version").fetchone()[0]
    if version == SCHEMA_VERSION:
        return False
    if version != 0:
        raise SchemaError(f"지원하지 않는 user_version={version}")
    existing = conn.execute(
        "SELECT count(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    ).fetchone()[0]
    if existing:
        raise SchemaError("user_version=0이지만 테이블이 이미 있다. 자동 초기화하지 않는다.")
    # DDL과 user_version을 한 트랜잭션으로 묶는다(실패 시 롤백).
    try:
        conn.executescript(f"BEGIN;\n{DDL}\nPRAGMA user_version = {SCHEMA_VERSION};\nCOMMIT;")
    except BaseException:
        if conn.in_transaction:
            conn.execute("ROLLBACK")
        raise
    return True


def init_db(db_path: str | Path | None = None) -> sqlite3.Connection:
    """연결 + 스키마 보장. 기존 데이터는 건드리지 않는다."""
    conn = connect(db_path)
    try:
        init_schema(conn)
    except BaseException:
        conn.close()
        raise
    return conn
