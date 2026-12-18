"""시각 도우미. 서비스/envelope는 반드시 clock.now()로 현재 시각을 얻는다(테스트에서 교체 가능)."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))


def now() -> datetime:
    return datetime.now(timezone.utc)


def to_api(value: datetime) -> str:
    """timezone-aware datetime -> API 시각(+09:00)."""
    return value.astimezone(KST).isoformat(timespec="seconds")


def from_db(text: str) -> datetime:
    """고정폭 UTC DB 문자열(YYYY-MM-DDTHH:MM:SS.mmmZ) -> aware datetime."""
    return datetime.strptime(text, "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=timezone.utc)
