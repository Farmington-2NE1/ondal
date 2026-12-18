"""G2: AUTH-REGISTER, USER-CONSENT, SENIOR-UPDATE, CENTER-SENIORS, FAMILY-*, VISIT-*, JOIN-*.

임시 SQLite + 고정 시계(2026-12-18 17:00 KST). 시드 초기값(카운트·평점 등)은 하드코딩하지 않고 호출 전 DB에서 읽어 비교한다.
새 번호는 /auth/code 재발송 제한(30초)이 있으므로 한 테스트에서 같은 번호로 티켓을 두 번 받지 않는다.
"""
import json
import unittest
from datetime import timedelta

from backend.tests.g1_base import G1Base, ondal, senior

ELDER1 = "01000000001"
ELDER2 = "01000000002"
CENTER = "01000000801"
GUARDIAN1 = "01000000901"
ONDAL3 = "01000000103"
ONDAL6 = "01000000106"
MON10 = "2026-12-21T10:00:00+09:00"
MON14 = "2026-12-21T14:00:00+09:00"  # 같은 온달에게 두 요청을 겹치지 않게 만들 때 쓴다
DONG2 = {"dong_code": "demo-dong2", "address": "샘플2동 시연길 1", "lat": 37.489, "lng": 126.965,
         "coordinate_source": "demo", "mode": "in_person"}
DONG_HAENGUN = dict(DONG2, dong_code="demo-haengun", address="샘플동 시연길 1", lat=37.4815, lng=126.9565)
NEW_ELDER = "01011110001"
NEW_ONDAL = "01022220001"
NEW_GUARDIAN = "01033330001"
MISSING = "00000000-0000-4000-8000-000000000000"
SLOTS = [{"weekday": d, "start_time": "09:00", "end_time": "18:00"} for d in range(5)]


def consent(**over):
    c = {"privacy": True, "matching_share": True, "location_activity": False, "notify": False, "version": "demo-v1"}
    c.update(over)
    return c


class G2Base(G1Base):
    def ticket(self, role, phone):
        """새 번호의 가입 티켓(AUTH-LOGIN이 signup_required로 발급한다)."""
        cid = self.client.post("/api/auth/code", json={"phone": phone}).json()["data"]["challenge_id"]
        r = self.client.post("/api/auth/login", json={"role": role, "phone": phone, "code": "0000",
                                                      "challenge_id": cid})
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()["data"]
        self.assertEqual(data["result"], "signup_required", r.text)
        return data["signup_ticket"]

    def register(self, role, phone, profile, consent_body=None, ticket=None):
        if consent_body is None:
            # 온달은 위치 기반 활동이라 location_activity가 필수다(필수 검사 자체는 별도 테스트가 확인한다).
            consent_body = consent(location_activity=role == "ondal")
        body = {"signup_ticket": ticket or self.ticket(role, phone), "role": role,
                "consent": consent_body, "profile": profile}
        return self.client.post("/api/auth/register", json=body)

    @staticmethod
    def bearer(access_token):
        return {"Authorization": f"Bearer {access_token}"}

    def elder_profile(self, name="샘플어르신21", **over):
        p = {"name": name, "birth_year": 1950, "location": dict(DONG2), "disability": None,
             "guardian_phone": None, "relation": None}
        p.update(over)
        return p

    def ondal_profile(self, name="샘플온달21", **over):
        p = {"name": name, "birth_year": 1990, "ondal_type": "adult", "dong_codes": ["demo-dong2"],
             "location": dict(DONG2), "availability_slots": list(SLOTS), "has_car": False,
             "wheelchair_capable": False, "photo_url": None, "intro": "시연용 소개", "skills": ["hospital"],
             "guardian_consent": False}
        p.update(over)
        return p

    @staticmethod
    def guardian_profile(senior_phone=ELDER1, name="샘플보호자21", relation="자녀"):
        return {"name": name, "senior_phone": senior_phone, "relation": relation}

    def visit_body(self, applicant_phone="01055550001", senior_phone="01055551001", **over):
        b = {"applicant": {"name": "샘플신청자", "phone": applicant_phone, "relation": "이웃"},
             "senior": {"name": "샘플어르신31", "phone": senior_phone, "location": dict(DONG2)},
             "scheduled_at": MON10, "duration_minutes": 60, "extra_category": "device", "notes": ""}
        b.update(over)
        return b

    def apply_visit(self, body=None):
        return self.client.post("/api/visits", json=body or self.visit_body())

    def manage(self, token):
        return self.client.get(f"/api/visits/{token}")

    def visit_hdr(self, token):
        return {"X-Visit-Token": token}



class RegisterTest(G2Base):
    def test_elder_direct_signup_creates_linked_profile_and_session(self):
        r = self.register("elder", NEW_ELDER, self.elder_profile(name="샘플어르신21"))
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()["data"]
        self.assertEqual(data["result"], "authenticated")
        user = data["user"]
        self.assertEqual((user["role"], user["phone"], user["name"], user["consent_required"]),
                         ("elder", NEW_ELDER, "샘플어르신21", False))
        self.assertNotEqual(user["id"], user["profile_id"])
        row = self.db_one("SELECT user_id, signup_path, contact_phone, consented_at FROM seniors WHERE id=?",
                          user["profile_id"])
        self.assertEqual((row["user_id"], row["signup_path"], row["contact_phone"]),
                         (user["id"], "direct", NEW_ELDER))
        self.assertIsNotNone(row["consented_at"])
        me = self.client.get(f"/api/seniors/{user['profile_id']}", headers=self.bearer(data["access_token"]))
        self.assertEqual((me.status_code, me.json()["data"]["name"]), (200, "샘플어르신21"))

    def test_ondal_direct_signup_sets_conditions(self):
        r = self.register("ondal", NEW_ONDAL, self.ondal_profile(dong_codes=["demo-dong2"], has_car=True))
        self.assertEqual(r.status_code, 200, r.text)
        user = r.json()["data"]["user"]
        row = self.db_one("SELECT * FROM ondals WHERE id=?", user["profile_id"])
        self.assertEqual((row["approval_status"], row["active"], row["has_car"], row["wheelchair_capable"]),
                         ("approved", 1, 1, 0))
        self.assertEqual(json.loads(row["dong_codes_json"]), ["demo-dong2"])
        self.assertEqual(json.loads(row["availability_json"]), SLOTS)
        self.assertEqual((row["ondal_index"], row["help_count"], row["rating_count"]), (50.0, 0, 0))
        self.assertIsNone(row["guardian_consented_at"])
        # 가입 응답의 phone은 본인 번호다(계약 예시와 동일). 온달 프로필 DTO에는 phone을 넣지 않는다.
        self.assertEqual(user["phone"], NEW_ONDAL)
        prof = self.client.get(f"/api/ondals/{user['profile_id']}/profile",
                               headers=self.bearer(r.json()["data"]["access_token"]))
        self.assertEqual(prof.status_code, 200, prof.text)
        self.assertNotIn("phone", prof.json()["data"])

    def test_teenager_without_guardian_consent_is_pending(self):
        r = self.register("ondal", "01022220002", self.ondal_profile(ondal_type="teenager"))
        self.assertEqual(r.status_code, 200, r.text)
        row = self.db_one("SELECT approval_status, guardian_consented_at FROM ondals WHERE id=?",
                          r.json()["data"]["user"]["profile_id"])
        self.assertEqual((row["approval_status"], row["guardian_consented_at"]), ("pending", None))
        r2 = self.register("ondal", "01022220003", self.ondal_profile(ondal_type="teenager", guardian_consent=True))
        self.assertEqual(r2.status_code, 200, r2.text)
        row2 = self.db_one("SELECT approval_status, guardian_consented_at FROM ondals WHERE id=?",
                           r2.json()["data"]["user"]["profile_id"])
        self.assertEqual(row2["approval_status"], "approved")
        self.assertIsNotNone(row2["guardian_consented_at"])

    def test_guardian_signup_creates_pending_connection(self):
        r = self.register("guardian", NEW_GUARDIAN, self.guardian_profile(senior_phone=ELDER1))
        self.assertEqual(r.status_code, 200, r.text)
        user = r.json()["data"]["user"]
        self.assertEqual(user["profile_id"], user["id"])  # 보호자는 별도 프로필 테이블이 없다
        row = self.db_one("SELECT * FROM family_connections WHERE guardian_user_id=?", user["id"])
        self.assertEqual((row["status"], row["senior_id"], row["relation"]), ("pending", senior(1), "자녀"))

    def test_consent_and_ticket_and_duplicate_errors(self):
        self.assert_error(self.register("elder", "01011110011", self.elder_profile(),
                                        consent_body=consent(privacy=False)), 400, "CONSENT_REQUIRED")
        self.assert_error(self.register("ondal", "01022220011", self.ondal_profile(),
                                        consent_body=consent(location_activity=False)), 400, "CONSENT_REQUIRED")
        self.assert_error(self.client.post("/api/auth/register", json={"signup_ticket": "bogus", "role": "elder",
                                                                       "consent": consent(),
                                                                       "profile": self.elder_profile()}),
                          401, "INVALID_SIGNUP_TICKET")
        # 센터는 티켓을 받을 수 없고 가입도 403이다(티켓 검사보다 먼저 막는다)
        self.assert_error(self.client.post("/api/auth/register", json={"signup_ticket": "bogus", "role": "center",
                                                                       "consent": consent(),
                                                                       "profile": self.elder_profile()}),
                          403, "CENTER_SIGNUP_FORBIDDEN")
        self.assert_error(self.client.post("/api/auth/register", json={"signup_ticket": "x", "role": "elder",
                                                                       "consent": consent(),
                                                                       "profile": self.elder_profile(), "extra": 1}),
                          400, "VALIDATION_ERROR")
        self.assert_error(self.register("elder", "01011110013", {"name": "이름만"}), 400, "VALIDATION_ERROR")

    def test_ticket_is_single_use_and_phone_duplicate_is_409(self):
        phone = "01011110021"
        ticket = self.ticket("elder", phone)
        self.assertEqual(self.register("elder", phone, self.elder_profile(), ticket=ticket).status_code, 200)
        self.assert_error(self.register("elder", phone, self.elder_profile(), ticket=ticket), 401,
                          "INVALID_SIGNUP_TICKET")  # 소진된 티켓
        other = "01011110022"
        ticket2 = self.ticket("elder", other)
        self.db_exec("INSERT INTO users(id,role,phone,name,consent_json,consented_at,created_at) "
                     "VALUES(?,?,?,?,?,?,?)", "dup-user", "elder", other, "선점", "{}",
                     "2026-12-18T08:00:00.000Z", "2026-12-18T08:00:00.000Z")
        self.assert_error(self.register("elder", other, self.elder_profile(), ticket=ticket2), 409,
                          "PHONE_ALREADY_EXISTS")

    def test_prospect_from_center_is_linked_not_duplicated(self):
        """센터가 등록한 prospect가 직접 가입하면 같은 senior 행에 이어 붙는다(새 행을 만들지 않는다)."""
        body = {"name": "샘플어르신41", "birth_year": 1950, "phone": "01011110031", "location": dict(DONG2),
                "emergency_contact": {"name": "샘플가족", "phone": NEW_GUARDIAN, "relation": "자녀"},
                "id_checked": True}
        created = self.client.post("/api/seniors", json=body, headers=self.hdr("center", CENTER))
        self.assertEqual(created.status_code, 200, created.text)
        prospect_id = created.json()["data"]["senior"]["id"]
        r = self.register("elder", "01011110031", self.elder_profile(name="샘플어르신41"))
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["data"]["user"]["profile_id"], prospect_id)  # 같은 행
        rows = self.db_one("SELECT count(*) AS n FROM seniors WHERE contact_phone='01011110031'")["n"]
        self.assertEqual(rows, 1)
        row = self.db_one("SELECT user_id, signup_path FROM seniors WHERE id=?", prospect_id)
        self.assertIsNotNone(row["user_id"])
        self.assertEqual(row["signup_path"], "proxy")  # 등록 경로는 처음 만든 사실을 유지한다

class ConsentTest(G2Base):
    def consent_call(self, user_id, body, role="elder", phone=ELDER1):
        return self.client.patch(f"/api/users/{user_id}/consent", json=body, headers=self.hdr(role, phone))

    def test_consent_saves_and_clears_required_flag(self):
        uid = self.db_one("SELECT id FROM users WHERE phone=?", ELDER1)["id"]
        self.db_exec("UPDATE users SET consented_at=NULL WHERE id=?", uid)  # 동의 전 상태를 만든다
        self.db_exec("UPDATE seniors SET consented_at=NULL WHERE user_id=?", uid)
        r = self.consent_call(uid, {"consent": consent(notify=True)})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual((r.json()["data"]["consent_required"], r.json()["data"]["consented_at"] is not None),
                         (False, True))
        self.assertIsNotNone(self.db_one("SELECT consented_at FROM users WHERE id=?", uid)["consented_at"])
        self.assertIsNotNone(self.db_one("SELECT consented_at FROM seniors WHERE user_id=?", uid)["consented_at"])
        me = self.client.get("/api/auth/me", headers=self.hdr("elder", ELDER1))
        self.assertIs(me.json()["data"]["consent_required"], False)

    def test_consent_permissions_and_validation(self):
        uid = self.db_one("SELECT id FROM users WHERE phone=?", ELDER1)["id"]
        other = self.db_one("SELECT id FROM users WHERE phone=?", ELDER2)["id"]
        self.assert_error(self.consent_call(other, {"consent": consent()}), 403, "FORBIDDEN")
        self.assert_error(self.client.patch(f"/api/users/{uid}/consent", json={"consent": consent()}),
                          401, "UNAUTHENTICATED")
        self.assert_error(self.consent_call(uid, {"consent": consent(matching_share=False)}), 400,
                          "CONSENT_REQUIRED")
        self.assert_error(self.consent_call(uid, {"consent": consent(extra=1)}), 400, "VALIDATION_ERROR")
        self.assert_error(self.consent_call(MISSING, {"consent": consent()}), 403, "FORBIDDEN")
        # 온달은 위치 기반 활동이라 location_activity가 필수다
        oid = self.db_one("SELECT id FROM users WHERE phone=?", ONDAL3)["id"]
        self.assert_error(self.consent_call(oid, {"consent": consent()}, role="ondal", phone=ONDAL3), 400,
                          "CONSENT_REQUIRED")
        self.assertEqual(self.consent_call(oid, {"consent": consent(location_activity=True)},
                                           role="ondal", phone=ONDAL3).status_code, 200)


class SeniorUpdateTest(G2Base):
    def patch_senior(self, senior_id, body, role="elder", phone=ELDER1):
        return self.client.patch(f"/api/seniors/{senior_id}", json=body, headers=self.hdr(role, phone))

    def test_elder_updates_own_info(self):
        r = self.patch_senior(senior(1), {"name": "고친이름", "birth_year": 1948, "location": dict(DONG_HAENGUN)})
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual((d["name"], d["birth_year"], d["location"]["dong_code"]),
                         ("고친이름", 1948, "demo-haengun"))
        row = self.db_one("SELECT name, birth_year, dong_code, contact_phone FROM seniors WHERE id=?", senior(1))
        self.assertEqual((row["name"], row["birth_year"], row["dong_code"]), ("고친이름", 1948, "demo-haengun"))
        self.assertEqual(row["contact_phone"], ELDER1)  # 번호는 그대로

    def test_center_updates_registered_elder_only(self):
        body = {"name": "센터등록", "birth_year": 1950, "phone": "01011110041", "location": dict(DONG2),
                "emergency_contact": None, "id_checked": True}
        created = self.client.post("/api/seniors", json=body, headers=self.hdr("center", CENTER))
        self.assertEqual(created.status_code, 200, created.text)
        sid_ = created.json()["data"]["senior"]["id"]
        r = self.patch_senior(sid_, {"name": "센터가 고침"}, role="center", phone=CENTER)
        self.assertEqual((r.status_code, r.json()["data"]["name"]), (200, "센터가 고침"))
        self.assert_error(self.patch_senior(senior(1), {"name": "남의 것"}, role="center", phone=CENTER), 403,
                          "FORBIDDEN")

    def test_update_permissions_and_validation(self):
        self.assert_error(self.patch_senior(senior(1), {"name": "x"}, role="elder", phone=ELDER2), 403, "FORBIDDEN")
        self.assert_error(self.patch_senior(senior(1), {"name": "x"}, role="ondal", phone=ONDAL3), 403, "FORBIDDEN")
        self.assert_error(self.client.patch(f"/api/seniors/{senior(1)}", json={"name": "x"}), 401, "UNAUTHENTICATED")
        self.assert_error(self.patch_senior(MISSING, {"name": "x"}), 404, "NOT_FOUND")
        self.assert_error(self.patch_senior(senior(1), {"phone": "01099999999"}), 400, "VALIDATION_ERROR")
        self.assert_error(self.patch_senior(senior(1), {"signup_path": "direct"}), 400, "VALIDATION_ERROR")
        self.assert_error(self.patch_senior(senior(1), {}), 400, "VALIDATION_ERROR")
        self.assert_error(self.patch_senior(senior(1), {"location": dict(DONG2, dong_code="nowhere")}), 400,
                          "VALIDATION_ERROR")


class CenterSeniorsTest(G2Base):
    def center_id(self):
        return self.db_one("SELECT id FROM centers")["id"]

    def list_seniors(self, center_id=None, role="center", phone=CENTER, **query):
        return self.client.get(f"/api/centers/{center_id or self.center_id()}/seniors",
                               headers=self.hdr(role, phone), params=query)

    def register_senior(self, name, phone):
        body = {"name": name, "birth_year": 1951, "phone": phone, "location": dict(DONG2),
                "emergency_contact": None, "id_checked": True}
        r = self.client.post("/api/seniors", json=body, headers=self.hdr("center", CENTER))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["data"]["senior"]["id"]

    def test_center_lists_only_its_registered_seniors(self):
        first = self.list_seniors()
        self.assertEqual(first.status_code, 200, first.text)
        self.assertEqual(first.json()["data"], [])  # 시드에는 센터 등록 어르신이 없다
        self.register_senior("센터등록2", "01011110051")
        rows = self.list_seniors().json()["data"]
        self.assertEqual([r["name"] for r in rows], ["센터등록2"])
        self.assertEqual(rows[0]["signup_path"], "proxy")
        self.assertEqual(rows[0]["registered_center_id"], self.center_id())

    def test_center_seniors_permissions(self):
        self.assert_error(self.list_seniors(role="elder", phone=ELDER1), 403, "FORBIDDEN")
        self.assert_error(self.list_seniors(role="ondal", phone=ONDAL3), 403, "FORBIDDEN")
        self.assert_error(self.list_seniors(role="guardian", phone=GUARDIAN1), 403, "FORBIDDEN")
        self.assert_error(self.client.get(f"/api/centers/{self.center_id()}/seniors"), 401, "UNAUTHENTICATED")
        self.assert_error(self.list_seniors(center_id=MISSING), 403, "FORBIDDEN")  # 남의 센터 id
        self.assert_error(self.list_seniors(limit=0), 400, "VALIDATION_ERROR")
        self.assert_error(self.list_seniors(limit=101), 400, "VALIDATION_ERROR")

    def test_cursor_paging(self):
        ids = [self.register_senior(f"센터등록{n}", f"0101111006{n}") for n in range(3)]
        first = self.list_seniors(limit=1).json()["data"]
        self.assertEqual(len(first), 1)
        second = self.list_seniors(limit=1, cursor=first[0]["id"]).json()["data"]
        self.assertEqual(len(second), 1)
        self.assertNotEqual(first[0]["id"], second[0]["id"])
        self.assertEqual(len(self.list_seniors(limit=2).json()["data"]), 2)
        self.assertEqual({r["id"] for r in self.list_seniors(limit=10).json()["data"]}, set(ids))

class FamilyTest(G2Base):
    def family_list(self, role="guardian", phone=GUARDIAN1, status=None):
        params = {"status": status} if status else None
        return self.client.get("/api/family/connections", headers=self.hdr(role, phone), params=params)

    def request_connection(self, senior_phone=ELDER1, relation="자녀", role="guardian", phone=GUARDIAN1):
        return self.client.post("/api/family/connections", json={"senior_phone": senior_phone, "relation": relation},
                                headers=self.hdr(role, phone))

    def update_connection(self, connection_id, action, role="elder", phone=ELDER1):
        return self.client.patch(f"/api/family/connections/{connection_id}", json={"action": action},
                                 headers=self.hdr(role, phone))

    def approve(self):
        """보호자 요청 -> 어르신 승인까지. connection id를 돌려준다."""
        created = self.request_connection()
        self.assertEqual(created.status_code, 200, created.text)
        cid = created.json()["data"]["id"]
        self.assertEqual(self.update_connection(cid, "approve").status_code, 200)
        return cid

    def test_create_pending_then_approve_opens_guardian_access(self):
        r = self.request_connection()
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        guardian_id = self.db_one("SELECT id FROM users WHERE phone=?", GUARDIAN1)["id"]
        self.assertEqual((d["status"], d["senior_id"], d["relation"], d["guardian_user_id"]),
                         ("pending", senior(1), "자녀", guardian_id))
        self.assertIsNotNone(d["expires_at"])
        self.assertNotIn("senior", d)  # 생성 응답에는 senior 상세를 넣지 않는다
        row = self.db_one("SELECT expires_at, created_at, responded_at FROM family_connections WHERE id=?", d["id"])
        self.assertGreater(row["expires_at"], row["created_at"])
        self.assertIsNone(row["responded_at"])
        # 승인 전: 목록은 가린 이름, 상세는 403
        listed = self.family_list().json()["data"]
        self.assertEqual(len(listed), 1)
        self.assertEqual(listed[0]["senior"], {"id": senior(1), "display_name": "샘○어르신"})
        self.assertNotIn(ELDER1, self.family_list().text)
        self.assert_error(self.client.get(f"/api/seniors/{senior(1)}", headers=self.hdr("guardian", GUARDIAN1)),
                          403, "FORBIDDEN")
        # 승인 후: 상세가 열리고 목록에 전체 senior가 실린다
        self.assertEqual(self.update_connection(d["id"], "approve").status_code, 200)
        detail = self.client.get(f"/api/seniors/{senior(1)}", headers=self.hdr("guardian", GUARDIAN1))
        self.assertEqual((detail.status_code, detail.json()["data"]["contact_phone"]), (200, ELDER1))
        approved = self.family_list(status="approved").json()["data"]
        self.assertEqual(approved[0]["status"], "approved")
        self.assertEqual(approved[0]["senior"]["contact_phone"], ELDER1)
        self.assertIsNotNone(self.db_one("SELECT responded_at FROM family_connections WHERE id=?",
                                         d["id"])["responded_at"])

    def test_elder_list_shows_full_senior_and_only_own(self):
        self.request_connection()
        mine = self.family_list(role="elder", phone=ELDER1).json()["data"]
        self.assertEqual(len(mine), 1)
        self.assertEqual(mine[0]["senior"]["contact_phone"], ELDER1)  # 어르신 본인에게는 가리지 않는다
        self.assertEqual(self.family_list(role="elder", phone=ELDER2).json()["data"], [])

    def test_create_permissions_duplicate_and_missing(self):
        self.assertEqual(self.request_connection().status_code, 200)
        self.assert_error(self.request_connection(), 409, "CONNECTION_EXISTS")
        self.assert_error(self.request_connection(senior_phone="01099999999"), 404, "SENIOR_NOT_FOUND")
        self.assert_error(self.request_connection(role="elder", phone=ELDER1), 403, "FORBIDDEN")
        self.assert_error(self.request_connection(role="ondal", phone=ONDAL3), 403, "FORBIDDEN")
        self.assert_error(self.request_connection(role="center", phone=CENTER), 403, "FORBIDDEN")
        self.assert_error(self.client.post("/api/family/connections",
                                           json={"senior_phone": ELDER1, "relation": "자녀"}), 401, "UNAUTHENTICATED")
        self.assert_error(self.request_connection(senior_phone="010-0000"), 400, "VALIDATION_ERROR")
        self.assert_error(self.family_list(status="bogus"), 400, "VALIDATION_ERROR")

    def test_approve_permissions_reject_and_conflicts(self):
        cid = self.request_connection().json()["data"]["id"]
        self.assert_error(self.update_connection(cid, "approve", role="guardian", phone=GUARDIAN1), 403, "FORBIDDEN")
        self.assert_error(self.update_connection(cid, "approve", role="elder", phone=ELDER2), 403, "FORBIDDEN")
        self.assert_error(self.update_connection(cid, "approve", role="ondal", phone=ONDAL3), 403, "FORBIDDEN")
        self.assert_error(self.update_connection(MISSING, "approve"), 404, "NOT_FOUND")
        self.assert_error(self.update_connection(cid, "bogus"), 400, "VALIDATION_ERROR")
        self.assertEqual(self.update_connection(cid, "reject").status_code, 200)
        self.assertEqual(self.family_list(status="rejected").json()["data"][0]["status"], "rejected")
        self.assert_error(self.update_connection(cid, "approve"), 409, "STATE_CONFLICT")  # 이미 처리됨

    def test_expired_pending_is_409_and_marked(self):
        cid = self.request_connection().json()["data"]["id"]
        self.db_exec("UPDATE family_connections SET expires_at='2026-12-18T07:00:00.000Z' WHERE id=?", cid)
        self.assert_error(self.update_connection(cid, "approve"), 409, "CONNECTION_EXPIRED")
        self.assertEqual(self.db_one("SELECT status FROM family_connections WHERE id=?", cid)["status"], "expired")
        self.assertEqual(self.family_list(status="expired").json()["data"][0]["id"], cid)

    def test_revoke_by_guardian_or_elder(self):
        cid = self.approve()
        self.assertEqual(self.update_connection(cid, "revoke", role="guardian", phone=GUARDIAN1).status_code, 200)
        self.assertEqual(self.db_one("SELECT status FROM family_connections WHERE id=?", cid)["status"], "revoked")
        self.assert_error(self.client.get(f"/api/seniors/{senior(1)}", headers=self.hdr("guardian", GUARDIAN1)),
                          403, "FORBIDDEN")
        cid2 = self.approve()
        self.assertEqual(self.update_connection(cid2, "revoke").status_code, 200)  # 어르신 본인도 끊을 수 있다
        self.assert_error(self.update_connection(cid2, "revoke"), 409, "STATE_CONFLICT")

    def test_approved_guardian_can_proxy_request_and_cancel(self):
        self.approve()
        created = self.create(self.body(requested_by="guardian"), role="guardian", phone=GUARDIAN1)
        self.assertEqual(created.status_code, 200, created.text)
        req = created.json()["data"]["request"]
        self.assertEqual((req["requested_by"], req["senior_id"]), ("guardian", senior(1)))
        detail = self.client.get(f"/api/requests/{req['id']}", headers=self.hdr("guardian", GUARDIAN1))
        self.assertEqual(detail.status_code, 200, detail.text)
        cancelled = self.client.patch(f"/api/requests/{req['id']}/cancel",
                                      json={"reason": "requester_canceled", "expected_version": req["version"]},
                                      headers=self.hdr("guardian", GUARDIAN1))
        self.assertEqual((cancelled.status_code, cancelled.json()["data"]["status"]), (200, "canceled"))
        # 연결을 끊으면 같은 대리 요청 권한이 사라진다(권한 근거는 승인된 연결뿐이다)
        self.db_exec("UPDATE family_connections SET status='revoked' WHERE guardian_user_id=?",
                     self.db_one("SELECT id FROM users WHERE phone=?", GUARDIAN1)["id"])
        self.assert_error(self.create(self.body(requested_by="guardian"), role="guardian", phone=GUARDIAN1),
                          403, "FORBIDDEN")


class VisitTest(G2Base):
    def challenge(self, phone):
        r = self.client.post("/api/auth/code", json={"phone": phone})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["data"]["challenge_id"]

    def test_public_apply_creates_prospect_and_manage_token(self):
        r = self.apply_visit()
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual(set(d), {"request_id", "manage_url", "manage_token", "expires_at"})
        self.assertEqual(d["manage_url"], f"/visit/{d['manage_token']}")
        senior_row = self.db_one("SELECT * FROM seniors WHERE id=(SELECT senior_id FROM help_requests WHERE id=?)",
                                 d["request_id"])
        self.assertEqual((senior_row["signup_path"], senior_row["user_id"], senior_row["contact_phone"],
                          senior_row["birth_year"], senior_row["consented_at"]),
                         ("visit", None, "01055551001", None, None))
        req = self.db_one("SELECT * FROM help_requests WHERE id=?", d["request_id"])
        self.assertEqual((req["requested_by"], req["category"], req["extra_category"], req["status"], req["version"],
                          req["created_by_user_id"], req["is_seed"]),
                         ("applicant", "first_visit", "device", "waiting", 1, None, 0))
        self.assertEqual(json.loads(req["visit_applicant_json"])["phone"], "01055550001")
        self.assertEqual(self.db_one("SELECT count(*) AS n FROM visit_tokens WHERE request_id=? AND purpose='manage'",
                                     d["request_id"])["n"], 1)
        view = self.manage(d["manage_token"])
        self.assertEqual(view.status_code, 200, view.text)
        self.assertEqual((view.json()["data"]["joined"], view.json()["data"]["request"]["status"]),
                         (False, "waiting"))

    def test_manage_token_drives_the_shared_request_apis(self):
        created = self.apply_visit().json()["data"]
        rid, token = created["request_id"], created["manage_token"]
        hdr = self.visit_hdr(token)
        detail = self.client.get(f"/api/requests/{rid}", headers=hdr)
        self.assertEqual((detail.status_code, detail.json()["data"]["category"]), (200, "first_visit"))
        self.assertEqual(self.client.get(f"/api/requests/{rid}/status", headers=hdr).status_code, 200)
        recs = self.client.get(f"/api/requests/{rid}/recommendations", headers=hdr)
        self.assertEqual(recs.status_code, 200, recs.text)
        self.assertIn(ondal(3), [x["ondal"]["id"] for x in recs.json()["data"]])
        picked = self.client.post(f"/api/requests/{rid}/select",
                                  json={"ondal_id": ondal(3), "source": "recommendation", "expected_version": 1},
                                  headers=hdr)
        self.assertEqual((picked.status_code, picked.json()["data"]["ondal_id"]), (200, ondal(3)))
        self.assertEqual(self.client.patch(f"/api/requests/{rid}/cancel",
                                           json={"reason": "requester_canceled", "expected_version": 2},
                                           headers=hdr).status_code, 200)
        # 관리토큰은 그 요청 하나에만 쓰이고, Bearer와 함께 보낼 수 없다
        self.assert_error(self.client.get(f"/api/requests/{rid}", headers=self.hdr("elder", ELDER2)), 403, "FORBIDDEN")
        self.assert_error(self.client.get(f"/api/requests/{rid}", headers={**hdr, **self.hdr("elder", ELDER1)}),
                          400, "VALIDATION_ERROR")
        self.assert_error(self.client.post(f"/api/requests/{rid}/share-token", json={}, headers=hdr), 403, "FORBIDDEN")

    def test_manage_token_expiry_and_invalid(self):
        created = self.apply_visit().json()["data"]
        rid, token = created["request_id"], created["manage_token"]
        self.assert_error(self.manage("short"), 404, "NOT_FOUND")
        self.assert_error(self.manage("A" * 43), 404, "NOT_FOUND")
        self.assert_error(self.client.get(f"/api/requests/{rid}", headers=self.visit_hdr("A" * 43)), 401,
                          "UNAUTHENTICATED")
        self.t += timedelta(days=8)
        self.assert_error(self.manage(token), 404, "NOT_FOUND")  # 7일 만료
        self.assert_error(self.client.get(f"/api/requests/{rid}", headers=self.visit_hdr(token)), 401,
                          "UNAUTHENTICATED")

    def test_duplicate_rate_limit_and_validation(self):
        self.assert_error(self.apply_visit(self.visit_body(senior_phone=ELDER1)), 409,
                          "EXISTING_ACCOUNT_OR_DUPLICATE_VISIT")
        first = self.apply_visit(self.visit_body(applicant_phone="01055550011", senior_phone="01055551011"))
        self.assertEqual(first.status_code, 200, first.text)
        second = self.apply_visit(self.visit_body(applicant_phone="01055550011", senior_phone="01055551012"))
        self.assert_error(second, 429, "RATE_LIMITED")  # 같은 신청자 번호 재신청
        self.assertEqual(second.headers["retry-after"], "30")
        # 번호 없는 prospect는 이름+주소+신청자 번호가 같으면 중복 의심 409(자동 합치지 않음)
        third = self.apply_visit(self.visit_body(applicant_phone="01055550012", senior_phone=None))
        self.assertEqual(third.status_code, 200, third.text)
        self.t += timedelta(seconds=31)
        again = self.apply_visit(self.visit_body(applicant_phone="01055550012", senior_phone=None))
        self.assert_error(again, 409, "EXISTING_ACCOUNT_OR_DUPLICATE_VISIT")

    def test_visit_input_validation(self):
        for over in ({"extra_category": "first_visit"},
                     {"scheduled_at": "2026-12-18T10:00:00+09:00"},
                     {"senior": {"name": "어르신", "phone": None, "location": dict(DONG2, dong_code="nowhere")}}):
            self.assert_error(self.apply_visit(self.visit_body(**over)), 400, "MISSING_FIELDS")
        self.assert_error(self.client.post("/api/visits", json={"applicant": {"name": "x", "phone": "1"}}), 400,
                          "VALIDATION_ERROR")
        self.assert_error(self.apply_visit(self.visit_body(extra=1)), 400, "VALIDATION_ERROR")
        self.assertEqual(self.db_one("SELECT count(*) AS n FROM seniors WHERE signup_path='visit'")["n"], 0)


class JoinTest(G2Base):
    SENIOR_PHONE = "01055551001"
    APPLICANT_PHONE = "01055550001"

    def challenge(self, phone):
        r = self.client.post("/api/auth/code", json={"phone": phone})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["data"]["challenge_id"]

    def next_challenge(self, phone):
        """같은 번호로 다시 받을 때는 재발송 제한(30초)을 넘긴 뒤 받는다."""
        self.t += timedelta(seconds=31)
        return self.challenge(phone)

    def join_input(self, challenge_id, phone=None, **over):
        b = {"challenge_id": challenge_id, "phone": phone or self.SENIOR_PHONE, "code": "0000",
             "name": "샘플어르신31", "birth_year": 1952, "location": dict(DONG2), "consent": consent()}
        b.update(over)
        return b

    def arrived_visit(self, accept=True, applicant=None, senior_phone=None, scheduled_at=MON10):
        """첫 방문 신청 -> 온달 지정 -> (도착까지). (request id, manage token, version).

        같은 온달에게 두 요청을 만들 때는 scheduled_at을 달리해 일정 충돌(409)을 피한다."""
        created = self.apply_visit(self.visit_body(applicant_phone=applicant or self.APPLICANT_PHONE,
                                                   senior_phone=senior_phone or self.SENIOR_PHONE,
                                                   scheduled_at=scheduled_at)).json()["data"]
        rid, token = created["request_id"], created["manage_token"]
        picked = self.client.post(f"/api/requests/{rid}/select",
                                  json={"ondal_id": ondal(3), "source": "recommendation", "expected_version": 1},
                                  headers=self.visit_hdr(token))
        self.assertEqual((picked.status_code, picked.json()["data"]["version"]), (200, 2), picked.text)
        if not accept:
            return rid, token, 2
        version = 2
        for status, extra in (("accepted", {"eta_at": scheduled_at}), ("moving", {}),
                              ("arrived", {"place": {"lat": DONG2["lat"], "lng": DONG2["lng"]}})):
            r = self.client.patch(f"/api/requests/{rid}/status",
                                  json={"status": status, "expected_version": version, **extra},
                                  headers=self.hdr("ondal", ONDAL3))
            self.assertEqual(r.status_code, 200, r.text)
            version += 1
        return rid, token, version

    def issue_join(self, rid, role="ondal", phone=ONDAL3):
        return self.client.post(f"/api/visits/{rid}/join-token", json={}, headers=self.hdr(role, phone))

    @staticmethod
    def token_of(join_url):
        return join_url.rsplit("/", 1)[1]

    def test_join_token_requires_arrived_and_assigned_ondal(self):
        rid, _, _ = self.arrived_visit(accept=False)  # waiting + 지정됨
        self.assert_error(self.issue_join(rid), 409, "STATE_CONFLICT")
        self.assert_error(self.issue_join(rid, phone=ONDAL6), 403, "FORBIDDEN")
        self.assert_error(self.issue_join(rid, role="elder", phone=ELDER1), 403, "FORBIDDEN")
        self.assert_error(self.client.post(f"/api/visits/{rid}/join-token", json={}), 401, "UNAUTHENTICATED")
        self.assert_error(self.issue_join(MISSING), 404, "NOT_FOUND")  # 없는 요청
        rid2, _, _ = self.arrived_visit(applicant="01055550002", senior_phone="01055551002")
        r = self.issue_join(rid2)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["data"]["expires_in"], 1800)
        self.assertTrue(r.json()["data"]["join_url"].startswith("/join/"))

    def test_join_info_and_submit_happy_path(self):
        rid, _, _ = self.arrived_visit()
        jtoken = self.token_of(self.issue_join(rid).json()["data"]["join_url"])
        info = self.client.get(f"/api/join/{jtoken}")
        self.assertEqual(info.status_code, 200, info.text)
        d = info.json()["data"]
        self.assertEqual((d["state"], d["phone_hint"], d["senior_display_name"]),
                         ("ready", "010-****-1001", "샘○어르신"))
        self.assertNotIn(self.SENIOR_PHONE, info.text)  # 전체 번호는 주지 않는다
        body = self.join_input(self.challenge(self.SENIOR_PHONE))
        r = self.client.post(f"/api/join/{jtoken}", json=body)
        self.assertEqual(r.status_code, 200, r.text)
        user = r.json()["data"]["user"]
        self.assertEqual((r.json()["data"]["result"], user["role"], user["phone"], user["consent_required"]),
                         ("authenticated", "elder", self.SENIOR_PHONE, False))
        senior_row = self.db_one("SELECT * FROM seniors WHERE contact_phone=?", self.SENIOR_PHONE)
        self.assertEqual((senior_row["user_id"], senior_row["signup_path"], senior_row["join_helper_id"],
                          senior_row["name"], senior_row["birth_year"]),
                         (user["id"], "visit", ondal(3), "샘플어르신31", 1952))
        self.assertIsNotNone(senior_row["consented_at"])
        self.assertEqual(self.db_one("SELECT status FROM help_requests WHERE id=?", rid)["status"],
                         "arrived")  # 가입만으로 done이 되지 않는다
        self.assertIsNotNone(self.db_one("SELECT consumed_at FROM visit_tokens WHERE token_hash=?",
                                         self.hash(jtoken))["consumed_at"])
        self.assert_error(self.client.post(f"/api/join/{jtoken}", json=body), 404, "JOIN_TOKEN_INVALID")  # 일회용
        after = self.client.get(f"/api/join/{jtoken}")
        self.assertEqual((after.status_code, after.json()["data"]["state"]), (200, "joined"))
        me = self.client.get(f"/api/seniors/{senior_row['id']}", headers=self.bearer(r.json()["data"]["access_token"]))
        self.assertEqual((me.status_code, me.json()["data"]["contact_phone"]), (200, self.SENIOR_PHONE))

    def test_join_submit_errors(self):
        rid, _, _ = self.arrived_visit()
        jtoken = self.token_of(self.issue_join(rid).json()["data"]["join_url"])
        self.assert_error(self.client.post(f"/api/join/{jtoken}", json=self.join_input("bogus")), 400,
                          "CHALLENGE_EXPIRED")
        self.assert_error(self.client.post(f"/api/join/{jtoken}",
                                           json=self.join_input(self.challenge(self.SENIOR_PHONE), code="1111")),
                          401, "INVALID_CODE")
        cid = self.next_challenge(self.SENIOR_PHONE)
        self.assert_error(self.client.post(f"/api/join/{jtoken}",
                                           json=self.join_input(cid, consent=consent(privacy=False))),
                          400, "CONSENT_REQUIRED")
        self.assert_error(self.client.post("/api/join/A", json=self.join_input(cid)), 404, "JOIN_TOKEN_INVALID")
        self.assert_error(self.client.post(f"/api/join/{jtoken}", json=self.join_input(cid, phone="01055551003")),
                          400, "VALIDATION_ERROR")  # 인증 요청과 다른 번호

    def test_join_submit_phone_and_state_conflict(self):
        rid, _, _ = self.arrived_visit()
        jtoken = self.token_of(self.issue_join(rid).json()["data"]["join_url"])
        other = "01055551004"
        cid = self.challenge(other)
        self.assert_error(self.client.post(f"/api/join/{jtoken}", json=self.join_input(cid, phone=other)),
                          409, "PHONE_OR_STATE_CONFLICT")
        # 도착 전(waiting+지정) 요청에 붙은 토큰으로는 가입할 수 없다
        rid2, _, _ = self.arrived_visit(accept=False, applicant="01055550005", senior_phone="01055551005",
                                        scheduled_at=MON14)
        waiting = "waiting-token-" + "B" * 28
        self.db_exec("INSERT INTO visit_tokens(id,request_id,purpose,token_hash,created_at,expires_at) "
                     "VALUES(?,?,?,?,?,?)", "vt-wait", rid2, "join", self.hash(waiting),
                     "2026-12-18T08:00:00.000Z", "2026-12-18T09:00:00.000Z")
        cid2 = self.next_challenge("01055551005")
        self.assert_error(self.client.post(f"/api/join/{waiting}",
                                           json=self.join_input(cid2, phone="01055551005")),
                          409, "PHONE_OR_STATE_CONFLICT")
        # 이미 가입된 번호도 409
        cid3 = self.challenge(self.SENIOR_PHONE)
        self.assertEqual(self.client.post(f"/api/join/{jtoken}", json=self.join_input(cid3)).status_code, 200)
        jtoken2 = self.token_of(self.issue_join(rid).json()["data"]["join_url"])
        cid4 = self.next_challenge(self.SENIOR_PHONE)  # 앞 인증번호는 이미 소진됐다
        self.assert_error(self.client.post(f"/api/join/{jtoken2}", json=self.join_input(cid4)), 409,
                          "PHONE_OR_STATE_CONFLICT")

    def test_join_token_replacement_expiry_and_early_state(self):
        rid, _, _ = self.arrived_visit()
        first = self.token_of(self.issue_join(rid).json()["data"]["join_url"])
        second = self.token_of(self.issue_join(rid).json()["data"]["join_url"])
        self.assertNotEqual(first, second)
        self.assert_error(self.client.get(f"/api/join/{first}"), 404, "NOT_FOUND")  # 새로 만들면 앞 토큰은 폐기
        self.assertEqual(self.client.get(f"/api/join/{second}").status_code, 200)
        self.t += timedelta(minutes=31)
        self.assert_error(self.client.get(f"/api/join/{second}"), 404, "NOT_FOUND")  # 30분 만료
        # 도착 전 상태(early)는 도착 전 요청에 붙은 토큰으로 확인한다
        rid2, _, _ = self.arrived_visit(accept=False, applicant="01055550006", senior_phone="01055551006",
                                        scheduled_at=MON14)
        early = "early-token-" + "C" * 30
        self.db_exec("INSERT INTO visit_tokens(id,request_id,purpose,token_hash,created_at,expires_at) "
                     "VALUES(?,?,?,?,?,?)", "vt-early", rid2, "join", self.hash(early),
                     "2026-12-18T08:00:00.000Z", "2026-12-19T08:00:00.000Z")
        info = self.client.get(f"/api/join/{early}")
        self.assertEqual((info.status_code, info.json()["data"]["state"]), (200, "early"))

    @staticmethod
    def hash(token):
        from backend.services.session import hash_token
        return hash_token(token)


if __name__ == "__main__":
    unittest.main()






