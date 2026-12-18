"""G3 기능 검증 테스트: REQUEST-NOSHOW, BLOCK-CREATE/LIST/DELETE, RECRUIT-CREATE/LIST/APPLY/APPLICANTS."""
import unittest
from datetime import timedelta

from backend.tests.g1_base import ELDER1, ondal, senior
from backend.tests.test_g1_lifecycle import ONDAL3, ONDAL6, LifecycleBase

MISSING = "00000000-0000-4000-8000-000000000000"
SENSITIVE_KEYS = {"notes", "address", "phone", "meeting_address"}


class NoShowTest(LifecycleBase):
    def test_no_show_confirm_grace_version_and_recreate(self):
        rid, v = self.moving()

        # confirm 누락 / False -> 400
        r = self.client.post(f"/api/requests/{rid}/no-show",
                             json={"expected_version": v}, headers=self.hdr("elder", ELDER1))
        self.assert_error(r, 400, "CONFIRM_REQUIRED")
        r = self.client.post(f"/api/requests/{rid}/no-show",
                             json={"confirm": False, "expected_version": v}, headers=self.hdr("elder", ELDER1))
        self.assert_error(r, 400, "CONFIRM_REQUIRED")

        # ETA(17:20) + 30분(17:50) 1분 전(17:49) -> 409
        self.t += timedelta(minutes=49)
        r = self.client.post(f"/api/requests/{rid}/no-show",
                             json={"confirm": True, "expected_version": v}, headers=self.hdr("elder", ELDER1))
        self.assert_error(r, 409, "GRACE_NOT_ELAPSED_OR_STATE_CONFLICT")

        # 정확히 17:50 도달 — 버전 불일치는 409
        self.t += timedelta(minutes=1)
        r = self.client.post(f"/api/requests/{rid}/no-show",
                             json={"confirm": True, "expected_version": v + 9}, headers=self.hdr("elder", ELDER1))
        self.assert_error(r, 409, "GRACE_NOT_ELAPSED_OR_STATE_CONFLICT")

        # 정상 노쇼 확인 취소 -> 200 & 새 요청 생성 가능
        r = self.client.post(f"/api/requests/{rid}/no-show",
                             json={"confirm": True, "expected_version": v}, headers=self.hdr("elder", ELDER1))
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()["data"]
        self.assertEqual(data["status"], "canceled")
        self.assertTrue(data["can_create_new_request"])
        row = self.db_one("SELECT status, cancel_reason, ondal_id FROM help_requests WHERE id=?", rid)
        self.assertEqual((row["status"], row["cancel_reason"], row["ondal_id"]), ("canceled", "no_show", None))

        r2 = self.create()
        self.assertEqual(r2.status_code, 200, r2.text)

    def test_no_show_rejected_after_arrived(self):
        rid, v = self.at_arrived()
        self.t += timedelta(minutes=60)
        r = self.client.post(f"/api/requests/{rid}/no-show",
                             json={"confirm": True, "expected_version": v}, headers=self.hdr("elder", ELDER1))
        self.assert_error(r, 409, "GRACE_NOT_ELAPSED_OR_STATE_CONFLICT")


class BlockTest(LifecycleBase):
    def test_block_requires_done_history_and_valid_target(self):
        # 존재하지 않는 대상 -> 404
        r = self.client.post("/api/blocks",
                             json={"target_type": "ondal", "target_id": MISSING},
                             headers=self.hdr("elder", ELDER1))
        self.assertEqual(r.status_code, 404, r.text)

        # 완료 이력이 없는 온달 -> 403
        row = self.db_one(
            "SELECT id FROM ondals WHERE id NOT IN "
            "(SELECT ondal_id FROM help_requests WHERE senior_id=? AND status='done' AND ondal_id IS NOT NULL) LIMIT 1",
            senior(1),
        )
        self.assertIsNotNone(row)
        r = self.client.post("/api/blocks",
                             json={"target_type": "ondal", "target_id": row["id"]},
                             headers=self.hdr("elder", ELDER1))
        self.assertEqual(r.status_code, 403, r.text)

    def test_block_create_idempotent_list_and_delete(self):
        pair = self.db_one(
            "SELECT r.senior_id, u1.phone AS elder_phone, r.ondal_id, u2.phone AS ondal_phone "
            "FROM help_requests r "
            "JOIN seniors s ON s.id=r.senior_id JOIN users u1 ON u1.id=s.user_id "
            "JOIN ondals o ON o.id=r.ondal_id JOIN users u2 ON u2.id=o.user_id "
            "WHERE r.status='done' LIMIT 1"
        )
        self.assertIsNotNone(pair)
        eh = self.hdr("elder", pair["elder_phone"])
        oh = self.hdr("ondal", pair["ondal_phone"])

        # 어르신 -> 온달 차단 (중복 요청 시 동일 id 반환)
        r1 = self.client.post("/api/blocks",
                              json={"target_type": "ondal", "target_id": pair["ondal_id"]}, headers=eh)
        self.assertEqual(r1.status_code, 200, r1.text)
        bid_e = r1.json()["data"]["id"]
        r2 = self.client.post("/api/blocks",
                              json={"target_type": "ondal", "target_id": pair["ondal_id"]}, headers=eh)
        self.assertEqual(r2.status_code, 200, r2.text)
        self.assertEqual(r2.json()["data"]["id"], bid_e)

        # 온달 -> 어르신 차단 (양방향 각각 독립 보관)
        r3 = self.client.post("/api/blocks",
                              json={"target_type": "elder", "target_id": pair["senior_id"]}, headers=oh)
        self.assertEqual(r3.status_code, 200, r3.text)
        bid_o = r3.json()["data"]["id"]
        self.assertNotEqual(bid_e, bid_o)

        # 각자 목록 조회
        el = self.client.get("/api/blocks", headers=eh).json()["data"]
        ol = self.client.get("/api/blocks", headers=oh).json()["data"]
        self.assertTrue(any(b["id"] == bid_e and b["target_type"] == "ondal" and b["display_name"] for b in el))
        self.assertTrue(any(b["id"] == bid_o and b["target_type"] == "elder" and b["display_name"] for b in ol))

        # 타인 차단 삭제 시도 -> 403
        r_forbid = self.client.delete(f"/api/blocks/{bid_e}", headers=oh)
        self.assertEqual(r_forbid.status_code, 403, r_forbid.text)

        # 본인 차단 삭제 -> 본인 것만 삭제, 상대방 차단은 유지
        r_del = self.client.delete(f"/api/blocks/{bid_e}", headers=eh)
        self.assertEqual(r_del.status_code, 200, r_del.text)
        el_after = self.client.get("/api/blocks", headers=eh).json()["data"]
        ol_after = self.client.get("/api/blocks", headers=oh).json()["data"]
        self.assertFalse(any(b["id"] == bid_e for b in el_after))
        self.assertTrue(any(b["id"] == bid_o for b in ol_after))


class RecruitmentTest(LifecycleBase):
    def test_recruit_create_list_apply_withdraw_and_applicants(self):
        req = self.make_request()
        rid = req["id"]
        eh = self.hdr("elder", ELDER1)
        o3h = self.hdr("ondal", ONDAL3)
        o6h = self.hdr("ondal", ONDAL6)

        # 버전 불일치 -> 409
        r = self.client.post(f"/api/requests/{rid}/recruitment", json={"expected_version": 9}, headers=eh)
        self.assertEqual(r.status_code, 409, r.text)

        # 역공고 생성 -> 200 & 민감 필드 미노출
        r = self.client.post(f"/api/requests/{rid}/recruitment", json={"expected_version": 1}, headers=eh)
        self.assertEqual(r.status_code, 200, r.text)
        post = r.json()["data"]
        pid = post["id"]
        self.assertEqual(post["status"], "open")
        self.assertEqual(post["application_count"], 0)
        self.assertFalse(SENSITIVE_KEYS & set(post.keys()))

        # 동일 요청 중복 open 공고 생성 -> 409
        r_dup = self.client.post(f"/api/requests/{rid}/recruitment", json={"expected_version": 1}, headers=eh)
        self.assert_error(r_dup, 409, "RECRUITMENT_ALREADY_OPEN")

        # 타인 온달 목록 조회 차단 -> 403
        r_other = self.client.get(f"/api/ondals/{ondal(3)}/recruitments", headers=o6h)
        self.assertEqual(r_other.status_code, 403, r_other.text)

        # 조건 충족 온달(ONDAL3)에게 노출 & 민감 필드 미노출
        r_list = self.client.get(f"/api/ondals/{ondal(3)}/recruitments", headers=o3h)
        self.assertEqual(r_list.status_code, 200, r_list.text)
        items = r_list.json()["data"]
        matched = [x for x in items if x["id"] == pid]
        self.assertEqual(len(matched), 1)
        self.assertFalse(SENSITIVE_KEYS & set(matched[0].keys()))

        # 대면 요청에 청소년 온달(ondal 9)은 목록 미노출 + 직접 지원 시 400
        youth_phone = self.db_one(
            "SELECT u.phone FROM ondals o JOIN users u ON u.id=o.user_id WHERE o.id=?", ondal(9)
        )["phone"]
        yh = self.hdr("ondal", youth_phone)
        y_list = self.client.get(f"/api/ondals/{ondal(9)}/recruitments", headers=yh).json()["data"]
        self.assertFalse(any(x["id"] == pid for x in y_list))
        r_yapply = self.client.post(f"/api/recruitments/{pid}/applications", json={"action": "apply"}, headers=yh)
        self.assert_error(r_yapply, 400, "CANDIDATE_INELIGIBLE")

        # 지원 -> 지원자 조회 -> 철회 -> 재지원 + 추가 지원
        r_a1 = self.client.post(f"/api/recruitments/{pid}/applications", json={"action": "apply"}, headers=o3h)
        self.assertEqual(r_a1.status_code, 200, r_a1.text)
        self.assertEqual(r_a1.json()["data"]["status"], "applied")

        apps = self.client.get(f"/api/recruitments/{pid}/applications", headers=eh).json()["data"]
        self.assertEqual([a["ondal"]["id"] for a in apps], [ondal(3)])

        r_w = self.client.post(f"/api/recruitments/{pid}/applications", json={"action": "withdraw"}, headers=o3h)
        self.assertEqual(r_w.status_code, 200, r_w.text)
        self.assertEqual(r_w.json()["data"]["status"], "withdrawn")
        self.assertEqual(self.client.get(f"/api/recruitments/{pid}/applications", headers=eh).json()["data"], [])

        # 재지원(upsert) & ONDAL6 지원 -> 여전히 요청 상태는 waiting(수락 아님)
        self.assertEqual(
            self.client.post(f"/api/recruitments/{pid}/applications", json={"action": "apply"}, headers=o3h).status_code,
            200,
        )
        self.assertEqual(
            self.client.post(f"/api/recruitments/{pid}/applications", json={"action": "apply"}, headers=o6h).status_code,
            200,
        )
        apps2 = self.client.get(f"/api/recruitments/{pid}/applications", headers=eh).json()["data"]
        self.assertEqual({a["ondal"]["id"] for a in apps2}, {ondal(3), ondal(6)})
        req_row = self.db_one("SELECT status, ondal_id FROM help_requests WHERE id=?", rid)
        self.assertEqual((req_row["status"], req_row["ondal_id"]), ("waiting", None))

    def test_recruit_expires_after_24h(self):
        req = self.make_request()
        eh = self.hdr("elder", ELDER1)
        o3h = self.hdr("ondal", ONDAL3)
        pid = self.client.post(
            f"/api/requests/{req['id']}/recruitment", json={"expected_version": 1}, headers=eh
        ).json()["data"]["id"]
        self.assertEqual(
            self.client.post(f"/api/recruitments/{pid}/applications", json={"action": "apply"}, headers=o3h).status_code,
            200,
        )

        # 25시간 경과 -> 세션 새로 발급 후 만료 마감 확인
        self.t += timedelta(hours=25)
        self.tokens.clear()
        o3h_new = self.hdr("ondal", ONDAL3)
        o6h_new = self.hdr("ondal", ONDAL6)

        items = self.client.get(f"/api/ondals/{ondal(3)}/recruitments", headers=o3h_new).json()["data"]
        self.assertFalse(any(x["id"] == pid for x in items))

        post_row = self.db_one("SELECT status FROM recruitment_posts WHERE id=?", pid)
        app_row = self.db_one("SELECT status FROM recruitment_applications WHERE recruitment_id=?", pid)
        self.assertEqual(post_row["status"], "expired")
        self.assertEqual(app_row["status"], "closed")

        r_late = self.client.post(f"/api/recruitments/{pid}/applications", json={"action": "apply"}, headers=o6h_new)
        self.assert_error(r_late, 409, "STATE_CONFLICT")


if __name__ == "__main__":
    unittest.main()