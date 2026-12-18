"""G1 테스트 공통 베이스. unittest + FastAPI TestClient + 임시 SQLite, 시계는 2026-12-18 17:00 KST(=08:00Z)로 고정.

요청 시각은 2026-12-21(월) 10:00 KST. 시드: 어르신01/04/07/10=dong2, 02/05/08=dong3, 03/06/09=haengun.
dong2 평일 09~18시 가능 성인 온달: 03,06,12,15,18(차량 보유), 청소년 09는 in_person이라 제외된다.
"""
import tempfile
import unittest
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

from fastapi.testclient import TestClient

from backend.config import Settings
from backend.main import create_app
from backend.models.db import connect, init_db
from backend.models.seed import seed_database
from backend.models.seed_data import sid
from backend.services import clock

ELDER1, ELDER2, ELDER3 = "01000000001", "01000000002", "01000000003"
GUARDIAN1, GUARDIAN2, CENTER, ONDAL1 = "01000000901", "01000000902", "01000000801", "01000000101"
MON10 = "2026-12-21T10:00:00+09:00"
DONG2 = {"dong_code": "demo-dong2", "address": "샘플2동 시연길 1", "lat": 37.489, "lng": 126.965,
         "coordinate_source": "demo", "mode": "in_person"}


def ondal(n):
    return sid("ondal", n)


def senior(n):
    return sid("senior", n)


class G1Base(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.db = Path(self._tmp.name) / "g1.db"
        conn = init_db(self.db)
        seed_database(conn)
        conn.close()
        self.t = datetime(2026, 12, 18, 8, 0, tzinfo=timezone.utc)
        patcher = mock.patch.object(clock, "now", side_effect=lambda: self.t)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.client = TestClient(create_app(Settings(app_env="demo", db_path=self.db)))
        self.addCleanup(self.client.close)
        self.addCleanup(self._tmp.cleanup)
        self.tokens: dict[str, str] = {}

    def token(self, role, phone):
        if phone not in self.tokens:
            # 로그인은 시계를 건드리지 않는다: 시각을 잠시 옮겨 로그인한 뒤 원래 시각으로 되돌린다(번호당 1회만 로그인).
            saved = self.t
            cid = self.client.post("/api/auth/code", json={"phone": phone}).json()["data"]["challenge_id"]
            r = self.client.post("/api/auth/login", json={"role": role, "phone": phone, "code": "0000", "challenge_id": cid})
            self.assertEqual(r.status_code, 200, r.text)
            self.tokens[phone] = r.json()["data"]["access_token"]
            self.t = saved
        return self.tokens[phone]

    def hdr(self, role, phone):
        return {"Authorization": f"Bearer {self.token(role, phone)}"}

    def db_exec(self, sql, *args):
        conn = connect(self.db)
        try:
            conn.execute(sql, args)
        finally:
            conn.close()

    def db_one(self, sql, *args):
        conn = connect(self.db)
        try:
            return conn.execute(sql, args).fetchone()
        finally:
            conn.close()

    def body(self, senior_n=1, requested_by="elder", **over):
        b = {"client_request_id": str(uuid.uuid4()), "senior_id": senior(senior_n), "requested_by": requested_by,
             "draft_id": None, "category": "hospital", "scheduled_at": MON10, "duration_minutes": 60,
             "meeting": dict(DONG2), "need_car": False, "need_wheelchair": False, "notes": "천천히 동행해 주세요.",
             "extra_category": None}
        b.update(over)
        return b

    def create(self, body=None, role="elder", phone=ELDER1):
        return self.client.post("/api/requests", json=body or self.body(), headers=self.hdr(role, phone))

    def make_request(self, **over):
        r = self.create(self.body(**over))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["data"]["request"]

    def recs(self, request_id, role="elder", phone=ELDER1):
        return self.client.get(f"/api/requests/{request_id}/recommendations", headers=self.hdr(role, phone))

    def rec_ids(self, request_id):
        r = self.recs(request_id)
        self.assertEqual(r.status_code, 200, r.text)
        return [x["ondal"]["id"] for x in r.json()["data"]]

    def select(self, request_id, ondal_id, version=1, phone=ELDER1, role="elder", **over):
        b = {"ondal_id": ondal_id, "source": "recommendation", "expected_version": version}
        b.update(over)
        return self.client.post(f"/api/requests/{request_id}/select", json=b, headers=self.hdr(role, phone))

    def assert_error(self, r, status, code):
        self.assertEqual(r.status_code, status, r.text)
        self.assertEqual(r.json()["error"]["code"], code, r.text)
        self.assertNotIn("data", r.json())
