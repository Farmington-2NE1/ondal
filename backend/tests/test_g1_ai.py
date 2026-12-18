"""G1-2: AI-PARSE / AI-CLARIFY 라우트 검증 (권한·동의·초안 소유권·revision·503 매핑).

실행: python -m unittest backend.tests.test_g1_ai
제공자 호출은 어댑터 seam(ai_gateway._adapter)을 모의로 교체한다. 실제 LLM을 호출하지 않는 테스트 fixture다.
실제 어댑터 경로는 키가 없을 때 503으로만 떨어지는지(조용한 mock 성공 없음) 별도 클래스에서 확인한다.
"""
import unittest
import uuid
from unittest import mock

from backend.schemas.ai import AI_FIELDS
from backend.services import ai_gateway
from backend.tests.g1_base import ELDER1, ELDER2, GUARDIAN1, ONDAL1, G1Base, senior

DRAFT_ID = "88888888-8888-4888-8888-888888888888"

# backend/ai/fixtures/integration.json과 같은 12필드(첫 통합 시나리오: 시간 누락 -> 보완)
MISSING_TIME = {"category": "hospital", "datetime": None, "place": "샘플의원 정문", "need_car": False,
                "need_wheelchair": False, "notes": "", "missing_fields": ["datetime"],
                "followup_question": "내일 몇 시에 만날까요? 날짜와 시간을 함께 말씀해 주세요.",
                "confirm_text": None, "warnings": [], "is_unsupported": False, "reject_reason": None}
CLARIFY_TIME = {"category": "hospital", "datetime": "2026-12-19T10:00:00+09:00", "place": "샘플의원 정문",
                "need_car": False, "need_wheelchair": False, "notes": "", "missing_fields": [],
                "followup_question": None,
                "confirm_text": "내일 오전 10시 샘플의원 정문에서 만나 병원에 같이 갈까요?",
                "warnings": [], "is_unsupported": False, "reject_reason": None}
READY = dict(CLARIFY_TIME)
UNSUPPORTED = {"category": None, "datetime": None, "place": "집", "need_car": False, "need_wheelchair": False,
               "notes": "", "missing_fields": ["category", "datetime"], "followup_question": None, "confirm_text": None,
               "warnings": [], "is_unsupported": True, "reject_reason": "주사 등 의료행위는 지원하지 않아요."}


class FakeAIError(Exception):
    """D의 AIOutputError 자리(테스트용). code는 계약과 같다."""
    code = "AI_TIMEOUT_OR_INVALID_OUTPUT"


class FakeAdapter:
    """어댑터 대역. queue에서 순서대로 결과를 돌려주고, 실패를 지정하면 예외를 올린다."""

    def __init__(self, results=None, error=None):
        self.queue = list(results or [])
        self.error = error
        self.calls: list[tuple] = []

    async def _result(self, kind, *args):
        self.calls.append((kind, *args))
        if self.error is not None:
            raise self.error
        return self.queue.pop(0) if self.queue else dict(MISSING_TIME)

    async def parse(self, raw_text, context):
        return await self._result("parse", raw_text, context)

    async def clarify(self, prev_request, reply_text, context):
        return await self._result("clarify", prev_request, reply_text, context)


class AITestBase(G1Base):
    def setUp(self):
        super().setUp()
        self.fake = FakeAdapter()
        self._use(self.fake)

    def _use(self, adapter):
        patcher = mock.patch.object(ai_gateway, "_adapter",
                                    lambda: {"error": FakeAIError, "parse": adapter.parse, "clarify": adapter.clarify})
        patcher.start()
        self.addCleanup(patcher.stop)

    def approve_guardian(self, phone, senior_n=1):
        gid = self.db_one("SELECT id FROM users WHERE phone=?", phone)["id"]
        self.db_exec("INSERT INTO family_connections(id,guardian_user_id,guardian_phone,senior_id,relation,status,"
                     "expires_at,created_at) VALUES(?,?,?,?,?,'approved',?,?)", str(uuid.uuid4()), gid, phone,
                     senior(senior_n), "자녀", "2026-12-19T08:00:00.000Z", "2026-12-18T08:00:00.000Z")

    def parse(self, raw_text="내일 샘플의원 정문에서 만나 병원에 같이 가 주세요", senior_n=1,
              draft_id=DRAFT_ID, role="elder", phone=ELDER1):
        body = {"raw_text": raw_text, "senior_id": senior(senior_n), "client_draft_id": draft_id}
        return self.client.post("/api/ai/parse-request", json=body, headers=self.hdr(role, phone))

    def clarify(self, draft_id, prev, reply="내일 오전 10시요", role="elder", phone=ELDER1):
        body = {"draft_id": draft_id, "prev_request": prev, "reply_text": reply}
        return self.client.post("/api/ai/clarify-request", json=body, headers=self.hdr(role, phone))

    def draft_row(self, draft_id=DRAFT_ID):
        return self.db_one("SELECT * FROM ai_drafts WHERE id=?", draft_id)

    def draft_events(self, draft_id=DRAFT_ID):
        return self.db_one("SELECT count(*) FROM event_logs WHERE draft_id=? AND event_type='draft_generated'",
                           draft_id)[0]


class ParseTest(AITestBase):
    def test_missing_time_saves_draft_and_returns_twelve_fields(self):
        self.fake.queue = [dict(MISSING_TIME)]
        r = self.parse()
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        self.assertEqual(list(body["data"]), list(AI_FIELDS))  # 정확히 12필드, 계약 순서
        self.assertEqual(len(body["data"]), 12)
        self.assertIsNone(body["data"]["datetime"])
        self.assertEqual(body["data"]["missing_fields"], ["datetime"])
        self.assertTrue(body["data"]["followup_question"])
        self.assertIsNone(body["data"]["confirm_text"])
        meta = body["meta"]
        self.assertEqual(meta["draft_id"], DRAFT_ID)  # client_draft_id를 그대로 초안 id로 쓴다
        self.assertEqual((meta["revision"], meta["model_mode"]), (1, "live"))
        self.assertTrue(meta["request_id"])
        self.assertNotIn("need_button_input", meta)
        row = self.draft_row()
        self.assertEqual((row["senior_id"], row["revision"], row["clarification_count"], row["model_mode"]),
                         (senior(1), 1, 0, "live"))
        self.assertEqual((row["created_by_user_id"], row["generated_at"]),
                         (self.db_one("SELECT id FROM users WHERE phone=?", ELDER1)["id"], "2026-12-18T08:00:00.000Z"))
        self.assertEqual(self.draft_events(), 1)

    def test_context_and_text_passed_to_adapter(self):
        self.fake.queue = [dict(MISSING_TIME)]
        self.parse(raw_text="내일 오전 10시 병원")
        kind, raw_text, context = self.fake.calls[0]
        self.assertEqual((kind, raw_text), ("parse", "내일 오전 10시 병원"))
        self.assertEqual(sorted(context), ["allowed_categories", "home_location", "now_iso", "timezone"])
        self.assertEqual(context["now_iso"], "2026-12-18T17:00:00+09:00")
        self.assertEqual(context["timezone"], "Asia/Seoul")
        self.assertEqual(len(context["allowed_categories"]), 8)
        self.assertEqual(context["home_location"], "등록된 집")  # 실제 주소는 외부로 보내지 않는다
        self.assertNotIn("샘플2동", context["home_location"])

    def test_ready_and_unsupported_branches(self):
        self.fake.queue = [dict(READY)]
        d = self.parse().json()["data"]
        self.assertEqual((d["datetime"], d["missing_fields"], d["confirm_text"] is not None),
                         ("2026-12-19T10:00:00+09:00", [], True))
        self.fake.queue = [dict(UNSUPPORTED)]
        u = self.parse(draft_id=str(uuid.uuid4())).json()["data"]
        self.assertTrue(u["is_unsupported"])
        self.assertTrue(u["reject_reason"])
        self.assertIsNone(u["confirm_text"])

    def test_reparse_same_draft_resets_revision_and_keeps_single_event(self):
        self.fake.queue = [dict(MISSING_TIME), dict(READY)]
        self.assertEqual(self.parse().status_code, 200)
        again = self.parse()
        self.assertEqual((again.json()["meta"]["revision"], again.json()["meta"]["draft_id"]), (1, DRAFT_ID))
        self.assertEqual(self.db_one("SELECT count(*) FROM ai_drafts")[0], 1)
        self.assertEqual(self.db_one("SELECT count(*) FROM ai_drafts WHERE revision=1 AND clarification_count=0")[0], 1)
        self.assertEqual(self.draft_events(), 1)

    def test_client_draft_id_is_normalized_to_canonical_uuid(self):
        self.fake.queue = [dict(MISSING_TIME)]
        self.assertEqual(self.parse(draft_id=DRAFT_ID.upper()).json()["meta"]["draft_id"], DRAFT_ID)



class ClarifyTest(AITestBase):
    def test_first_integration_flow_keeps_place_and_category(self):
        """첫 통합 시나리오: 시간 빠진 병원 동행 -> 추가 질문 -> '내일 오전 10시요' -> 장소·분류 유지 확인."""
        import json
        self.fake.queue = [dict(MISSING_TIME), dict(CLARIFY_TIME)]
        first = self.parse("내일 샘플의원 정문에서 만나 병원에 같이 가 주세요").json()
        prev = first["data"]
        self.assertIsNone(prev["datetime"])  # 1) 시간이 빠진 요청
        self.assertTrue(prev["followup_question"])  # 2) 추가 질문
        r = self.clarify(first["meta"]["draft_id"], prev, reply="내일 오전 10시요")  # 3) 보완 답변
        self.assertEqual(r.status_code, 200, r.text)
        body = r.json()
        data, meta = body["data"], body["meta"]
        self.assertEqual(data["datetime"], "2026-12-19T10:00:00+09:00")  # 4) 시간이 채워짐
        self.assertEqual((data["category"], data["place"]), ("hospital", "샘플의원 정문"))  # 기존 값 유지
        self.assertEqual(data["missing_fields"], [])
        self.assertTrue(data["confirm_text"])
        self.assertIsNone(data["followup_question"])
        self.assertEqual(list(data), list(AI_FIELDS))
        self.assertEqual((meta["draft_id"], meta["revision"], meta["model_mode"]), (DRAFT_ID, 2, "live"))
        row = self.draft_row()
        self.assertEqual((row["revision"], row["clarification_count"]), (2, 1))
        self.assertEqual(row["result_json"], json.dumps(data, ensure_ascii=False, separators=(",", ":")))
        self.assertEqual(self.draft_events(), 1)  # 보완은 같은 draft_generated 이벤트를 갱신한다
        kind, prev_sent, reply, context = self.fake.calls[1]
        self.assertEqual((kind, reply), ("clarify", "내일 오전 10시요"))
        self.assertEqual(prev_sent, prev)  # 서버 저장 결과를 그대로 어댑터에 넘긴다

    def test_stale_or_mismatched_prev_request_conflicts(self):
        self.fake.queue = [dict(MISSING_TIME)]
        first = self.parse().json()
        draft_id = first["meta"]["draft_id"]
        stale = dict(first["data"], datetime="2026-12-19T09:00:00+09:00")  # 다른 revision을 본 클라이언트
        self.assert_error(self.clarify(draft_id, stale), 409, "DRAFT_REVISION_CONFLICT")
        self.assertEqual(self.db_one("SELECT revision FROM ai_drafts WHERE id=?", draft_id)["revision"], 1)
        self.assertEqual(len(self.fake.calls), 1)  # 검증 실패 시 외부 호출 없음

    def test_unknown_draft_and_invalid_prev_shape(self):
        first = self.parse().json()
        self.assert_error(self.clarify(str(uuid.uuid4()), first["data"]), 400, "INVALID_PREVIOUS_DRAFT")
        self.assert_error(self.clarify(first["meta"]["draft_id"], {"category": "hospital"}), 400, "INVALID_PREVIOUS_DRAFT")
        self.assert_error(self.clarify(first["meta"]["draft_id"], dict(first["data"], extra=1)), 400, "INVALID_PREVIOUS_DRAFT")
        self.assert_error(self.clarify(first["meta"]["draft_id"], dict(first["data"], need_car="false")), 400, "INVALID_PREVIOUS_DRAFT")
        self.assert_error(self.clarify(first["meta"]["draft_id"], dict(first["data"], datetime="2026-12-19 10:00")),
                          400, "INVALID_PREVIOUS_DRAFT")  # +09:00 ISO가 아님
        self.assertEqual(len(self.fake.calls), 1)

    def test_clarify_limit_sets_need_button_input(self):
        self.fake.queue = [dict(MISSING_TIME)] + [dict(MISSING_TIME)] * 3
        first = self.parse().json()
        prev, draft_id = first["data"], first["meta"]["draft_id"]
        metas = []
        for _ in range(3):
            r = self.clarify(draft_id, prev)
            self.assertEqual(r.status_code, 200, r.text)
            metas.append(r.json()["meta"])
            prev = r.json()["data"]
        self.assertEqual([m.get("need_button_input") for m in metas], [None, None, True])  # 3회째에 버튼 대체 안내
        self.assertEqual([m["revision"] for m in metas], [2, 3, 4])
        self.assertEqual(self.db_one("SELECT clarification_count FROM ai_drafts WHERE id=?", draft_id)[0], 3)


    def test_owner_only_and_permission_checks(self):
        self.approve_guardian(GUARDIAN1, 1)
        self.fake.queue = [dict(MISSING_TIME)]
        first = self.parse().json()  # 초안 소유자 = 어르신01
        # 승인 보호자는 이 어르신에게 접근 가능하지만 남의 초안은 쓸 수 없다(소유자 검사)
        self.assert_error(self.clarify(first["meta"]["draft_id"], first["data"], role="guardian", phone=GUARDIAN1),
                          403, "FORBIDDEN")
        self.assert_error(self.clarify(first["meta"]["draft_id"], first["data"], phone=ELDER2), 403, "FORBIDDEN")
        self.assert_error(self.clarify(first["meta"]["draft_id"], first["data"], role="ondal", phone=ONDAL1), 403, "FORBIDDEN")
        self.assert_error(self.parse(senior_n=2), 403, "FORBIDDEN")
        self.assert_error(self.parse(role="ondal", phone=ONDAL1), 403, "FORBIDDEN")
        self.assert_error(self.client.post("/api/ai/parse-request",
                                           json={"raw_text": "x", "senior_id": senior(1), "client_draft_id": DRAFT_ID}),
                          401, "UNAUTHENTICATED")
        self.assertEqual(self.clarify(first["meta"]["draft_id"], first["data"]).status_code, 200)  # 본인은 통과

    def test_approved_guardian_can_parse_for_senior(self):
        self.approve_guardian(GUARDIAN1, 1)
        self.fake.queue = [dict(MISSING_TIME)]
        r = self.parse(role="guardian", phone=GUARDIAN1)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(self.draft_row()["created_by_user_id"],
                         self.db_one("SELECT id FROM users WHERE phone=?", GUARDIAN1)["id"])

    def test_other_users_cannot_reparse_same_draft_id(self):
        self.approve_guardian(GUARDIAN1, 1)
        self.fake.queue = [dict(MISSING_TIME)]
        self.parse()
        self.fake.queue = [dict(MISSING_TIME)]
        self.assert_error(self.parse(role="guardian", phone=GUARDIAN1), 403, "FORBIDDEN")  # 초안 소유자 불일치
        self.assertEqual(self.db_one("SELECT count(*) FROM ai_drafts")[0], 1)

    def test_consent_required_blocks_ai(self):
        self.db_exec("UPDATE users SET consented_at=NULL WHERE phone=?", ELDER1)
        self.assert_error(self.parse(), 403, "FORBIDDEN")
        self.assertEqual(self.fake.calls, [])  # 권한/동의 검사 실패 시 외부 호출 없음
        self.assertEqual(self.db_one("SELECT count(*) FROM ai_drafts")[0], 0)


class ValidationTest(AITestBase):
    def test_invalid_text_400(self):
        for text in ("", "   ", "가" * 2001):
            self.assert_error(self.parse(raw_text=text), 400, "INVALID_TEXT")
        self.assertEqual(self.fake.calls, [])
        self.assertEqual(self.db_one("SELECT count(*) FROM ai_drafts")[0], 0)

    def test_body_shape_errors(self):
        h = self.hdr("elder", ELDER1)
        self.assert_error(self.client.post("/api/ai/parse-request", json={"raw_text": "x"}, headers=h), 400, "VALIDATION_ERROR")
        self.assert_error(self.client.post("/api/ai/parse-request", json={"raw_text": "x", "senior_id": senior(1),
                                                                         "client_draft_id": DRAFT_ID, "extra": 1}, headers=h),
                          400, "VALIDATION_ERROR")
        self.assert_error(self.client.post("/api/ai/clarify-request",
                                           json={"draft_id": DRAFT_ID, "reply_text": "x"}, headers=h), 400, "VALIDATION_ERROR")


class AdapterFailureTest(AITestBase):
    def test_adapter_error_maps_to_503_without_mock_fallback(self):
        self._use(FakeAdapter(error=FakeAIError("quota")))
        r = self.parse()
        self.assert_error(r, 503, "AI_TIMEOUT_OR_INVALID_OUTPUT")
        self.assertNotIn("data", r.json())
        self.assertEqual("meta" in r.json(), True)
        self.assertEqual(self.db_one("SELECT count(*) FROM ai_drafts")[0], 0)  # 실패는 초안을 만들지 않는다
        self.assertEqual(self.db_one("SELECT count(*) FROM event_logs WHERE event_type='draft_generated'")[0], 0)


class RealAdapterUnavailableTest(G1Base):
    """어댑터 seam을 바꾸지 않고 실제 backend/ai 경로를 확인한다. 키가 없으므로 네트워크 호출 없이 503이어야 한다."""

    def test_real_adapter_without_key_is_503(self):
        import os
        from unittest import mock as _mock
        body = {"raw_text": "내일 오전 10시 병원에 같이 가 주세요", "senior_id": senior(1), "client_draft_id": DRAFT_ID}
        env = {"GEMINI_API_KEY": "", "SERVICE_AI_PROVIDER": "gemini", "AI_API_KEY": ""}
        with _mock.patch.dict(os.environ, env):
            r = self.client.post("/api/ai/parse-request", json=body, headers=self.hdr("elder", ELDER1))
        self.assertEqual(r.status_code, 503, r.text)
        self.assertEqual(r.json()["error"]["code"], "AI_TIMEOUT_OR_INVALID_OUTPUT")
        self.assertEqual(self.db_one("SELECT count(*) FROM ai_drafts")[0], 0)


if __name__ == "__main__":
    unittest.main()

