"""G1-3: REQUEST-REJECT/CANCEL/REVIEW/SHARE-TOKEN, SHARE, ONDAL-PROFILE/AVAILABILITY, SENIOR-CREATE.

임시 SQLite + 고정 시계(2026-12-18 17:00 KST). 시드의 help_count/평점/지수는 하드코딩하지 않고 호출 전 값을 DB에서 읽어 비교한다.
"""
import json
import unittest
from datetime import timedelta

from backend.tests.g1_base import ondal, senior
from backend.tests.test_g1_lifecycle import ELDER1, ETA, NEAR, ONDAL3, ONDAL6, LifecycleBase

ELDER2 = "01000000002"
CENTER = "01000000801"
GUARDIAN1 = "01000000901"
MISSING = "00000000-0000-4000-8000-000000000000"


class G13Base(LifecycleBase):
    def post(self, rid, path, body, role="elder", phone=ELDER1):
        return self.client.post(f"/api/requests/{rid}{path}", json=body, headers=self.hdr(role, phone))

    def cancel(self, rid, version, reason="requester_canceled", role="elder", phone=ELDER1):
        return self.patch(rid, "/cancel", {"reason": reason, "expected_version": version}, role=role, phone=phone)

    def reject(self, rid, version, reason="declined", role="ondal", phone=ONDAL3):
        return self.post(rid, "/reject", {"reason": reason, "expected_version": version}, role=role, phone=phone)

    def done_request(self):
        """어르신1/온달3 요청을 도착 후 완료까지 진행한다. request id."""
        rid, v = self.at_arrived()
        r = self.patch(rid, "/checkout", {"condition": "normal", "expected_version": v})
        self.assertEqual(r.status_code, 200, r.text)
        return rid

    def ondal_row(self, n=3):
        return self.db_one("SELECT * FROM ondals WHERE id=?", ondal(n))


class RejectTest(G13Base):
    def test_declined_releases_selection_and_allows_reselect(self):
        rid, v = self.selected()
        r = self.reject(rid, v)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual((d["status"], d["ondal_id"], d["version"], d["need_reselect"], d["eta_at"]),
                         ("waiting", None, v + 1, True, None))
        self.assertEqual(d["excluded_ondal_ids"], [ondal(3)])
        row = self.db_one("SELECT ondal_id,selected_at,exclusions_json FROM help_requests WHERE id=?", rid)
        self.assertEqual((row["ondal_id"], row["selected_at"]), (None, None))
        self.assertEqual(json.loads(row["exclusions_json"])[0]["reason"], "declined")
        self.assert_error(self.select(rid, ondal(3), version=v + 1), 400, "CANDIDATE_INELIGIBLE")  # 제외됨
        self.assertEqual(self.select(rid, ondal(6), version=v + 1).status_code, 200)

    def test_declined_rejects_wrong_actor_state_and_version(self):
        rid, v = self.selected()
        self.assert_error(self.reject(rid, v, phone=ONDAL6), 403, "FORBIDDEN")
        self.assert_error(self.reject(rid, v, role="elder", phone=ELDER1), 403, "FORBIDDEN")
        self.assert_error(self.client.post(f"/api/requests/{rid}/reject",
                                           json={"reason": "declined", "expected_version": v}),
                          401, "UNAUTHENTICATED")
        self.assert_error(self.reject(rid, v + 3), 409, "STATE_CONFLICT")
        self.assert_error(self.post(rid, "/reject", {"reason": "bogus", "expected_version": v}, "ondal", ONDAL3),
                          400, "VALIDATION_ERROR")
        self.assert_error(self.post(rid, "/reject", {"reason": "declined"}, "ondal", ONDAL3), 400, "VALIDATION_ERROR")
        self.assertEqual(self.accept(rid, v).status_code, 200)
        self.assert_error(self.reject(rid, v + 1), 409, "STATE_CONFLICT")  # 수락 후에는 거절 불가
        self.assertEqual(self.db_one("SELECT status FROM help_requests WHERE id=?", rid)["status"], "accepted")

    def test_timeout_needs_ten_minutes_and_manager(self):
        rid, v = self.selected()
        self.t += timedelta(minutes=9, seconds=59)
        self.assert_error(self.reject(rid, v, "timeout", "elder", ELDER1), 409, "STATE_CONFLICT")
        self.t += timedelta(seconds=1)
        self.assert_error(self.reject(rid, v, "timeout", "elder", ELDER2), 403, "FORBIDDEN")
        self.assert_error(self.reject(rid, v, "timeout", "ondal", ONDAL3), 403, "FORBIDDEN")  # 온달은 timeout 불가
        r = self.reject(rid, v, "timeout", "elder", ELDER1)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual((d["status"], d["ondal_id"], d["timeout_warning"], d["excluded_ondal_ids"]),
                         ("waiting", None, True, [ondal(3)]))
        self.assert_error(self.reject(rid, v + 1, "timeout", "elder", ELDER1), 409, "STATE_CONFLICT")  # 이미 해제

    def test_declined_after_ten_minutes_is_state_conflict(self):
        rid, v = self.selected()
        self.t += timedelta(minutes=10)
        self.assert_error(self.reject(rid, v), 409, "STATE_CONFLICT")  # preflight가 먼저 해제했다
        self.assertIsNone(self.db_one("SELECT ondal_id FROM help_requests WHERE id=?", rid)["ondal_id"])


class CancelTest(G13Base):
    def test_waiting_cancel_frees_senior_and_logs_event(self):
        rid, v = self.selected()
        r = self.cancel(rid, v)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual((d["status"], d["cancel_reason"], d["version"], d["ondal_id"]),
                         ("canceled", "requester_canceled", v + 1, None))
        self.assertIn("canceled", d["times"])
        self.assertIn("canceled", self.events(rid))
        self.assertEqual(self.create(self.body()).status_code, 200)  # 활성 요청 슬롯이 비었다
        self.assert_error(self.cancel(rid, v + 1), 409, "STATE_CONFLICT")  # 이중 취소

    def test_cancel_unselected_and_validation(self):
        req = self.make_request()
        rid, v = req["id"], req["version"]
        self.assert_error(self.cancel(rid, v, reason="other"), 400, "VALIDATION_ERROR")
        self.assert_error(self.patch(rid, "/cancel", {"reason": "requester_canceled"}, "elder", ELDER1),
                          400, "VALIDATION_ERROR")
        self.assert_error(self.cancel(rid, v + 4), 409, "STATE_CONFLICT")
        self.assertEqual(self.cancel(rid, v).status_code, 200)

    def test_cancel_permissions_and_non_waiting_conflict(self):
        rid, v = self.selected()
        self.assert_error(self.cancel(rid, v, role="elder", phone=ELDER2), 403, "FORBIDDEN")
        self.assert_error(self.cancel(rid, v, role="ondal", phone=ONDAL3), 403, "FORBIDDEN")
        self.assert_error(self.client.patch(f"/api/requests/{rid}/cancel",
                                            json={"reason": "requester_canceled", "expected_version": v}),
                          401, "UNAUTHENTICATED")
        self.assertEqual(self.accept(rid, v).status_code, 200)
        self.assert_error(self.cancel(rid, v + 1), 409, "STATE_CONFLICT")  # accepted 이후는 노쇼 확인만
        self.assertEqual(self.db_one("SELECT status FROM help_requests WHERE id=?", rid)["status"], "accepted")

    def test_cancel_closes_open_recruitment_and_revokes_join_token(self):
        rid, v = self.selected()
        self.assertEqual(self.reject(rid, v).status_code, 200)  # 지정 해제 -> waiting·미지정
        t = "2026-12-18T08:00:00.000Z"
        self.db_exec("INSERT INTO recruitment_posts(id,request_id,status,created_at,expires_at) VALUES(?,?,?,?,?)",
                     "rp-1", rid, "open", t, "2026-12-19T08:00:00.000Z")
        self.db_exec("INSERT INTO visit_tokens(id,request_id,purpose,token_hash,created_at,expires_at) "
                     "VALUES(?,?,?,?,?,?)", "vt-1", rid, "join", "hash-join-1", t, "2026-12-25T08:00:00.000Z")
        self.assertEqual(self.cancel(rid, v + 1).status_code, 200)
        self.assertEqual(self.db_one("SELECT status FROM recruitment_posts WHERE id='rp-1'")["status"], "closed")
        self.assertIsNotNone(self.db_one("SELECT revoked_at FROM visit_tokens WHERE id='vt-1'")["revoked_at"])



class ReviewTest(G13Base):
    def review(self, rid, body, role="elder", phone=ELDER1):
        base = {"direction": "elder_to_ondal", "stars": 5, "skipped": False, "tags": ["kind"], "never_again": False}
        base.update(body)
        return self.post(rid, "/reviews", base, role=role, phone=phone)

    def test_elder_review_updates_rating_index_and_is_once(self):
        rid = self.done_request()
        before = self.ondal_row()
        r = self.review(rid, {"stars": 5})
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        after = self.ondal_row()
        self.assertEqual(d["review"], {"direction": "elder_to_ondal", "stars": 5, "skipped": False})
        self.assertEqual(after["rating_count"], before["rating_count"] + 1)
        expected_avg = (before["rating_avg"] * before["rating_count"] + 5) / (before["rating_count"] + 1)
        self.assertAlmostEqual(after["rating_avg"], expected_avg, places=6)
        self.assertAlmostEqual(after["ondal_index"], min(100.0, before["ondal_index"] + 5 - 3), places=6)
        self.assertAlmostEqual(d["ondal_index"], after["ondal_index"], places=6)
        self.assert_error(self.review(rid, {"stars": 4}), 409, "STATE_CONFLICT")  # 방향별 1회
        self.assertEqual(self.ondal_row()["rating_count"], before["rating_count"] + 1)

    def test_low_stars_lower_index_but_not_below_zero(self):
        rid = self.done_request()
        self.db_exec("UPDATE ondals SET ondal_index=1 WHERE id=?", ondal(3))
        r = self.review(rid, {"stars": 1})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(self.ondal_row()["ondal_index"], 0.0)

    def test_ondal_review_is_stored_only(self):
        rid = self.done_request()
        before = self.ondal_row()
        r = self.review(rid, {"direction": "ondal_to_elder", "stars": 4}, role="ondal", phone=ONDAL3)
        self.assertEqual(r.status_code, 200, r.text)
        after = self.ondal_row()
        self.assertEqual((after["rating_avg"], after["rating_count"], after["ondal_index"]),
                         (before["rating_avg"], before["rating_count"], before["ondal_index"]))
        self.assertEqual(self.db_one("SELECT count(*) AS n FROM reviews WHERE request_id=?", rid)["n"], 1)

    def test_skip_stores_null_stars_and_changes_nothing(self):
        rid = self.done_request()
        before = self.ondal_row()
        r = self.review(rid, {"stars": None, "skipped": True, "tags": []})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["data"]["review"], {"direction": "elder_to_ondal", "stars": None, "skipped": True})
        after = self.ondal_row()
        self.assertEqual((after["rating_count"], after["ondal_index"]), (before["rating_count"], before["ondal_index"]))

    def test_never_again_creates_block_in_same_transaction(self):
        rid = self.done_request()
        self.assertEqual(self.review(rid, {"stars": 2, "never_again": True}).status_code, 200)
        block = self.db_one("SELECT senior_id, ondal_id FROM blocks WHERE ondal_id=?", ondal(3))
        self.assertEqual((block["senior_id"], block["ondal_id"]), (senior(1), ondal(3)))

    def test_validation_400(self):
        rid = self.done_request()
        for bad in ({"stars": 0}, {"stars": 6}, {"stars": None}, {"stars": 3, "skipped": True},
                    {"stars": 2.5}, {"tags": ["rude"]}, {"tags": ["kind", "kind"]}, {"direction": "x"},
                    {"comment": "좋아요"}):
            self.assert_error(self.review(rid, bad), 400, "VALIDATION_ERROR")
        self.assertEqual(self.db_one("SELECT count(*) AS n FROM reviews WHERE request_id=?", rid)["n"], 0)

    def test_not_done_is_409_and_outsiders_are_403(self):
        rid, v = self.selected()
        self.assert_error(self.review(rid, {}), 409, "STATE_CONFLICT")  # done 아님
        done = self.done_request_other()
        self.assert_error(self.review(done, {}, role="elder", phone=ELDER2), 403, "FORBIDDEN")
        self.assert_error(self.review(done, {"direction": "ondal_to_elder"}, role="ondal", phone=ONDAL6), 403, "FORBIDDEN")
        self.assert_error(self.review(done, {"direction": "ondal_to_elder"}), 403, "FORBIDDEN")  # 방향이 관계와 다름
        self.assert_error(self.review(done, {}, role="guardian", phone=GUARDIAN1), 403, "FORBIDDEN")  # 대리 평가 금지
        self.assert_error(self.review(done, {}, role="center", phone=CENTER), 403, "FORBIDDEN")
        self.assert_error(self.client.post(f"/api/requests/{done}/reviews", json={}), 401, "UNAUTHENTICATED")
        self.assert_error(self.review(MISSING, {}), 404, "NOT_FOUND")

    def done_request_other(self):
        """어르신 4 요청을 온달 3이 완료한다(어르신 1 요청과 별개)."""
        rid, v = self.selected(senior_n=4)
        self.assertEqual(self.accept(rid, v).status_code, 200)
        self.assertEqual(self.to_status(rid, v + 1, "moving").status_code, 200)
        self.assertEqual(self.to_status(rid, v + 2, "arrived", place=NEAR).status_code, 200)
        r = self.patch(rid, "/checkout", {"condition": "normal", "expected_version": v + 3})
        self.assertEqual(r.status_code, 200, r.text)
        return rid



class ShareTest(G13Base):
    PUBLIC_KEYS = {"category", "scheduled_at", "status", "eta_at", "times", "ondal_display_name", "badges", "condition"}

    def issue(self, rid, role="elder", phone=ELDER1, body=None):
        return self.client.post(f"/api/requests/{rid}/share-token", json={} if body is None else body,
                                headers=self.hdr(role, phone))

    def token_of(self, r):
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["data"]["share_url"].rsplit("/", 1)[1]

    def view(self, token):
        return self.client.get(f"/api/share/{token}")  # 로그인 없음

    @staticmethod
    def hash(token):
        from backend.services.session import hash_token
        return hash_token(token)

    def test_issue_and_public_timeline_without_login(self):
        rid, v = self.selected()
        r = self.issue(rid)
        data = r.json()["data"]
        self.assertTrue(data["share_url"].startswith("/share/"))
        self.assertEqual(data["expires_in"], 604800)
        token = self.token_of(r)
        self.assertEqual(self.db_one("SELECT count(*) AS n FROM visit_tokens WHERE token_hash=?", token)["n"], 0)  # 원문 미저장
        view = self.view(token)
        self.assertEqual(view.status_code, 200, view.text)
        self.assertEqual(view.headers["referrer-policy"], "no-referrer")
        d = view.json()["data"]
        self.assertEqual(set(d), self.PUBLIC_KEYS)
        self.assertEqual((d["status"], d["ondal_display_name"], d["eta_at"], d["condition"]),
                         ("waiting", "샘○온달", None, None))
        self.assertIsInstance(d["badges"], list)
        self.assertEqual(self.accept(rid, v).status_code, 200)
        d = self.view(token).json()["data"]
        self.assertEqual((d["status"], d["eta_at"]), ("accepted", ETA))
        self.assertIn("accepted", d["times"])

    def test_public_view_hides_private_fields_and_shows_condition_only(self):
        rid, v = self.at_arrived()
        done = self.patch(rid, "/checkout", {"condition": "caution", "memo": "비밀메모", "expected_version": v})
        self.assertEqual(done.status_code, 200, done.text)
        view = self.view(self.token_of(self.issue(rid)))
        d = view.json()["data"]
        self.assertEqual((d["status"], d["condition"]), ("done", "caution"))
        for secret in ("비밀메모", ELDER1, ONDAL3, "시연길", "37.489", "memo", "address", "phone"):
            self.assertNotIn(secret, view.text)

    def test_multiple_tokens_stay_valid_and_distinct(self):
        rid, _ = self.selected()
        a, b = self.token_of(self.issue(rid)), self.token_of(self.issue(rid))
        self.assertNotEqual(a, b)
        self.assertEqual((self.view(a).status_code, self.view(b).status_code), (200, 200))

    def test_invalid_expired_revoked_and_wrong_purpose_tokens_are_404(self):
        rid, _ = self.selected()
        token = self.token_of(self.issue(rid))
        for bad in ("A" * 43, "short", "x" * 200, "not-a.token"):
            self.assert_error(self.view(bad), 404, "NOT_FOUND")
        self.db_exec("INSERT INTO visit_tokens(id,request_id,purpose,token_hash,created_at,expires_at) "
                     "VALUES(?,?,?,?,?,?)", "vt-join", rid, "join", self.hash("J" * 43), "2026-12-18T08:00:00.000Z",
                     "2026-12-25T08:00:00.000Z")
        self.assert_error(self.view("J" * 43), 404, "NOT_FOUND")  # 가입 토큰은 공유에 쓸 수 없다
        self.db_exec("UPDATE visit_tokens SET revoked_at='2026-12-18T08:00:01.000Z' WHERE token_hash=?",
                     self.hash(token))
        self.assert_error(self.view(token), 404, "NOT_FOUND")
        fresh = self.token_of(self.issue(rid))
        self.assertEqual(self.view(fresh).status_code, 200)
        self.t += timedelta(days=7)
        self.assert_error(self.view(fresh), 404, "NOT_FOUND")  # 7일 만료

    def test_view_applies_ten_minute_release(self):
        rid, v = self.selected()
        token = self.token_of(self.issue(rid))
        self.t += timedelta(minutes=10)
        d = self.view(token).json()["data"]
        self.assertEqual((d["status"], d["ondal_display_name"]), ("waiting", None))

    def test_only_request_managers_can_issue(self):
        rid, _ = self.selected()
        self.assert_error(self.issue(rid, "elder", ELDER2), 403, "FORBIDDEN")
        self.assert_error(self.issue(rid, "ondal", ONDAL3), 403, "FORBIDDEN")  # 지정 온달도 발급 불가
        self.assert_error(self.issue(rid, "guardian", GUARDIAN1), 403, "FORBIDDEN")  # 미승인 보호자
        self.assert_error(self.client.post(f"/api/requests/{rid}/share-token", json={}), 401, "UNAUTHENTICATED")
        self.assert_error(self.client.post(f"/api/requests/{rid}/share-token", json={},
                                           headers={"X-Visit-Token": "visit-token"}), 401, "UNAUTHENTICATED")
        self.assert_error(self.issue(MISSING), 404, "NOT_FOUND")
        self.assert_error(self.issue(rid, body={"extra": 1}), 400, "VALIDATION_ERROR")



class ProfileTest(G13Base):
    def get(self, ondal_id, role, phone):
        return self.client.get(f"/api/ondals/{ondal_id}/profile", headers=self.hdr(role, phone))

    def test_self_profile_is_full_without_phone(self):
        r = self.get(ondal(3), "ondal", ONDAL3)
        self.assertEqual(r.status_code, 200, r.text)
        d, row = r.json()["data"], self.ondal_row()
        self.assertEqual((d["id"], d["name"], d["active"], d["approval_status"]),
                         (ondal(3), "샘플온달03", True, "approved"))
        self.assertEqual((d["help_count"], d["rating_count"], d["ondal_index"]),
                         (row["help_count"], row["rating_count"], row["ondal_index"]))
        self.assertEqual(d["location"]["dong_code"], row["dong_code"])
        self.assertIn("category_experience", d)
        self.assertNotIn(ONDAL3, r.text)  # phone 비공개

    def test_matching_manager_gets_limited_card_only(self):
        self.selected()
        r = self.get(ondal(3), "elder", ELDER1)
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual(d["id"], ondal(3))
        for hidden in ("phone", "location", "user_id", "birth_year", "active"):
            self.assertNotIn(hidden, d)
        self.assertNotIn(ONDAL3, r.text)

    def test_permissions_and_errors(self):
        self.selected()
        self.assert_error(self.get(ondal(3), "elder", ELDER2), 403, "FORBIDDEN")  # 지정 관계 없는 어르신
        self.assert_error(self.get(ondal(3), "ondal", ONDAL6), 403, "FORBIDDEN")  # 다른 온달
        self.assert_error(self.client.get(f"/api/ondals/{ondal(3)}/profile"), 401, "UNAUTHENTICATED")
        self.assert_error(self.get(MISSING, "ondal", ONDAL3), 404, "NOT_FOUND")
        self.assert_error(self.get("not-a-uuid", "ondal", ONDAL3), 400, "VALIDATION_ERROR")



class AvailabilityTest(G13Base):
    SLOTS = [{"weekday": 0, "start_time": "09:00", "end_time": "12:00"},
             {"weekday": 0, "start_time": "13:00", "end_time": "18:00"}]

    def cond(self, **over):
        b = {"active": True, "dong_codes": ["demo-dong2"], "slots": self.SLOTS, "has_car": True,
             "wheelchair_capable": False}
        b.update(over)
        return b

    def put(self, ondal_id, body, role="ondal", phone=ONDAL3):
        return self.client.patch(f"/api/ondals/{ondal_id}/availability", json=body, headers=self.hdr(role, phone))

    def test_owner_replaces_conditions(self):
        r = self.put(ondal(3), self.cond(dong_codes=["demo-dong2", "demo-haengun"], has_car=False))
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual((d["slots"], d["conflicts"]), (self.SLOTS, []))
        self.assertEqual((d["ondal"]["has_car"], d["ondal"]["active"]), (False, True))
        row = self.ondal_row()
        self.assertEqual(json.loads(row["dong_codes_json"]), ["demo-dong2", "demo-haengun"])
        self.assertEqual(json.loads(row["availability_json"]), self.SLOTS)
        self.assertEqual((row["has_car"], row["wheelchair_capable"], row["active"]), (0, 0, 1))
        r = self.put(ondal(3), self.cond(active=False, slots=[]))  # 전체 슬롯 교체: 비어도 된다
        row = self.ondal_row()
        self.assertEqual((r.status_code, json.loads(row["availability_json"]), row["active"]), (200, [], 0))

    def test_other_ondal_and_roles_are_403(self):
        before = self.ondal_row()["availability_json"]
        self.assert_error(self.put(ondal(3), self.cond(), phone=ONDAL6), 403, "FORBIDDEN")
        self.assert_error(self.put(ondal(3), self.cond(), role="elder", phone=ELDER1), 403, "FORBIDDEN")
        self.assert_error(self.client.patch(f"/api/ondals/{ondal(3)}/availability", json=self.cond()),
                          401, "UNAUTHENTICATED")
        self.assert_error(self.put(MISSING, self.cond()), 404, "NOT_FOUND")
        self.assertEqual(self.ondal_row()["availability_json"], before)

    def test_invalid_availability_400(self):
        before = self.ondal_row()["availability_json"]

        def slot(s, e, w=0):
            return {"weekday": w, "start_time": s, "end_time": e}

        bad = ({"slots": [slot("12:00", "09:00")]}, {"slots": [slot("09:00", "09:00")]},
               {"slots": [slot("9:00", "12:00")]}, {"slots": [slot("09:00", "25:00")]},
               {"slots": [slot("09:00", "12:00", 7)]}, {"slots": [slot("09:00", "12:00", -1)]},
               {"slots": [slot("09:00", "12:00"), slot("11:00", "13:00")]},  # 겹침
               {"dong_codes": []}, {"dong_codes": ["nowhere"]}, {"dong_codes": ["demo-dong2", "demo-dong2"]})
        for over in bad:
            self.assert_error(self.put(ondal(3), self.cond(**over)), 400, "INVALID_AVAILABILITY")
        self.assert_error(self.put(ondal(3), {"active": True}), 400, "VALIDATION_ERROR")  # 필수 필드 누락
        self.assert_error(self.put(ondal(3), self.cond(extra=1)), 400, "VALIDATION_ERROR")
        self.assertEqual(self.ondal_row()["availability_json"], before)

    def test_active_request_conflict_is_409_and_unchanged(self):
        rid, v = self.selected()
        self.assertEqual(self.accept(rid, v).status_code, 200)  # 월 10:00~11:00, demo-dong2, 차량 불필요
        before = self.ondal_row()["availability_json"]
        other_day = [{"weekday": 1, "start_time": "09:00", "end_time": "18:00"}]
        for over, why in (({"active": False}, "inactive"), ({"dong_codes": ["demo-haengun"]}, "region"),
                          ({"slots": other_day}, "unavailable_time")):
            r = self.put(ondal(3), self.cond(**over))
            self.assert_error(r, 409, "ACTIVE_REQUEST_CONFLICT")
            conflict = r.json()["error"]["details"]["conflicts"][0]
            self.assertEqual(conflict["request_id"], rid)
            self.assertIn(why, conflict["reasons"])
        self.assertEqual(self.ondal_row()["availability_json"], before)
        self.assertEqual(self.put(ondal(3), self.cond()).status_code, 200)  # 진행 활동과 맞으면 통과



class SeniorRegisterTest(G13Base):
    LOC = {"dong_code": "demo-haengun", "address": "샘플동 시연길 11", "lat": 37.4815, "lng": 126.9565,
           "coordinate_source": "demo", "mode": "in_person"}
    EMERGENCY = {"name": "샘플가족", "phone": "01000000902", "relation": "자녀"}

    def reg_body(self, **over):
        b = {"name": "샘플어르신11", "birth_year": 1950, "phone": None, "location": dict(self.LOC),
             "emergency_contact": dict(self.EMERGENCY), "id_checked": True}
        b.update(over)
        return b

    def register(self, body=None, role="center", phone=CENTER):
        return self.client.post("/api/seniors", json=body or self.reg_body(), headers=self.hdr(role, phone))

    def test_center_registers_proxy_senior_with_pending_connection(self):
        r = self.register()
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        s = d["senior"]
        self.assertEqual((d["connection_status"], s["signup_path"], s["user_id"], s["name"]),
                         ("pending", "proxy", None, "샘플어르신11"))
        self.assertEqual(s["emergency_contact"]["phone"], "01000000902")
        row = self.db_one("SELECT registered_center_id, signup_path, user_id FROM seniors WHERE id=?", s["id"])
        self.assertEqual((row["registered_center_id"], row["signup_path"], row["user_id"]),
                         (self.db_one("SELECT id FROM centers")["id"], "proxy", None))
        fc = self.db_one("SELECT status, guardian_phone FROM family_connections WHERE senior_id=?", s["id"])
        self.assertEqual((fc["status"], fc["guardian_phone"]), ("pending", "01000000902"))  # 자동 승인 없음

    def test_phone_only_registration_has_no_connection(self):
        r = self.register(self.reg_body(phone="01099990001", emergency_contact=None))
        self.assertEqual(r.status_code, 200, r.text)
        d = r.json()["data"]
        self.assertEqual((d["connection_status"], d["senior"]["contact_phone"]), (None, "01099990001"))

    def test_validation_400(self):
        self.assert_error(self.register(self.reg_body(emergency_contact=None)), 400, "EMERGENCY_CONTACT_REQUIRED")
        self.assert_error(self.register(self.reg_body(id_checked=False)), 400, "VALIDATION_ERROR")
        for over in ({"name": ""}, {"birth_year": 1800}, {"phone": "010-1234"}, {"extra": 1},
                     {"emergency_contact": {"name": "가족", "phone": "123", "relation": "자녀"}}):
            self.assert_error(self.register(self.reg_body(**over)), 400, "VALIDATION_ERROR")
        self.assert_error(self.register(self.reg_body(location=dict(self.LOC, dong_code="nowhere"))),
                          400, "VALIDATION_ERROR")
        self.assertEqual(self.db_one("SELECT count(*) AS n FROM seniors WHERE signup_path='proxy'")["n"], 0)

    def test_non_center_is_403_and_unauthenticated_401(self):
        for role, phone in (("elder", ELDER1), ("ondal", ONDAL3), ("guardian", GUARDIAN1)):
            self.assert_error(self.register(role=role, phone=phone), 403, "FORBIDDEN")
        self.assert_error(self.client.post("/api/seniors", json=self.reg_body()), 401, "UNAUTHENTICATED")

    def test_duplicate_phone_is_409_and_reveals_id_only_to_same_center(self):
        first = self.register(self.reg_body(phone="01099990002"))
        senior_id = first.json()["data"]["senior"]["id"]
        r = self.register(self.reg_body(phone="01099990002", name="다른이름"))
        self.assert_error(r, 409, "DUPLICATE_SENIOR")
        self.assertEqual(r.json()["error"]["details"], {"senior_id": senior_id})
        other = self.register(self.reg_body(phone=ELDER1))  # 기존 계정 번호: 타인 정보 반환 금지
        self.assert_error(other, 409, "DUPLICATE_SENIOR")
        self.assertIsNone(other.json()["error"]["details"])
        self.assertNotIn("샘플어르신01", other.text)


if __name__ == "__main__":
    unittest.main()

