"""G0-2: health/meta/auth API 검증. 표준 unittest + FastAPI TestClient + 임시 SQLite.

실행: python -m unittest backend.tests.test_g0_auth
시각은 clock.now를 고정 시계로 바꿔 3분/30초/12시간 경계를 결정적으로 검증한다.
"""
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

from fastapi.testclient import TestClient

from backend.config import Settings
from backend.main import create_app
from backend.models.db import connect, init_db
from backend.models.seed import seed_database
from backend.services import clock

ELDER, ONDAL, GUARDIAN, CENTER = "01000000001", "01000000101", "01000000901", "01000000801"
NEW_PHONE = "01055550000"


class ApiTestBase(unittest.TestCase):
    app_env = "demo"
    seeded = True

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.db = Path(self._tmp.name) / "api.db"
        conn = init_db(self.db) if self.seeded else None
        if conn is not None:
            seed_database(conn)
            conn.close()
        self.t = datetime(2026, 12, 18, 8, 0, tzinfo=timezone.utc)
        patcher = mock.patch.object(clock, "now", side_effect=lambda: self.t)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client = TestClient(create_app(Settings(app_env=self.app_env, db_path=self.db)))
        self.addCleanup(self.client.close)
        self.addCleanup(self._tmp.cleanup)

    def advance(self, **kw):
        self.t += timedelta(**kw)

    def post(self, path, body, token=None):
        return self.client.post(path, json=body, headers={"Authorization": f"Bearer {token}"} if token else {})

    def get(self, path, token=None):
        return self.client.get(path, headers={"Authorization": f"Bearer {token}"} if token else {})

    def code(self, phone):
        r = self.post("/api/auth/code", {"phone": phone})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["data"]["challenge_id"]

    def login(self, role, phone, code="0000", challenge_id=None):
        return self.post("/api/auth/login", {"role": role, "phone": phone, "code": code,
                                             "challenge_id": challenge_id or self.code(phone)})

    def authed(self, role=None, phone=ELDER):
        r = self.login(role or "elder", phone)
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["data"]

    def assert_error(self, r, status, code):
        self.assertEqual(r.status_code, status, r.text)
        body = r.json()
        self.assertEqual(body["error"]["code"], code)
        self.assertIn("message", body["error"])
        self.assertIn("details", body["error"])
        self.assertIn("request_id", body["meta"])
        self.assertNotIn("data", body)


class SystemTest(ApiTestBase):
    def test_health_and_envelope(self):
        r = self.get("/api/health")
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(body["data"], {"status": "ok", "schema_version": 1, "demo_mode": True})
        self.assertEqual(body["meta"]["server_time"], "2026-12-18T17:00:00+09:00")
        self.assertTrue(body["meta"]["request_id"])

    def test_meta_demo(self):
        d = self.get("/api/meta/demo").json()["data"]
        self.assertEqual(d["poll_ms"], 2000)
        self.assertEqual(len(d["categories"]), 8)
        self.assertEqual(len(d["accounts"]), 33)  # 어르신10+온달20+보호자2+센터1
        phones = {a["phone"]: a["role"] for a in d["accounts"]}
        self.assertEqual((phones[ELDER], phones[ONDAL], phones[GUARDIAN], phones[CENTER]),
                         ("elder", "ondal", "guardian", "center"))
        self.assertEqual({x["code"] for x in d["dongs"]}, {"demo-haengun", "demo-dong2", "demo-dong3"})
        self.assertTrue(all(x["coordinate_source"] == "demo" for x in d["dongs"]))

    def test_unknown_route_and_validation_use_envelope(self):
        self.assert_error(self.get("/api/nope"), 404, "NOT_FOUND")

    def test_cors_preflight_for_local_origin(self):
        r = self.client.options("/api/auth/code", headers={
            "Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type"})
        self.assertEqual(r.headers.get("access-control-allow-origin"), "http://localhost:5173")


class UninitializedDbTest(ApiTestBase):
    seeded = False

    def test_health_503_and_no_auto_init(self):
        self.assert_error(self.get("/api/health"), 503, "DB_NOT_READY")
        conn = connect(self.db)
        try:
            self.assertEqual(conn.execute("PRAGMA user_version").fetchone()[0], 0)
            self.assertEqual(conn.execute("SELECT count(*) FROM sqlite_master").fetchone()[0], 0)
        finally:
            conn.close()


class CodeTest(ApiTestBase):
    def test_code_ok(self):
        d = self.post("/api/auth/code", {"phone": ELDER}).json()["data"]
        self.assertEqual((d["expires_in"], d["retry_after"], d["demo_code"]), (180, 30, "0000"))
        self.assertTrue(d["challenge_id"])

    def test_invalid_phone_400(self):
        for phone in ("0100000000", "010000000011", "0100000000a", "010-0000-0001", ""):
            self.assert_error(self.post("/api/auth/code", {"phone": phone}), 400, "INVALID_PHONE")

    def test_validation_422_becomes_400(self):
        self.assert_error(self.post("/api/auth/code", {}), 400, "VALIDATION_ERROR")
        self.assert_error(self.post("/api/auth/code", {"phone": ELDER, "extra": 1}), 400, "VALIDATION_ERROR")
        self.assert_error(self.post("/api/auth/login", {"role": "boss", "phone": ELDER, "code": "0000",
                                                         "challenge_id": "x"}), 400, "VALIDATION_ERROR")

    def test_resend_limited_for_30_seconds(self):
        self.code(ELDER)
        self.advance(seconds=29)
        r = self.post("/api/auth/code", {"phone": ELDER})
        self.assert_error(r, 429, "RATE_LIMITED")
        self.assertEqual(r.json()["error"]["details"]["retry_after"], 1)
        self.assertEqual(r.headers["retry-after"], "1")
        self.assertEqual(self.post("/api/auth/code", {"phone": ONDAL}).status_code, 200)  # 다른 번호는 별개
        self.advance(seconds=1)
        self.assertEqual(self.post("/api/auth/code", {"phone": ELDER}).status_code, 200)


class LoginTest(ApiTestBase):
    def test_existing_account_authenticated_and_session_stores_hash_only(self):
        d = self.authed("elder", ELDER)
        self.assertEqual((d["result"], d["token_type"]), ("authenticated", "bearer"))
        self.assertEqual(d["expires_at"], "2026-12-19T05:00:00+09:00")  # 12시간
        user = d["user"]
        self.assertEqual((user["role"], user["name"], user["phone"], user["consent_required"]),
                         ("elder", "샘플어르신01", ELDER, False))
        self.assertNotEqual(user["id"], user["profile_id"])  # User.id와 profile_id 분리
        conn = connect(self.db)
        try:
            self.assertEqual(conn.execute("SELECT id FROM seniors WHERE user_id=?", (user["id"],)).fetchone()[0],
                             user["profile_id"])
            hashes = [r[0] for r in conn.execute("SELECT token_hash FROM sessions")]
            self.assertEqual(len(hashes), 1)
            self.assertNotIn(d["access_token"], hashes)
            self.assertEqual(len(hashes[0]), 64)
        finally:
            conn.close()

    def test_all_seed_roles_login_with_separate_profile_ids(self):
        for role, phone in (("ondal", ONDAL), ("guardian", GUARDIAN), ("center", CENTER)):
            u = self.authed(role, phone)["user"]
            self.assertEqual(u["role"], role)
            self.assertTrue(u["profile_id"])
            if role in ("ondal", "center"):
                self.assertNotEqual(u["profile_id"], u["id"])
            self.advance(seconds=1)

    def test_new_phone_gets_signup_ticket_without_session(self):
        d = self.login("elder", NEW_PHONE).json()["data"]
        self.assertEqual((d["result"], d["role"], d["expires_in"]), ("signup_required", "elder", 600))
        self.assertTrue(d["signup_ticket"])
        self.assertNotIn("access_token", d)
        self.assertNotIn("user", d)
        conn = connect(self.db)
        try:
            self.assertEqual(conn.execute("SELECT count(*) FROM sessions").fetchone()[0], 0)
            self.assertEqual(conn.execute("SELECT count(*) FROM users WHERE phone=?", (NEW_PHONE,)).fetchone()[0], 0)
            row = conn.execute("SELECT signup_ticket_hash, signup_expires_at FROM auth_challenges").fetchone()
            self.assertNotEqual(row[0], d["signup_ticket"])  # 티켓도 해시만 저장
            self.assertEqual(row[1], "2026-12-18T08:10:00.000Z")
        finally:
            conn.close()

    def test_new_center_phone_cannot_signup(self):
        self.assert_error(self.login("center", NEW_PHONE), 403, "CENTER_SIGNUP_FORBIDDEN")

    def test_role_mismatch_409(self):
        self.assert_error(self.login("ondal", ELDER), 409, "ROLE_MISMATCH")


    def test_wrong_code_401_then_attempts_exceeded_429(self):
        cid = self.code(ELDER)
        for remaining in (2, 1, 0):
            r = self.login("elder", ELDER, code="1111", challenge_id=cid)
            self.assert_error(r, 401, "INVALID_CODE")
            self.assertEqual(r.json()["error"]["details"]["remaining_attempts"], remaining)
        self.assert_error(self.login("elder", ELDER, code="0000", challenge_id=cid), 429, "CODE_ATTEMPTS_EXCEEDED")
        conn = connect(self.db)
        try:
            self.assertEqual(conn.execute("SELECT count(*) FROM sessions").fetchone()[0], 0)
        finally:
            conn.close()

    def test_challenge_expires_after_3_minutes(self):
        cid = self.code(ELDER)
        self.advance(minutes=3)
        self.assert_error(self.login("elder", ELDER, challenge_id=cid), 400, "CHALLENGE_EXPIRED")

    def test_challenge_is_single_use_and_must_exist(self):
        cid = self.code(ELDER)
        self.assertEqual(self.login("elder", ELDER, challenge_id=cid).status_code, 200)
        self.assert_error(self.login("elder", ELDER, challenge_id=cid), 400, "CHALLENGE_EXPIRED")
        self.assert_error(self.login("elder", ELDER, challenge_id="missing"), 400, "CHALLENGE_EXPIRED")

    def test_challenge_bound_to_phone(self):
        cid = self.code(ONDAL)
        self.assert_error(self.login("elder", ELDER, challenge_id=cid), 400, "VALIDATION_ERROR")

    def test_errors_do_not_echo_code_or_phone(self):
        r = self.login("elder", ELDER, code="9999")
        self.assertNotIn("9999", r.text)
        self.assertNotIn(ELDER, r.text)


class ProductionGuardTest(ApiTestBase):
    app_env = "production"

    def test_production_rejects_mock_code_and_hides_demo_meta(self):
        d = self.post("/api/auth/code", {"phone": ELDER}).json()["data"]
        self.assertIsNone(d["demo_code"])
        self.assert_error(self.login("elder", ELDER, challenge_id=d["challenge_id"]), 401, "INVALID_CODE")
        self.assert_error(self.get("/api/meta/demo"), 404, "NOT_FOUND")
        self.assertFalse(self.get("/api/health").json()["data"]["demo_mode"])


class MeLogoutTest(ApiTestBase):
    def test_me_restores_session_and_logout_revokes_immediately(self):
        d = self.authed("ondal", ONDAL)
        token = d["access_token"]
        me = self.get("/api/auth/me", token)
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["data"], d["user"])
        out = self.post("/api/auth/logout", {}, token)
        self.assertEqual((out.status_code, out.json()["data"]), (200, {"deleted": True}))
        self.assert_error(self.get("/api/auth/me", token), 401, "UNAUTHENTICATED")
        self.assert_error(self.post("/api/auth/logout", {}, token), 401, "UNAUTHENTICATED")

    def test_logout_revokes_only_that_session(self):
        a = self.authed("elder", ELDER)["access_token"]
        self.advance(seconds=31)
        b = self.authed("elder", ELDER)["access_token"]
        self.post("/api/auth/logout", {}, a)
        self.assertEqual(self.get("/api/auth/me", b).status_code, 200)

    def test_missing_or_malformed_bearer_401(self):
        self.assert_error(self.get("/api/auth/me"), 401, "UNAUTHENTICATED")
        for header in ("Basic abc", "Bearer", "Bearer not-a-real-token", "abc"):
            r = self.client.get("/api/auth/me", headers={"Authorization": header})
            self.assert_error(r, 401, "UNAUTHENTICATED")

    def test_session_expires_after_12_hours(self):
        token = self.authed("elder", ELDER)["access_token"]
        self.advance(hours=11, minutes=59)
        self.assertEqual(self.get("/api/auth/me", token).status_code, 200)
        self.advance(minutes=1)
        self.assert_error(self.get("/api/auth/me", token), 401, "UNAUTHENTICATED")

    def test_body_user_id_is_not_authentication(self):
        r = self.client.post("/api/auth/logout", json={"user_id": "anything"})
        self.assert_error(r, 401, "UNAUTHENTICATED")


if __name__ == "__main__":
    unittest.main()

