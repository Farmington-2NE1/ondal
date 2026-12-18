"""backend/ai 어댑터 호출 게이트웨이(D 소유 모듈을 C 라우트에서 쓰는 경계).

책임 분리: 제공자 입출력·12필드 정규화·지원범위 판별은 D(backend/ai), 권한·DB·초안·timeout·오류 매핑은 C.
- 어댑터는 호출 시점에 지연 import한다. D 의존성(jsonschema)이 없어도 앱 기동과 다른 라우트가 죽지 않는다.
- 전체 10초 예산을 여기서 한 번 더 강제한다(asyncio.wait_for).
- 실패는 자동 mock 대체 없이 503 AI_TIMEOUT_OR_INVALID_OUTPUT으로만 매핑한다(계약).
- 키·발화 원문·전화번호·주소는 로깅하지 않는다. 외부에는 실제 주소 대신 등록 여부 표식만 넘긴다.
"""
from __future__ import annotations

import asyncio
import os

from backend.envelope import ApiError
from backend.models.seed_data import CATEGORIES
from backend.services import clock

AI_TIMEOUT_SECONDS = 10
TIMEZONE = "Asia/Seoul"
# D의 _context_payload가 같은 상수로 치환한다. 여기서도 실제 주소 대신 표식만 넘겨 외부 전송을 막는다.
HOME_PRESENT_MARKER = "등록된 집"
_DEFAULT_MAX_CHARS = 2000


def _unavailable() -> ApiError:
    return ApiError(503, "AI_TIMEOUT_OR_INVALID_OUTPUT",
                    "AI 분석을 사용할 수 없습니다. 다시 시도하거나 버튼·글자로 입력해 주세요.")


def max_input_chars() -> int:
    """AI_MAX_INPUT_CHARS(기본 2000). 값이 이상하면 기본값을 쓴다."""
    try:
        value = int(os.getenv("AI_MAX_INPUT_CHARS", str(_DEFAULT_MAX_CHARS)))
    except (TypeError, ValueError):
        return _DEFAULT_MAX_CHARS
    return value if 1 <= value <= _DEFAULT_MAX_CHARS else _DEFAULT_MAX_CHARS


def build_context(senior) -> dict:
    """C가 권한 확인 뒤 구성하는 AIContext. now/timezone/집 등록 여부/허용 카테고리만 넘긴다."""
    registered_home = bool(senior is not None and senior["address"])
    return {"now_iso": clock.to_api(clock.now()), "timezone": TIMEZONE,
            "home_location": HOME_PRESENT_MARKER if registered_home else None,
            "allowed_categories": list(CATEGORIES)}


def model_mode() -> str:
    """성공 결과는 live다. 어댑터가 모의 결과로 자동 대체하지 않으므로 mock을 표시하지 않는다."""
    return "live"


def _adapter() -> dict:
    """D 어댑터 접근자(테스트에서 교체 가능). 미설치/설정 오류는 503으로 매핑한다."""
    try:
        from backend.ai import AIOutputError, clarify_request, parse_request
    except Exception:  # noqa: BLE001 - ImportError(jsonschema 미설치) 등도 제공자 없음과 같이 503
        raise _unavailable() from None
    return {"error": AIOutputError, "parse": parse_request, "clarify": clarify_request}


async def _call(coro_factory, adapter: dict) -> dict:
    try:
        return await asyncio.wait_for(coro_factory(), timeout=AI_TIMEOUT_SECONDS)
    except ApiError:
        raise
    except adapter["error"]:
        raise _unavailable() from None
    except asyncio.TimeoutError:
        raise _unavailable() from None
    except ValueError as exc:
        # 어댑터 계약: INVALID_TEXT/INVALID_PREVIOUS_DRAFT는 400, 그 밖의 값 오류는 503.
        message = str(exc)
        if message == "INVALID_TEXT":
            raise ApiError(400, "INVALID_TEXT", "음성·텍스트 입력을 확인해 주세요.") from None
        if message == "INVALID_PREVIOUS_DRAFT":
            raise ApiError(400, "INVALID_PREVIOUS_DRAFT", "이전 초안 형식이 올바르지 않습니다.") from None
        raise _unavailable() from None
    except Exception:  # noqa: BLE001 - 제공자/전송 계층의 임의 예외도 조용한 성공 없이 503
        raise _unavailable() from None


async def parse(raw_text: str, context: dict) -> dict:
    adapter = _adapter()
    return await _call(lambda: adapter["parse"](raw_text, context), adapter)


async def clarify(prev_request: dict, reply_text: str, context: dict) -> dict:
    adapter = _adapter()
    return await _call(lambda: adapter["clarify"](prev_request, reply_text, context), adapter)
