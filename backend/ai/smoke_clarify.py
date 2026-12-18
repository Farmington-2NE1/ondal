"""Opt-in live smoke test: python -m backend.ai.smoke_clarify."""

import asyncio
import os
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from . import AIContext, AIOutputError, clarify_request, parse_request


async def main() -> None:
    provider = os.getenv("SERVICE_AI_PROVIDER", "gemini").strip()
    key_name = {"gemini": "GEMINI_API_KEY", "openrouter": "AI_API_KEY"}.get(provider)
    if not key_name:
        raise SystemExit("미실행: 지원하지 않는 SERVICE_AI_PROVIDER입니다.")
    if not os.getenv(key_name, "").strip():
        raise SystemExit(f"미실행: 이 터미널에 {key_name}가 설정되지 않았습니다.")

    now = datetime.now(ZoneInfo("Asia/Seoul"))
    expected = datetime.combine(now.date() + timedelta(days=1), time(10), now.tzinfo)
    context: AIContext = {
        "now_iso": now.isoformat(),
        "timezone": "Asia/Seoul",
        "home_location": None,
        "allowed_categories": ["hospital"],
    }

    try:
        draft = await parse_request("내일 샘플의원 정문에서 만나 병원에 같이 가 주세요", context)
    except AIOutputError as exc:
        raise SystemExit(f"1턴 실패: {exc.code} ({exc.reason or 'invalid_or_unavailable'})") from None
    if not (
        draft["category"] == "hospital"
        and draft["place"] == "샘플의원 정문"
        and draft["datetime"] is None
        and draft["missing_fields"] == ["datetime"]
        and draft["followup_question"]
        and draft["confirm_text"] is None
        and not draft["is_unsupported"]
    ):
        raise SystemExit("1턴 실패: 병원 동행·만남 장소·시간 누락 질문 조건이 일치하지 않습니다.")
    print("1턴 통과: datetime=null, missing_fields=['datetime'], 추가 질문 있음.", flush=True)

    try:
        result = await clarify_request(draft, "내일 오전 10시요", context)
    except AIOutputError as exc:
        raise SystemExit(f"2턴 실패: {exc.code} ({exc.reason or 'invalid_or_unavailable'})") from None
    if not (
        result["datetime"] is not None
        and datetime.fromisoformat(result["datetime"]) == expected
        and all(result[key] == draft[key] for key in ("category", "place", "need_car", "need_wheelchair"))
        and not result["missing_fields"]
        and result["followup_question"] is None
        and result["confirm_text"]
        and not result["is_unsupported"]
    ):
        raise SystemExit("2턴 실패: 내일 10시·기존 값 유지·확인 조건이 일치하지 않습니다.")
    print(f"2턴 통과: {result['datetime']}, 기존 분류·장소·이동 조건 유지, 확인 문장 있음.")


if __name__ == "__main__":
    asyncio.run(main())