import io
import json
import time
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from . import AIOutputError, clarify_request, parse_request
from .service import _SCHEMA, _context_payload, _validate_result


CONTEXT = {
    "now_iso": "2026-12-18T08:00:00+00:00",
    "timezone": "Asia/Seoul",
    "home_location": "외부 전송 금지 테스트 주소",
    "allowed_categories": ["hospital"],
}
COMPLETE = {
    "category": "hospital",
    "datetime": "2026-12-19T10:00:00+09:00",
    "place": "샘플의원 정문",
    "need_car": False,
    "need_wheelchair": False,
    "notes": "",
    "missing_fields": [],
    "followup_question": None,
    "confirm_text": "12월 19일 오전 10시 샘플의원 정문에서 병원 동행, 차량과 휠체어는 필요 없나요?",
    "warnings": [],
    "is_unsupported": False,
    "reject_reason": None,
}
INCOMPLETE = dict(
    COMPLETE, datetime=None, missing_fields=["datetime"],
    followup_question="내일 몇 시에 만날까요? 날짜와 시간을 함께 말씀해 주세요.", confirm_text=None,
)


class OpenRouterServiceTest(unittest.IsolatedAsyncioTestCase):
    def test_handoff_fixtures_match_current_contract(self):
        fixture = json.loads(
            Path(__file__).with_name("fixtures").joinpath("integration.json").read_text(encoding="utf-8")
        )
        context = _context_payload(dict(CONTEXT, now_iso=fixture["server_now_iso"]))
        cases = fixture["cases"]
        for name, case in cases.items():
            with self.subTest(name=name):
                _validate_result(case["response"]["data"], context)
                self.assertEqual(case["response"]["meta"]["model_mode"], "mock")

        before, after = (cases[key]["response"] for key in ("missing_time", "clarify_time"))
        self.assertEqual(before["meta"]["draft_id"], after["meta"]["draft_id"])
        self.assertEqual(after["meta"]["revision"], before["meta"]["revision"] + 1)
        self.assertEqual(before["data"]["missing_fields"], ["datetime"])
        self.assertEqual(after["data"]["datetime"], "2026-12-19T10:00:00+09:00")
        for key in ("category", "place", "need_car", "need_wheelchair", "notes"):
            self.assertEqual(before["data"][key], after["data"][key])
        self.assertTrue(cases["unsupported"]["response"]["data"]["missing_fields"])
        self.assertTrue(cases["unsupported"]["response"]["data"]["is_unsupported"])

    def setUp(self):
        self.enterContext(patch.dict("os.environ", {
            "AI_API_KEY": "mock-only", "SERVICE_AI_PROVIDER": "openrouter",
        }, clear=True))
        self.open = self.enterContext(patch("backend.ai.service.build_opener", return_value=Mock())).return_value.open

    def respond(self, result):
        self.open.return_value = io.BytesIO(json.dumps({
            "choices": [{"finish_reason": "stop", "message": {"content": json.dumps(result)}}],
        }).encode())

    def sent(self):
        request = self.open.call_args.args[0]
        return request, json.loads(request.data)

    async def test_complete_single_call_with_default_model_and_schema(self):
        self.respond(COMPLETE)
        self.assertEqual(await parse_request("내일 오전 10시 샘플의원 정문에서 같이 가요", CONTEXT), COMPLETE)
        self.open.assert_called_once()
        request, body = self.sent()
        self.assertEqual(request.full_url, "https://openrouter.ai/api/v1/chat/completions")
        self.assertEqual(request.get_header("Authorization"), "Bearer mock-only")
        self.assertEqual(body["model"], "openai/gpt-6-luna")
        self.assertFalse(body["provider"]["allow_fallbacks"])
        self.assertEqual(body["response_format"]["json_schema"]["schema"]["required"], _SCHEMA["required"])
        context_sent = json.loads(body["messages"][1]["content"])
        self.assertEqual(context_sent["now_iso"], "2026-12-18T17:00:00+09:00")
        self.assertNotIn(CONTEXT["home_location"], request.data.decode())

    async def test_missing_time_and_clarification_with_replacement_model(self):
        self.respond(INCOMPLETE)
        self.assertEqual(await parse_request("내일 샘플의원 정문에 같이 가요", CONTEXT), INCOMPLETE)
        self.open.assert_called_once()
        self.open.reset_mock()
        self.respond(COMPLETE)
        with patch.dict("os.environ", {"AI_MODEL": "test/alternate-model"}):
            self.assertEqual(await clarify_request(INCOMPLETE, "내일 오전 10시요", CONTEXT), COMPLETE)
        self.open.assert_called_once()
        _, body = self.sent()
        self.assertEqual(body["model"], "test/alternate-model")
        user_data = json.loads(body["messages"][1]["content"])
        self.assertEqual(user_data["prev_request"], INCOMPLETE)
        self.assertEqual(user_data["reply_text"], "내일 오전 10시요")

    async def test_dialect_and_relative_date_roundtrip(self):
        text = "낼 아침 열 시에 샘플의원 정문으로 같이 가주이소."
        self.respond(COMPLETE)
        self.assertEqual((await parse_request(text, CONTEXT))["datetime"], "2026-12-19T10:00:00+09:00")
        self.open.assert_called_once()
        self.assertEqual(json.loads(self.sent()[1]["messages"][1]["content"])["raw_text"], text)

    async def test_unsupported_takes_priority_over_missing_fields(self):
        result = dict(INCOMPLETE, is_unsupported=True, reject_reason="의료행위는 지원하지 않아요.",
                      category=None, missing_fields=["category", "datetime"], followup_question=None)
        self.respond(result)
        self.assertEqual(await clarify_request(INCOMPLETE, "주사도 놔주세요", CONTEXT), result)
        self.open.assert_called_once()

    async def test_invalid_structures_and_meaning_are_not_retried(self):
        for result in (
            dict(COMPLETE, status="waiting"), dict(COMPLETE, need_car="false"),
            dict(COMPLETE, datetime="2026-12-19T10:00:00Z"),
            dict(COMPLETE, datetime="2026-02-30T10:00:00+09:00"),
            dict(COMPLETE, datetime="2026-12-18T16:54:59+09:00"),
            dict(COMPLETE, category="shopping"), dict(COMPLETE, confirm_text=" "),
            dict(INCOMPLETE, missing_fields=[]), dict(INCOMPLETE, missing_fields=["datetime", "datetime"]),
            dict(INCOMPLETE, followup_question=None), dict(COMPLETE, is_unsupported=True),
        ):
            with self.subTest(result=result):
                self.open.reset_mock()
                self.respond(result)
                with self.assertRaisesRegex(AIOutputError, "AI_TIMEOUT_OR_INVALID_OUTPUT"):
                    await parse_request("같이 가요", CONTEXT)
                self.open.assert_called_once()

    async def test_total_timeout_is_sanitized_and_not_retried(self):
        def slow_open(*args, **kwargs):
            time.sleep(0.1)
            raise TimeoutError("provider details must not be returned")

        self.open.side_effect = slow_open
        with patch("backend.ai.service._TIMEOUT", 0.02):
            with self.assertRaisesRegex(AIOutputError, "^AI_TIMEOUT_OR_INVALID_OUTPUT$"):
                await parse_request("같이 가요", CONTEXT)
        self.open.assert_called_once()

    async def test_unconfigured_or_invalid_input_does_not_call_provider(self):
        with patch.dict("os.environ", {"AI_API_KEY": ""}):
            with self.assertRaises(AIOutputError):
                await parse_request("같이 가요", CONTEXT)
        with self.assertRaisesRegex(ValueError, "INVALID_TEXT"):
            await parse_request(" ", CONTEXT)
        with self.assertRaisesRegex(ValueError, "INVALID_PREVIOUS_DRAFT"):
            await clarify_request({}, "오전 10시요", CONTEXT)
        self.open.assert_not_called()