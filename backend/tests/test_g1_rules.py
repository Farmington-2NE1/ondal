"""G1-1: REQUEST-RECOMMEND 필터·점수·정렬, REQUEST-SELECT 검증. 공통 베이스는 g1_base.py.

시드 기준(어르신01=dong2, 월 10:00 KST 병원 60분): 적격 후보 온달 03/06/12/15/18(dong2·평일 09~18시), 청소년 09는 in_person이라 제외.
"""
import json
import unittest
import uuid

from backend.models.seed_data import sid
from backend.services import matching
from backend.tests.g1_base import DONG2, ELDER1, ELDER2, ONDAL1, G1Base, ondal, senior

DONG2_ONDALS = {ondal(n) for n in (3, 6, 12, 15, 18)}


class RecommendTest(G1Base):
    def test_returns_max_three_with_safe_card_and_logs_once(self):
        req = self.make_request()
        r = self.recs(req["id"])
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()["data"]
        self.assertEqual(len(data), 3)
        for item in data:
            card, text = item["ondal"], json.dumps(item, ensure_ascii=False)
            self.assertIn(card["id"], DONG2_ONDALS)
            self.assertEqual(set(item), {"ondal", "distance_km", "score", "reasons", "badges", "recommended_at"})
            self.assertNotIn("phone", card)
            self.assertNotIn("address", text)
            self.assertNotIn("lat", card)
            self.assertLessEqual(len(item["reasons"]), 2)
            self.assertTrue(item["reasons"])
            self.assertEqual(item["recommended_at"], "2026-12-18T17:00:00+09:00")
            self.assertEqual(round(item["score"], 2), item["score"])
        scores = [i["score"] for i in data]
        self.assertEqual(scores, sorted(scores, reverse=True))
        self.recs(req["id"])  # 재호출해도 이벤트는 요청당 1회
        self.assertEqual(self.db_one("SELECT count(*) FROM event_logs WHERE request_id=? AND event_type='recommended'",
                                     req["id"])[0], 1)

    def test_only_waiting_and_access_control(self):
        req = self.make_request()
        self.assert_error(self.recs(req["id"], phone=ELDER2), 403, "FORBIDDEN")
        self.assert_error(self.recs(req["id"], role="ondal", phone=ONDAL1), 403, "FORBIDDEN")
        self.assert_error(self.client.get(f"/api/requests/{req['id']}/recommendations"), 401, "UNAUTHENTICATED")
        self.assert_error(self.recs(str(uuid.uuid4())), 404, "NOT_FOUND")
        self.db_exec("UPDATE help_requests SET status='canceled', cancel_reason='user_cancel' WHERE id=?", req["id"])
        self.assert_error(self.recs(req["id"]), 409, "STATE_OR_VERSION_CONFLICT")

    def test_no_candidates_returns_empty_list(self):
        req = self.make_request(scheduled_at="2026-12-21T20:00:00+09:00")  # 근무 시간 이후
        r = self.recs(req["id"])
        self.assertEqual((r.status_code, r.json()["data"]), (200, []))
        self.assertEqual(self.db_one("SELECT count(*) FROM event_logs WHERE request_id=? AND event_type='recommended'",
                                     req["id"])[0], 0)

    def test_distance_filter_and_null_coordinates(self):
        req = self.make_request()
        self.db_exec("UPDATE ondals SET lat=38.5, lng=127.5 WHERE id=?", ondal(12))  # 약 100km 밖
        self.assertNotIn(ondal(12), self.rec_ids(req["id"]))
        self.db_exec("UPDATE ondals SET lat=NULL, lng=NULL WHERE id=?", ondal(15))  # 좌표 없음: 크래시 없이 제외
        self.assertNotIn(ondal(15), self.rec_ids(req["id"]))
        self.db_exec("UPDATE seniors SET lat=NULL, lng=NULL WHERE id=?", senior(1))  # 어르신 좌표 없음
        r = self.recs(req["id"])
        self.assertEqual((r.status_code, r.json()["data"]), (200, []))

    def test_hard_filters(self):
        req = self.make_request()
        cases = {
            "approval": ("UPDATE ondals SET approval_status='pending' WHERE id=?", ondal(3)),
            "inactive": ("UPDATE ondals SET active=0 WHERE id=?", ondal(6)),
            "region": ("UPDATE ondals SET dong_codes_json='[\"demo-dong3\"]' WHERE id=?", ondal(12)),
            "availability": ("UPDATE ondals SET availability_json='[{\"weekday\":0,\"start_time\":\"10:30\",\"end_time\":\"18:00\"}]' WHERE id=?",
                             ondal(15)),
        }
        for name, (sql, oid) in cases.items():
            self.db_exec(sql, oid)
            self.assertNotIn(oid, self.rec_ids(req["id"]), name)
        self.assertEqual(self.rec_ids(req["id"]), [ondal(18)])

    def test_time_window_must_fully_fit_half_open(self):
        slot = '[{"weekday":0,"start_time":"09:00","end_time":"11:00"}]'
        self.db_exec("UPDATE ondals SET availability_json=? WHERE id=?", slot, ondal(3))
        for when, dur, expect in (("2026-12-21T10:00:00+09:00", 60, True), ("2026-12-21T10:00:00+09:00", 61, False),
                                  ("2026-12-21T08:59:00+09:00", 60, False), ("2026-12-21T10:30:00+09:00", 30, True)):
            req = self.make_request(scheduled_at=when, duration_minutes=dur)
            self.assertEqual(ondal(3) in self.eligible_ids(req["id"]), expect, (when, dur))
            self.db_exec("UPDATE help_requests SET status='canceled', cancel_reason='user_cancel' WHERE id=?", req["id"])

    def eligible_ids(self, request_id):
        from backend.models.db import connect
        conn = connect(self.db)
        try:
            req = conn.execute("SELECT * FROM help_requests WHERE id=?", (request_id,)).fetchone()
            sen = conn.execute("SELECT * FROM seniors WHERE id=?", (req["senior_id"],)).fetchone()
            return {c.row["id"] for c in matching.evaluate(conn, req, sen) if not c.reasons}
        finally:
            conn.close()

    def test_car_and_wheelchair_filters(self):
        car = self.make_request(category="vehicle", need_car=True)
        self.assertEqual(set(self.rec_ids(car["id"])), {ondal(3), ondal(6), ondal(12)})  # 차량 보유 dong2 온달 중 상위 3
        self.assertTrue(all(oid in {ondal(3), ondal(6), ondal(12), ondal(15), ondal(18)} for oid in self.rec_ids(car["id"])))
        self.db_exec("UPDATE help_requests SET status='canceled', cancel_reason='user_cancel'")
        wc = self.make_request(need_wheelchair=True)
        self.assertEqual(self.rec_ids(wc["id"]), [ondal(12)])  # 휠체어 가능한 dong2 온달은 12뿐

    def test_teenager_restrictions(self):
        teen = ondal(9)  # dong2 청소년, 차량 보유. 시드는 보호자 동의가 이미 있어 동의 없는 경우를 직접 만든다.
        self.db_exec("UPDATE ondals SET guardian_consented_at=NULL WHERE id=?", teen)
        self.assertNotIn(teen, self.eligible_ids(self.make_request(category="device", meeting={**DONG2, "mode": "remote"})["id"]))
        self.db_exec("UPDATE ondals SET guardian_consented_at='2026-12-01T00:00:00.000Z' WHERE id=?", teen)
        self.db_exec("UPDATE help_requests SET status='canceled', cancel_reason='user_cancel'")
        ok = self.make_request(category="device", meeting={**DONG2, "mode": "remote"})["id"]
        self.assertIn(teen, self.eligible_ids(ok))
        for kw in (dict(category="hospital", meeting={**DONG2, "mode": "remote"}), dict(category="device"),  # 카테고리/대면
                   dict(category="device", meeting={**DONG2, "mode": "remote"}, need_car=True),
                   dict(category="device", meeting={**DONG2, "mode": "remote"}, need_wheelchair=True)):
            self.db_exec("UPDATE help_requests SET status='canceled', cancel_reason='user_cancel'")
            self.assertNotIn(teen, self.eligible_ids(self.make_request(**kw)["id"]), kw)
        self.db_exec("UPDATE help_requests SET status='canceled', cancel_reason='user_cancel'")
        cs = self.make_request(category="companion", meeting={**DONG2, "mode": "center_supervised"})["id"]
        self.assertIn(teen, self.eligible_ids(cs))

    def test_bidirectional_blocks_and_exclusions(self):
        req = self.make_request()
        gu = self.db_one("SELECT id FROM users WHERE phone=?", ELDER1)["id"]
        ou = self.db_one("SELECT user_id FROM ondals WHERE id=?", ondal(3))["user_id"]
        # 어르신이 설정한 차단과 온달이 설정한 차단 모두 (senior_id, ondal_id) 쌍으로 추천에서 제외된다.
        self.db_exec("INSERT INTO blocks(id,senior_id,ondal_id,set_by_user_id,created_at) VALUES(?,?,?,?,?)",
                     str(uuid.uuid4()), senior(1), ondal(3), gu, "2026-12-18T08:00:00.000Z")
        self.assertNotIn(ondal(3), self.rec_ids(req["id"]))
        self.db_exec("INSERT INTO blocks(id,senior_id,ondal_id,set_by_user_id,created_at) VALUES(?,?,?,?,?)",
                     str(uuid.uuid4()), senior(1), ondal(6), ou, "2026-12-18T08:00:00.000Z")
        self.assertNotIn(ondal(6), self.rec_ids(req["id"]))
        self.assertEqual(sorted(self.rec_ids(req["id"])), sorted([ondal(12), ondal(15), ondal(18)]))
        ex = json.dumps([{"ondal_id": ondal(12), "reason": "declined", "at": "2026-12-18T08:00:00.000Z"},
                         {"ondal_id": ondal(15), "reason": "timeout", "at": "2026-12-18T08:00:00.000Z"}])
        self.db_exec("UPDATE help_requests SET exclusions_json=? WHERE id=?", ex, req["id"])
        self.assertEqual(self.rec_ids(req["id"]), [ondal(18)])

    def test_schedule_conflict_with_in_progress_requests(self):
        req = self.make_request()
        self.assertIn(ondal(3), self.eligible_ids(req["id"]))
        other = sid("request", 2)  # 다른 어르신(어르신02)의 시드 완료 요청 한 건을 온달03의 진행 중 일정으로 바꿔 충돌을 만든다
        for start, dur, conflict in (("2026-12-21T01:30:00.000Z", 60, True),   # 겹침
                                     ("2026-12-21T02:00:00.000Z", 60, False),  # 맞닿음 [시작,종료)
                                     ("2026-12-21T00:00:00.000Z", 60, False),
                                     ("2026-12-21T00:30:00.000Z", 60, True)):
            self.db_exec("UPDATE help_requests SET status='accepted', ondal_id=?, selected_at=?, eta_at=?, scheduled_at=?, "
                         "duration_minutes=?, condition=NULL WHERE id=?", ondal(3), "2026-12-18T00:00:00.000Z",
                         "2026-12-18T09:00:00.000Z", start, dur, other)
            self.assertEqual(ondal(3) not in self.eligible_ids(req["id"]), conflict, (start, dur))
        # waiting(지정만 된 상태)은 일정을 점유하지 않는다
        self.db_exec("UPDATE help_requests SET status='waiting', eta_at=NULL WHERE id=?", other)
        self.assertIn(ondal(3), self.eligible_ids(req["id"]))



class ScoringTest(unittest.TestCase):
    """matching.score/sort_key 순수 계산 검증(DB 불필요)."""

    def test_formula_and_priors(self):
        self.assertAlmostEqual(matching.score(0, 5.0, 10, 20, 100), 100.0)
        self.assertAlmostEqual(matching.score(0, 5.0, 10, 99, 100), 100.0)  # 경험은 20회에서 포화
        self.assertAlmostEqual(matching.score(3.0, 5.0, 10, 20, 100), 65.0)  # 거리 3km 이상은 거리 항 0
        self.assertAlmostEqual(matching.score(3.0, 0.0, 0, 0, 0), 12.5)  # 평가 0건은 prior 0.5 -> 25*0.5
        self.assertAlmostEqual(matching.score(1.5, 4.0, 10, 10, 50), 100 * (0.35 * 0.5 + 0.25 * 0.8 + 0.2 * 0.5 + 0.2 * 0.5))

    def test_sort_raw_score_desc_then_distance_then_id(self):
        def cand(oid, dist, pts):
            return matching.Candidate({"id": oid}, "n", dist, pts, 0)

        items = [cand("b", 1.0, 70.0), cand("a", 1.0, 70.0), cand("c", 0.5, 70.0), cand("d", 2.0, 70.001), cand("e", 0.1, 69.999)]
        self.assertEqual([c.row["id"] for c in sorted(items, key=matching.sort_key)], ["d", "c", "a", "b", "e"])
        self.assertEqual(round(70.001, 2), round(70.0, 2))  # 표시는 같아 보여도 정렬은 원점수


class SelectTest(G1Base):
    def test_select_ok_keeps_waiting_and_logs(self):
        req = self.make_request()
        target = self.rec_ids(req["id"])[0]
        r = self.select(req["id"], target)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual((d["request_id"], d["status"], d["version"], d["ondal_id"], d["eta_at"]),
                         (req["id"], "waiting", 2, target, None))
        self.assertEqual((d["need_reselect"], d["timeout_warning"], d["no_show_warning"], d["cancel_reason"]),
                         (False, False, False, None))
        self.assertEqual(d["times"], {"waiting": "2026-12-18T17:00:00+09:00"})  # selected는 waiting 시각을 덮지 않는다
        row = self.db_one("SELECT * FROM help_requests WHERE id=?", req["id"])
        self.assertEqual((row["status"], row["version"], row["ondal_id"], row["selected_at"]),
                         ("waiting", 2, target, "2026-12-18T08:00:00.000Z"))
        self.assertEqual(self.db_one("SELECT count(*) FROM event_logs WHERE request_id=? AND event_type='selected' AND is_seed=0",
                                     req["id"])[0], 1)

    def test_expected_version_required_and_conflict(self):
        req = self.make_request()
        target = self.rec_ids(req["id"])[0]
        r = self.client.post(f"/api/requests/{req['id']}/select", json={"ondal_id": target, "source": "recommendation"},
                             headers=self.hdr("elder", ELDER1))
        self.assert_error(r, 400, "VALIDATION_ERROR")  # expected_version 누락
        self.assert_error(self.select(req["id"], target, version=7), 409, "STATE_OR_VERSION_CONFLICT")
        self.assertIsNone(self.db_one("SELECT ondal_id FROM help_requests WHERE id=?", req["id"])["ondal_id"])
        self.assertEqual(self.select(req["id"], target).status_code, 200)
        self.assert_error(self.select(req["id"], target), 409, "STATE_OR_VERSION_CONFLICT")  # 버전이 이미 올라감
        self.assert_error(self.select(req["id"], target, version=2), 409, "STATE_OR_VERSION_CONFLICT")  # 이미 지정됨


    def test_ineligible_candidates_rejected_with_400(self):
        req = self.make_request()
        for oid, reason in ((ondal(1), "region"), (ondal(9), "teen_restricted"), (ondal(19), "not_approved"),
                            (ondal(20), "inactive")):
            r = self.select(req["id"], oid)
            self.assert_error(r, 400, "CANDIDATE_INELIGIBLE")
            self.assertIn(reason, r.json()["error"]["details"]["reasons"])
        self.assert_error(self.select(req["id"], str(uuid.uuid4())), 400, "CANDIDATE_INELIGIBLE")
        uid = self.db_one("SELECT id FROM users WHERE phone=?", ELDER1)["id"]
        self.db_exec("INSERT INTO blocks(id,senior_id,ondal_id,set_by_user_id,created_at) VALUES(?,?,?,?,?)",
                     str(uuid.uuid4()), senior(1), ondal(3), uid, "2026-12-18T08:00:00.000Z")
        self.assertIn("blocked", self.select(req["id"], ondal(3)).json()["error"]["details"]["reasons"])
        self.assertEqual(self.db_one("SELECT version FROM help_requests WHERE id=?", req["id"])["version"], 1)
        self.assertEqual(self.db_one("SELECT count(*) FROM event_logs WHERE request_id=? AND event_type='selected'",
                                     req["id"])[0], 0)

    def test_state_and_permission_checks(self):
        req = self.make_request()
        target = self.rec_ids(req["id"])[0]
        self.assert_error(self.select(req["id"], target, phone=ELDER2), 403, "FORBIDDEN")
        self.assert_error(self.select(req["id"], target, role="ondal", phone=ONDAL1), 403, "FORBIDDEN")
        self.assert_error(self.client.post(f"/api/requests/{req['id']}/select",
                                           json={"ondal_id": target, "expected_version": 1}), 401, "UNAUTHENTICATED")
        self.assert_error(self.select(str(uuid.uuid4()), target), 404, "NOT_FOUND")
        self.db_exec("UPDATE users SET consented_at=NULL WHERE phone=?", ELDER1)
        self.assert_error(self.select(req["id"], target), 403, "FORBIDDEN")  # 동의 전 본인 직접 지정 차단
        self.db_exec("UPDATE users SET consented_at='2026-12-18T00:00:00.000Z' WHERE phone=?", ELDER1)
        self.db_exec("UPDATE help_requests SET status='canceled', cancel_reason='user_cancel' WHERE id=?", req["id"])
        self.assert_error(self.select(req["id"], target), 409, "STATE_OR_VERSION_CONFLICT")

    def test_recruitment_source_is_safely_rejected_until_g3(self):
        req = self.make_request()
        target = self.rec_ids(req["id"])[0]
        self.assert_error(self.select(req["id"], target, source="recruitment"), 400, "CANDIDATE_INELIGIBLE")
        self.assert_error(self.select(req["id"], target, source="bogus"), 400, "VALIDATION_ERROR")
        self.assertEqual(self.db_one("SELECT version FROM help_requests WHERE id=?", req["id"])["version"], 1)

    def test_select_closes_open_recruitment_but_keeps_waiting(self):
        req = self.make_request()
        target = self.rec_ids(req["id"])[0]
        self.db_exec("INSERT INTO recruitment_posts(id,request_id,status,created_at,expires_at) VALUES('rp1',?,'open',?,?)",
                     req["id"], "2026-12-18T08:00:00.000Z", "2026-12-19T08:00:00.000Z")
        self.db_exec("INSERT INTO recruitment_applications(id,recruitment_id,ondal_id,status,created_at,updated_at) "
                     "VALUES('ra1','rp1',?,'applied',?,?)", target, "2026-12-18T08:00:00.000Z", "2026-12-18T08:00:00.000Z")
        self.assertEqual(self.select(req["id"], target).status_code, 200)
        post = self.db_one("SELECT status, closed_at FROM recruitment_posts WHERE id='rp1'")
        self.assertEqual((post["status"], post["closed_at"]), ("closed", "2026-12-18T08:00:00.000Z"))
        self.assertEqual(self.db_one("SELECT status FROM recruitment_applications WHERE id='ra1'")["status"], "closed")
        self.assertEqual(self.db_one("SELECT status FROM help_requests WHERE id=?", req["id"])["status"], "waiting")


if __name__ == "__main__":
    unittest.main()

