"""G1-1: SENIOR-DETAIL/ACTIVE, REQUEST-CREATE 검증 (권한·동의·멱등·활성중복).

실행: python -m unittest backend.tests.test_g1_matching backend.tests.test_g1_rules
추천 규칙·지정은 test_g1_rules.py. 공통 베이스는 g1_base.py.
"""
import unittest
import uuid

from backend.models.seed_data import sid
from backend.tests.g1_base import (CENTER, DONG2, ELDER1, ELDER2, GUARDIAN1, GUARDIAN2, MON10, ONDAL1, G1Base,
                                   senior)


class SeniorReadTest(G1Base):
    def test_detail_for_self_and_denied_for_others(self):
        r = self.client.get(f"/api/seniors/{senior(1)}", headers=self.hdr("elder", ELDER1))
        self.assertEqual(r.status_code, 200)
        d = r.json()["data"]
        self.assertEqual((d["id"], d["name"], d["contact_phone"], d["location"]["dong_code"], d["signup_path"]),
                         (senior(1), "샘플어르신01", ELDER1, "demo-dong2", "direct"))
        self.assertNotEqual(d["id"], d["user_id"])
        url = f"/api/seniors/{senior(1)}"
        self.assert_error(self.client.get(url, headers=self.hdr("elder", ELDER2)), 403, "FORBIDDEN")
        self.assert_error(self.client.get(url, headers=self.hdr("ondal", ONDAL1)), 403, "FORBIDDEN")
        self.assert_error(self.client.get(url, headers=self.hdr("guardian", GUARDIAN1)), 403, "FORBIDDEN")
        self.assert_error(self.client.get(url), 401, "UNAUTHENTICATED")
        self.assert_error(self.client.get(f"/api/seniors/{uuid.uuid4()}", headers=self.hdr("elder", ELDER1)), 404, "NOT_FOUND")
        self.assert_error(self.client.get("/api/seniors/not-a-uuid", headers=self.hdr("elder", ELDER1)), 400, "VALIDATION_ERROR")

    def test_visit_token_and_bearer_together_is_400(self):
        h = {**self.hdr("elder", ELDER1), "X-Visit-Token": "x"}
        self.assert_error(self.client.get(f"/api/seniors/{senior(1)}", headers=h), 400, "VALIDATION_ERROR")

    def test_active_request_null_then_present(self):
        h = self.hdr("elder", ELDER1)
        r = self.client.get(f"/api/seniors/{senior(1)}/active-request", headers=h)
        self.assertEqual((r.status_code, r.json()["data"]), (200, None))
        req = self.make_request()
        d = self.client.get(f"/api/seniors/{senior(1)}/active-request", headers=h).json()["data"]
        self.assertEqual((d["id"], d["status"], d["version"], d["ondal_id"]), (req["id"], "waiting", 1, None))
        self.assertEqual(d["times"], {"waiting": "2026-12-18T17:00:00+09:00"})
        self.assertEqual(d["senior"]["id"], senior(1))
        other = self.client.get(f"/api/seniors/{senior(2)}/active-request", headers=self.hdr("elder", ELDER2))
        self.assertIsNone(other.json()["data"])

    def test_family_and_center_access(self):
        gid = self.db_one("SELECT id FROM users WHERE phone=?", GUARDIAN1)["id"]
        self.db_exec("INSERT INTO family_connections(id,guardian_user_id,guardian_phone,senior_id,relation,status,expires_at,created_at)"
                     " VALUES(?,?,?,?,?,?,?,?)", str(uuid.uuid4()), gid, GUARDIAN1, senior(1), "자녀", "pending",
                     "2026-12-19T08:00:00.000Z", "2026-12-18T08:00:00.000Z")
        url = f"/api/seniors/{senior(1)}"
        self.assert_error(self.client.get(url, headers=self.hdr("guardian", GUARDIAN1)), 403, "FORBIDDEN")  # pending은 불가
        self.db_exec("UPDATE family_connections SET status='approved'")
        self.assertEqual(self.client.get(url, headers=self.hdr("guardian", GUARDIAN1)).status_code, 200)
        self.assert_error(self.client.get(url, headers=self.hdr("center", CENTER)), 403, "FORBIDDEN")  # 등록센터 아님
        self.db_exec("UPDATE seniors SET registered_center_id=? WHERE id=?", sid("center", 1), senior(1))
        self.assertEqual(self.client.get(url, headers=self.hdr("center", CENTER)).status_code, 200)


class CreateRequestTest(G1Base):
    def test_create_ok_stores_request_event_and_hashed_share_token(self):
        r = self.create()
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()["data"]
        req, share = data["request"], data["share_url"]
        self.assertTrue(share.startswith("/share/") and len(share) > 40)
        self.assertEqual((req["status"], req["version"], req["ondal_id"], req["requested_by"]), ("waiting", 1, None, "elder"))
        self.assertEqual((req["scheduled_at"], req["duration_minutes"], req["category"]), (MON10, 60, "hospital"))
        self.assertEqual(req["times"], {"waiting": "2026-12-18T17:00:00+09:00"})
        self.assertEqual(req["created_by_user_id"], self.db_one("SELECT id FROM users WHERE phone=?", ELDER1)["id"])
        row = self.db_one("SELECT * FROM help_requests WHERE id=?", req["id"])
        self.assertEqual((row["status"], row["is_seed"], row["scheduled_at"]), ("waiting", 0, "2026-12-21T01:00:00.000Z"))
        self.assertEqual(self.db_one("SELECT count(*) FROM event_logs WHERE request_id=? AND event_type='request_confirmed' AND is_seed=0",
                                     req["id"])[0], 1)
        tok = self.db_one("SELECT * FROM visit_tokens WHERE request_id=?", req["id"])
        self.assertEqual((tok["purpose"], tok["expires_at"]), ("share", "2026-12-25T08:00:00.000Z"))  # 7일
        raw = share.removeprefix("/share/")
        self.assertNotEqual(tok["token_hash"], raw)
        self.assertEqual(len(tok["token_hash"]), 64)
        self.assertNotIn(raw, str(dict(row)))  # 원문 토큰은 요청 행에 저장하지 않는다

    def test_default_duration_is_60_and_bounds(self):
        b = self.body()
        del b["duration_minutes"]
        self.assertEqual(self.create(b).json()["data"]["request"]["duration_minutes"], 60)
        for bad in (29, 181, 60.5, "60"):
            self.assert_error(self.create(self.body(duration_minutes=bad)), 400, "VALIDATION_ERROR")

    def test_validation_errors(self):
        self.assert_error(self.create(self.body(requested_by="applicant")), 400, "MISSING_FIELDS_OR_UNSUPPORTED")
        self.assert_error(self.create(self.body(extra_category="first_visit")), 400, "MISSING_FIELDS_OR_UNSUPPORTED")
        self.assert_error(self.create(self.body(scheduled_at="2026-12-18T16:54:00+09:00")), 400, "MISSING_FIELDS_OR_UNSUPPORTED")
        self.assert_error(self.create(self.body(meeting={**DONG2, "dong_code": "nowhere"})), 400, "MISSING_FIELDS_OR_UNSUPPORTED")
        self.assert_error(self.create(self.body(draft_id=str(uuid.uuid4()))), 400, "MISSING_FIELDS_OR_UNSUPPORTED")
        self.assert_error(self.create(self.body(category="teleport")), 400, "VALIDATION_ERROR")
        self.assert_error(self.create(self.body(scheduled_at="2026-12-21T10:00:00")), 400, "VALIDATION_ERROR")  # tz 없음
        self.assert_error(self.create(self.body(need_car=None)), 400, "VALIDATION_ERROR")
        self.assert_error(self.create(self.body(meeting={**DONG2, "lng": None})), 400, "VALIDATION_ERROR")
        self.assert_error(self.create({**self.body(), "unknown": 1}), 400, "VALIDATION_ERROR")
        self.assertEqual(self.db_one("SELECT count(*) FROM help_requests WHERE is_seed=0")[0], 0)

    def test_past_boundary_is_5_minutes(self):
        self.assertEqual(self.create(self.body(scheduled_at="2026-12-18T16:55:00+09:00")).status_code, 200)


    def test_requested_by_must_match_session_relationship(self):
        self.assert_error(self.create(self.body(requested_by="guardian")), 403, "FORBIDDEN")
        self.assert_error(self.create(self.body(requested_by="center")), 403, "FORBIDDEN")
        self.assert_error(self.create(self.body(senior_n=2), phone=ELDER1), 403, "FORBIDDEN")  # 남의 어르신
        self.assert_error(self.create(self.body(), role="ondal", phone=ONDAL1), 403, "FORBIDDEN")
        self.assert_error(self.client.post("/api/requests", json=self.body()), 401, "UNAUTHENTICATED")

    def test_idempotency_same_content_returns_existing_and_conflict_otherwise(self):
        b = self.body()
        first = self.create(b).json()["data"]
        again = self.create(b)
        self.assertEqual(again.status_code, 200, again.text)
        self.assertEqual(again.json()["data"]["request"]["id"], first["request"]["id"])
        self.assertIsNone(again.json()["data"]["share_url"])  # 원문 토큰은 1회만
        self.assertEqual(self.db_one("SELECT count(*) FROM help_requests WHERE is_seed=0")[0], 1)
        self.assertEqual(self.db_one("SELECT count(*) FROM visit_tokens")[0], 1)
        self.assert_error(self.create({**b, "notes": "다른 내용"}), 409, "IDEMPOTENCY_CONFLICT")
        self.assert_error(self.create({**b, "category": "shopping"}), 409, "IDEMPOTENCY_CONFLICT")

    def test_active_request_duplicate_409_and_allowed_after_cancel(self):
        first = self.make_request()
        r = self.create(self.body())
        self.assert_error(r, 409, "ACTIVE_REQUEST_EXISTS")
        self.assertEqual(r.json()["error"]["details"]["request_id"], first["id"])
        self.db_exec("UPDATE help_requests SET status='canceled', cancel_reason='user_cancel' WHERE id=?", first["id"])
        self.assertEqual(self.create(self.body()).status_code, 200)

    def test_consent_required_blocks_direct_but_allows_guardian_and_center(self):
        self.db_exec("UPDATE users SET consented_at=NULL WHERE phone=?", ELDER1)
        self.assert_error(self.create(), 403, "FORBIDDEN")
        self.assertEqual(self.db_one("SELECT count(*) FROM help_requests WHERE is_seed=0")[0], 0)
        gid = self.db_one("SELECT id FROM users WHERE phone=?", GUARDIAN1)["id"]
        self.db_exec("INSERT INTO family_connections(id,guardian_user_id,guardian_phone,senior_id,relation,status,expires_at,created_at)"
                     " VALUES(?,?,?,?,?,'approved',?,?)", str(uuid.uuid4()), gid, GUARDIAN1, senior(1), "자녀",
                     "2026-12-19T08:00:00.000Z", "2026-12-18T08:00:00.000Z")
        r = self.create(self.body(requested_by="guardian"), role="guardian", phone=GUARDIAN1)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["data"]["request"]["requested_by"], "guardian")
        self.db_exec("UPDATE help_requests SET status='canceled', cancel_reason='user_cancel'")
        self.assert_error(self.create(self.body(requested_by="guardian"), role="guardian", phone=GUARDIAN2), 403, "FORBIDDEN")
        self.db_exec("UPDATE seniors SET registered_center_id=? WHERE id=?", sid("center", 1), senior(1))
        c = self.create(self.body(requested_by="center"), role="center", phone=CENTER)
        self.assertEqual(c.status_code, 200, c.text)
        self.assertEqual(c.json()["data"]["request"]["requested_by"], "center")


if __name__ == "__main__":
    unittest.main()

