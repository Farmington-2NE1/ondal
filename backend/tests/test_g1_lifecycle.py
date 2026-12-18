"""G1-2 요청 진행 API: REQUEST-DETAIL/STATUS/ADVANCE/ETA/CHECKOUT. 임시 SQLite + 고정 시계(2026-12-18 17:00 KST).

수락 ETA는 같은 날 가까운 미래(17:20 KST)로 두어 시계를 앞당겨도 12시간 세션 안에서 검증한다.
"""
import unittest
from datetime import timedelta

from backend.tests.g1_base import G1Base, ondal, senior

ONDAL3 = "01000000103"
ONDAL6 = "01000000106"
ELDER1 = "01000000001"
ETA = "2026-12-18T17:20:00+09:00"
NEAR = {"lat": 37.489, "lng": 126.965}  # DONG2 만남 장소와 동일
FAR = {"lat": 37.495, "lng": 126.965}  # 약 667m 북쪽


class LifecycleBase(G1Base):
    def patch(self, rid, path, body, role="ondal", phone=ONDAL3):
        return self.client.patch(f"/api/requests/{rid}{path}", json=body, headers=self.hdr(role, phone))

    def selected(self, senior_n=1, ondal_n=3):
        """어르신 n의 요청을 만들고 온달 n을 지정한다. (request id, 지정 후 version)."""
        phone = f"0100000{senior_n:04d}"
        req = self.create(self.body(senior_n=senior_n), phone=phone).json()["data"]["request"]
        r = self.select(req["id"], ondal(ondal_n), phone=phone)
        self.assertEqual(r.status_code, 200, r.text)
        return req["id"], r.json()["data"]["version"]

    def accept(self, rid, version, eta=ETA, phone=ONDAL3):
        return self.patch(rid, "/status", {"status": "accepted", "eta_at": eta, "expected_version": version}, phone=phone)

    def to_status(self, rid, version, status, phone=ONDAL3, **extra):
        return self.patch(rid, "/status", {"status": status, "expected_version": version, **extra}, phone=phone)

    def moving(self):
        rid, v = self.selected()
        self.assertEqual(self.accept(rid, v).status_code, 200)
        self.assertEqual(self.to_status(rid, v + 1, "moving").status_code, 200)
        return rid, v + 2

    def at_arrived(self):
        rid, v = self.moving()
        r = self.to_status(rid, v, "arrived", place=NEAR)
        self.assertEqual(r.status_code, 200, r.text)
        return rid, v + 1

    def events(self, rid):
        row = self.db_one("SELECT group_concat(event_type) AS e FROM event_logs WHERE request_id=?", rid)
        return set((row["e"] or "").split(","))

    def status_of(self, rid, role="elder", phone=ELDER1):
        return self.client.get(f"/api/requests/{rid}/status", headers=self.hdr(role, phone))

    def get(self, rid, role, phone, path=""):
        return self.client.get(f"/api/requests/{rid}{path}", headers=self.hdr(role, phone))



class FlowTest(LifecycleBase):
    def test_full_flow_waiting_to_done(self):
        rid, v = self.selected()
        self.assertEqual(v, 2)
        help_before = self.db_one("SELECT help_count FROM ondals WHERE id=?", ondal(3))["help_count"]

        r = self.accept(rid, v)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual((d["status"], d["version"], d["eta_at"], d["ondal_id"]), ("accepted", 3, ETA, ondal(3)))
        self.assertIn("accepted", d["times"])
        self.assertEqual(self.db_one("SELECT eta_at FROM help_requests WHERE id=?", rid)["eta_at"],
                         "2026-12-18T08:20:00.000Z")

        self.t += timedelta(minutes=5)
        r = self.to_status(rid, 3, "moving")  # ETA를 다시 보내지 않는다
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual((r.json()["data"]["status"], r.json()["data"]["eta_at"]), ("moving", ETA))

        r = self.to_status(rid, 4, "arrived", place=NEAR)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertNotIn("location_unverified", r.json()["meta"])

        self.t += timedelta(minutes=45)
        r = self.patch(rid, "/checkout", {"condition": "normal", "memo": "잘 다녀왔어요", "expected_version": 5})
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()["data"]
        self.assertEqual(data["activity_minutes"], 45)
        req = data["request"]
        self.assertEqual((req["status"], req["version"], req["condition"], req["memo"]),
                         ("done", 6, "normal", "잘 다녀왔어요"))
        self.assertEqual(req["arrived_place"], NEAR)
        self.assertEqual(set(req["times"]), {"waiting", "accepted", "moving", "arrived", "done"})
        self.assertEqual(self.db_one("SELECT help_count FROM ondals WHERE id=?", ondal(3))["help_count"], help_before + 1)
        self.assertTrue({"accepted", "moving", "arrived", "done"} <= self.events(rid))
        self.assertEqual(self.status_of(rid).json()["data"]["status"], "done")

    def test_invalid_transitions_and_eta(self):
        rid, v = self.selected()
        for eta in (None, "2026-12-18T16:00:00+09:00", "2026-12-18T17:20:00", "garbage"):
            body = {"status": "accepted", "expected_version": v}
            if eta:
                body["eta_at"] = eta
            self.assert_error(self.patch(rid, "/status", body), 400, "INVALID_TRANSITION_OR_ETA")
        row = self.db_one("SELECT status,version,eta_at FROM help_requests WHERE id=?", rid)
        self.assertEqual((row["status"], row["version"], row["eta_at"]), ("waiting", v, None))
        self.assert_error(self.to_status(rid, v, "moving"), 400, "INVALID_TRANSITION_OR_ETA")  # 건너뛰기
        self.assert_error(self.to_status(rid, v, "arrived", place=NEAR), 400, "INVALID_TRANSITION_OR_ETA")
        self.assert_error(self.to_status(rid, v, "done"), 400, "INVALID_TRANSITION_OR_ETA")
        self.assertEqual(self.accept(rid, v).status_code, 200)
        self.assert_error(self.to_status(rid, v + 1, "waiting"), 400, "INVALID_TRANSITION_OR_ETA")  # 역행
        self.assert_error(self.to_status(rid, v + 1, "accepted", eta_at=ETA), 400, "INVALID_TRANSITION_OR_ETA")

    def test_double_accept_is_409(self):
        rid, v = self.selected()
        self.assertEqual(self.accept(rid, v).status_code, 200)
        self.assert_error(self.accept(rid, v), 409, "VERSION_OR_TIME_CONFLICT")  # 같은 version 재전송
        self.assertEqual(self.db_one("SELECT version FROM help_requests WHERE id=?", rid)["version"], v + 1)

    def test_double_checkout_is_409_and_help_count_once(self):
        rid, v = self.at_arrived()
        before = self.db_one("SELECT help_count FROM ondals WHERE id=?", ondal(3))["help_count"]  # 시드 집계값 포함
        ok = self.patch(rid, "/checkout", {"condition": "caution", "expected_version": v})
        self.assertEqual(ok.status_code, 200, ok.text)
        self.assertEqual(ok.json()["data"]["request"]["memo"], "")
        self.assert_error(self.patch(rid, "/checkout", {"condition": "caution", "expected_version": v}),
                          409, "STATE_OR_VERSION_CONFLICT")
        self.assertEqual(self.db_one("SELECT help_count FROM ondals WHERE id=?", ondal(3))["help_count"], before + 1)

    def test_expected_version_required_and_mismatch(self):
        rid, v = self.selected()
        self.assert_error(self.patch(rid, "/status", {"status": "accepted", "eta_at": ETA}), 400, "VALIDATION_ERROR")
        self.assert_error(self.accept(rid, v + 5), 409, "VERSION_OR_TIME_CONFLICT")
        self.assert_error(self.patch(rid, "/eta", {"eta_at": ETA}), 400, "VALIDATION_ERROR")
        self.assert_error(self.patch(rid, "/checkout", {"condition": "normal"}), 400, "VALIDATION_ERROR")


class ArrivalTest(LifecycleBase):
    def test_far_arrival_needs_override(self):
        rid, v = self.moving()
        self.assert_error(self.to_status(rid, v, "arrived", place=FAR), 409, "FAR_FROM_MEETING")
        row = self.db_one("SELECT status,version,arrived_lat FROM help_requests WHERE id=?", rid)
        self.assertEqual((row["status"], row["version"], row["arrived_lat"]), ("moving", v, None))
        self.assertNotIn("arrived", self.events(rid))
        r = self.to_status(rid, v, "arrived", place=FAR, override_far=True)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(self.db_one("SELECT arrived_lat FROM help_requests WHERE id=?", rid)["arrived_lat"], FAR["lat"])

    def test_null_place_is_location_unverified(self):
        rid, v = self.moving()
        r = self.to_status(rid, v, "arrived", place=None)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertIs(r.json()["meta"]["location_unverified"], True)
        row = self.db_one("SELECT status,arrived_lat,arrived_lng FROM help_requests WHERE id=?", rid)
        self.assertEqual((row["status"], row["arrived_lat"], row["arrived_lng"]), ("arrived", None, None))

    def test_checkout_requires_condition_and_arrived(self):
        rid, v = self.at_arrived()
        for body in ({"expected_version": v}, {"condition": "fine", "expected_version": v}):
            self.assert_error(self.patch(rid, "/checkout", body), 400, "CONDITION_REQUIRED")
        self.assertEqual(self.db_one("SELECT status FROM help_requests WHERE id=?", rid)["status"], "arrived")
        self.assert_error(self.patch(rid, "/checkout", {"condition": "normal", "memo": "x" * 501, "expected_version": v}),
                          400, "VALIDATION_ERROR")
        self.assert_error(self.patch(rid, "/checkout", {"condition": "normal", "expected_version": v + 1}),
                          409, "STATE_OR_VERSION_CONFLICT")

    def test_checkout_before_arrival_is_409(self):
        rid, v = self.moving()
        self.assert_error(self.patch(rid, "/checkout", {"condition": "normal", "expected_version": v}),
                          409, "STATE_OR_VERSION_CONFLICT")


class EtaTest(LifecycleBase):
    def test_eta_update_rules(self):
        rid, v = self.selected()
        new = "2026-12-18T17:40:00+09:00"
        self.assert_error(self.patch(rid, "/eta", {"eta_at": new, "expected_version": v}), 409, "STATE_CONFLICT")
        self.assertEqual(self.accept(rid, v).status_code, 200)
        r = self.patch(rid, "/eta", {"eta_at": new, "expected_version": v + 1})
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual((d["status"], d["version"], d["eta_at"]), ("accepted", v + 2, new))
        past = "2026-12-18T16:59:00+09:00"
        self.assert_error(self.patch(rid, "/eta", {"eta_at": past, "expected_version": v + 2}), 400, "VALIDATION_ERROR")
        self.assert_error(self.patch(rid, "/eta", {"eta_at": "2026-12-18T17:50:00", "expected_version": v + 2}),
                          400, "VALIDATION_ERROR")
        self.assert_error(self.patch(rid, "/eta", {"eta_at": new, "expected_version": v + 1}), 409, "STATE_CONFLICT")
        self.assertEqual(self.to_status(rid, v + 2, "moving").status_code, 200)  # 출발은 갱신된 ETA를 유지
        r = self.patch(rid, "/eta", {"eta_at": "2026-12-18T17:55:00+09:00", "expected_version": v + 3})
        self.assertEqual((r.status_code, r.json()["data"]["status"]), (200, "moving"))
        self.assertEqual(self.to_status(rid, v + 4, "arrived", place=NEAR).status_code, 200)
        self.assert_error(self.patch(rid, "/eta", {"eta_at": "2026-12-18T18:30:00+09:00", "expected_version": v + 5}),
                          409, "STATE_CONFLICT")



class TimeoutAndNoShowTest(LifecycleBase):
    def test_ten_minute_timeout_releases_selection_on_status_poll(self):
        rid, v = self.selected()
        self.t += timedelta(minutes=9, seconds=59)
        d = self.status_of(rid).json()["data"]
        self.assertEqual((d["ondal_id"], d["timeout_warning"], d["need_reselect"], d["version"]),
                         (ondal(3), False, False, v))
        self.t += timedelta(seconds=1)
        r = self.status_of(rid)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual((d["status"], d["ondal_id"], d["timeout_warning"], d["need_reselect"], d["version"]),
                         ("waiting", None, True, True, v + 1))
        row = self.db_one("SELECT ondal_id,selected_at,exclusions_json FROM help_requests WHERE id=?", rid)
        self.assertEqual((row["ondal_id"], row["selected_at"]), (None, None))
        self.assertIn('"reason":"timeout"', row["exclusions_json"])
        self.assertEqual(self.status_of(rid).json()["data"]["version"], v + 1)  # 반복 폴링은 중복 해제/제외 없음
        again = self.db_one("SELECT exclusions_json FROM help_requests WHERE id=?", rid)["exclusions_json"]
        self.assertEqual(again.count("timeout"), 1)
        self.assert_error(self.select(rid, ondal(3), version=v + 1), 400, "CANDIDATE_INELIGIBLE")
        self.assertEqual(self.select(rid, ondal(6), version=v + 1).status_code, 200)

    def test_accept_after_timeout_is_rejected_by_preflight(self):
        rid, v = self.selected()
        self.t += timedelta(minutes=10)
        self.assert_error(self.accept(rid, v), 409, "VERSION_OR_TIME_CONFLICT")
        row = self.db_one("SELECT status,ondal_id,eta_at FROM help_requests WHERE id=?", rid)
        self.assertEqual((row["status"], row["ondal_id"], row["eta_at"]), ("waiting", None, None))

    def test_no_show_warning_never_cancels(self):
        rid, v = self.selected()
        self.assertEqual(self.accept(rid, v).status_code, 200)  # ETA 17:20 -> 노쇼 경고 17:50
        self.t += timedelta(minutes=49, seconds=59)
        self.assertIs(self.status_of(rid).json()["data"]["no_show_warning"], False)
        self.t += timedelta(seconds=1)
        d = self.status_of(rid).json()["data"]
        self.assertEqual((d["status"], d["no_show_warning"], d["ondal_id"]), ("accepted", True, ondal(3)))
        self.t += timedelta(hours=3)
        self.assertEqual(self.status_of(rid).json()["data"]["status"], "accepted")
        row = self.db_one("SELECT status,cancel_reason FROM help_requests WHERE id=?", rid)
        self.assertEqual((row["status"], row["cancel_reason"]), ("accepted", None))
        self.assertNotIn("canceled", self.events(rid))


class ConflictTest(LifecycleBase):
    def test_schedule_conflict_blocks_accept(self):
        a, va = self.selected(senior_n=1)
        b, vb = self.selected(senior_n=4)  # 같은 동·같은 시간대, 같은 온달
        self.assertEqual(self.accept(b, vb).status_code, 200)
        self.assert_error(self.accept(a, va), 409, "VERSION_OR_TIME_CONFLICT")
        row = self.db_one("SELECT status,eta_at,version FROM help_requests WHERE id=?", a)
        self.assertEqual((row["status"], row["eta_at"], row["version"]), ("waiting", None, va))



class AccessTest(LifecycleBase):
    def test_ondal_waiting_detail_is_masked_and_contact_stage_exposes_phone(self):
        rid, v = self.selected()
        r = self.get(rid, "ondal", ONDAL3)
        d = r.json()["data"]
        self.assertEqual(d["senior"], {"id": senior(1), "display_name": "샘○어르신"})
        self.assertIsNone(d["created_by_user_id"])
        self.assertNotIn(ELDER1, r.text)
        self.assertEqual(self.accept(rid, v).status_code, 200)
        d = self.get(rid, "ondal", ONDAL3).json()["data"]
        s = d["senior"]
        self.assertEqual((s["contact_phone"], s["emergency_contact"], s["birth_year"]), (ELDER1, None, None))
        self.assertEqual(s["location"]["address"], "샘플2동 시연길 1")  # 집이 아니라 요청 만남 장소
        self.assertIsNone(d["ondal"])

    def test_manager_detail_has_full_senior_and_ondal_phone_only_in_contact_stages(self):
        rid, v = self.selected()
        d = self.get(rid, "elder", ELDER1).json()["data"]
        self.assertEqual(d["senior"]["contact_phone"], ELDER1)
        self.assertIsNotNone(d["ondal"])
        self.assertNotIn("phone", d["ondal"])
        self.assertNotIn("location", d["ondal"])
        self.assertEqual(self.accept(rid, v).status_code, 200)
        d = self.get(rid, "elder", ELDER1).json()["data"]
        self.assertEqual(d["ondal"]["phone"], ONDAL3)
        self.assertNotIn("location", d["ondal"])
        self.assertEqual(d["eta_at"], ETA)

    def test_detail_and_status_permissions(self):
        rid, v = self.selected()
        for path in ("", "/status"):
            self.assertEqual(self.get(rid, "elder", ELDER1, path).status_code, 200)
            self.assertEqual(self.get(rid, "ondal", ONDAL3, path).status_code, 200)
            self.assert_error(self.get(rid, "elder", "01000000002", path), 403, "FORBIDDEN")
            self.assert_error(self.get(rid, "ondal", ONDAL6, path), 403, "FORBIDDEN")
            self.assert_error(self.client.get(f"/api/requests/{rid}{path}"), 401, "UNAUTHENTICATED")
            self.assert_error(self.client.get(f"/api/requests/{rid}{path}", headers={"X-Visit-Token": "share-token"}),
                              401, "UNAUTHENTICATED")
        self.assert_error(self.get("00000000-0000-4000-8000-000000000000", "elder", ELDER1), 404, "NOT_FOUND")

    def test_only_assigned_ondal_can_change_state(self):
        rid, v = self.selected()
        body = {"status": "accepted", "eta_at": ETA, "expected_version": v}
        self.assert_error(self.patch(rid, "/status", body, role="ondal", phone=ONDAL6), 403, "FORBIDDEN")
        self.assert_error(self.patch(rid, "/status", body, role="elder", phone=ELDER1), 403, "FORBIDDEN")
        self.assert_error(self.client.patch(f"/api/requests/{rid}/status", json=body), 401, "UNAUTHENTICATED")
        self.assertEqual(self.accept(rid, v).status_code, 200)
        self.assert_error(self.patch(rid, "/eta", {"eta_at": ETA, "expected_version": v + 1}, phone=ONDAL6),
                          403, "FORBIDDEN")
        self.assert_error(self.patch(rid, "/checkout", {"condition": "normal", "expected_version": v + 1},
                                     phone=ONDAL6), 403, "FORBIDDEN")
        self.assertEqual(self.db_one("SELECT status FROM help_requests WHERE id=?", rid)["status"], "accepted")


if __name__ == "__main__":
    unittest.main()

