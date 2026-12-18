"""G0-1: DDL/제약/시드 검증. 임시 SQLite만 사용한다 (실행: python -m unittest backend.tests.test_g0_db)."""
import sqlite3
import tempfile
import unittest
from pathlib import Path

from backend.models.db import SCHEMA_VERSION, TABLES, SchemaError, connect, init_db, init_schema
from backend.models.seed import SeedError, seed_database

NOW = "2026-12-18T08:00:00.000Z"
ETA = "2026-12-18T09:00:00.000Z"


def count(conn, sql, *args):
    return conn.execute(sql, args).fetchone()[0]


class DbTestBase(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.path = Path(self._tmp.name) / "t.db"
        self.conn = init_db(self.path)

    def tearDown(self):
        self.conn.close()
        self._tmp.cleanup()


class SchemaTest(DbTestBase):
    def test_pragmas_tables_and_version(self):
        self.assertEqual(self.conn.execute("PRAGMA foreign_keys").fetchone()[0], 1)
        self.assertEqual(self.conn.execute("PRAGMA busy_timeout").fetchone()[0], 5000)
        self.assertEqual(self.conn.execute("PRAGMA user_version").fetchone()[0], SCHEMA_VERSION)
        names = {r[0] for r in self.conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
        self.assertEqual(names, set(TABLES))
        self.assertEqual(len(TABLES), 16)

    def test_init_is_idempotent_and_never_wipes(self):
        self.conn.execute("INSERT INTO users(id,role,name,created_at) VALUES('u1','elder','x',?)", (NOW,))
        self.assertFalse(init_schema(self.conn))
        self.assertEqual(count(self.conn, "SELECT count(*) FROM users"), 1)

    def test_refuses_unknown_existing_db(self):
        other = sqlite3.connect(":memory:", isolation_level=None)
        other.execute("CREATE TABLE legacy(a)")
        with self.assertRaises(SchemaError):
            init_schema(other)

    def test_default_path_is_data_ondal_db(self):
        from backend.models.db import DEFAULT_DB_PATH
        self.assertEqual(DEFAULT_DB_PATH.parts[-2:], ("data", "ondal.db"))
        self.assertIsNotNone(connect(":memory:"))


class ConstraintTest(DbTestBase):
    def setUp(self):
        super().setUp()
        c = self.conn
        c.execute("INSERT INTO users(id,role,name,created_at) VALUES('ue','elder','e',?)", (NOW,))
        c.execute("INSERT INTO users(id,role,name,created_at) VALUES('uo','ondal','o',?)", (NOW,))
        c.execute("INSERT INTO seniors(id,user_id,name,dong_code,address,signup_path,created_at) VALUES('s1','ue','e','d','a','direct',?)", (NOW,))
        c.execute("INSERT INTO ondals(id,user_id,birth_year,ondal_type,dong_code) VALUES('o1','uo',1990,'adult','d')")

    def add_request(self, rid, status, ondal="o1", eta=ETA, condition=None):
        self.conn.execute(
            "INSERT INTO help_requests(id,senior_id,ondal_id,created_by_user_id,requested_by,category,scheduled_at,"
            "meeting_dong_code,meeting_address,need_car,need_wheelchair,status,created_at,selected_at,eta_at,condition) "
            "VALUES(?,'s1',?,'ue','elder','hospital',?,'d','a',0,0,?,?,?,?,?)",
            (rid, ondal, ETA, status, NOW, NOW if ondal else None, eta, condition))

    def test_accepted_without_eta_rejected(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.add_request("r1", "accepted", eta=None)
        self.add_request("r2", "accepted")  # ETA가 있으면 통과

    def test_done_requires_condition(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.add_request("r1", "done")

    def test_duplicate_active_request_rejected(self):
        self.add_request("r1", "waiting", ondal=None, eta=None)
        with self.assertRaises(sqlite3.IntegrityError):
            self.add_request("r2", "waiting", ondal=None, eta=None)

    def test_new_request_allowed_after_terminal_state(self):
        self.add_request("r1", "canceled", ondal=None, eta=None)
        self.add_request("r2", "waiting", ondal=None, eta=None)

    def test_event_status_once_per_request(self):
        self.add_request("r1", "waiting", ondal=None, eta=None)
        sql = "INSERT INTO event_logs(id,request_id,event_type,server_at) VALUES(?,'r1','request_confirmed',?)"
        self.conn.execute(sql, ("e1", NOW))
        with self.assertRaises(sqlite3.IntegrityError):
            self.conn.execute(sql, ("e2", NOW))

    def test_foreign_keys_enforced(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.add_request("r1", "waiting", ondal="missing", eta=None)


class SeedTest(DbTestBase):
    def test_seed_counts_and_integrity(self):
        c = self.conn
        self.assertTrue(seed_database(c))
        self.assertEqual(count(c, "SELECT count(*) FROM seniors"), 10)
        self.assertEqual(count(c, "SELECT count(*) FROM ondals"), 20)
        self.assertEqual(count(c, "SELECT count(*) FROM users WHERE role='guardian'"), 2)
        self.assertEqual(count(c, "SELECT count(*) FROM centers"), 1)
        self.assertEqual(count(c, "SELECT count(*) FROM users"), 33)
        self.assertGreaterEqual(count(c, "SELECT count(*) FROM public_dong_stats"), 1)
        self.assertEqual(count(c, "SELECT count(*) FROM help_requests WHERE is_seed=1"), 200)
        self.assertEqual(count(c, "SELECT count(*) FROM help_requests WHERE status='done'"), 160)
        self.assertEqual(count(c, "SELECT count(*) FROM help_requests WHERE status='canceled'"), 40)
        self.assertEqual(count(c, "SELECT count(*) FROM help_requests WHERE status='done' AND eta_at IS NULL"), 0)
        self.assertEqual(c.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_seed_events_consistent(self):
        c = self.conn
        seed_database(c)
        self.assertEqual(count(c, "SELECT count(*) FROM event_logs WHERE is_seed=0"), 0)
        self.assertEqual(count(c, "SELECT count(*) FROM event_logs WHERE event_type='done'"), 160)
        self.assertEqual(count(c, "SELECT count(*) FROM event_logs WHERE event_type='canceled'"), 40)
        self.assertEqual(count(c, "SELECT count(*) FROM event_logs WHERE event_type='request_confirmed'"), 200)
        # 수락 이벤트는 ETA를 가진 요청에만, ETA보다 이전
        self.assertEqual(count(c, "SELECT count(*) FROM event_logs e JOIN help_requests r ON r.id=e.request_id "
                                  "WHERE e.event_type='accepted' AND (r.eta_at IS NULL OR e.server_at>=r.eta_at)"), 0)
        # 노쇼 취소 이벤트는 ETA+30분 시점
        self.assertEqual(count(c, "SELECT count(*) FROM help_requests r JOIN event_logs e ON e.request_id=r.id AND e.event_type='canceled' "
                                  "WHERE r.cancel_reason='no_show' AND e.server_at<>strftime('%Y-%m-%dT%H:%M:%S.000Z', r.eta_at, '+30 minutes')"), 0)
        # 시드 요청에는 청소년 온달을 배정하지 않는다
        self.assertEqual(count(c, "SELECT count(*) FROM help_requests r JOIN ondals o ON o.id=r.ondal_id WHERE o.ondal_type='teenager'"), 0)

    def test_seed_twice_no_duplicates(self):
        c = self.conn
        self.assertTrue(seed_database(c))
        before = {t: count(c, f"SELECT count(*) FROM {t}") for t in TABLES}
        self.assertFalse(seed_database(c))
        self.assertEqual(before, {t: count(c, f"SELECT count(*) FROM {t}") for t in TABLES})

    def test_seed_ids_are_stable_across_databases(self):
        other = init_db(Path(self._tmp.name) / "other.db")
        try:
            seed_database(self.conn)
            seed_database(other)
            q = "SELECT group_concat(id) FROM (SELECT id FROM help_requests ORDER BY id)"
            self.assertEqual(self.conn.execute(q).fetchone()[0], other.execute(q).fetchone()[0])
        finally:
            other.close()

    def test_partial_seed_is_not_auto_repaired(self):
        seed_database(self.conn)
        self.conn.execute("DELETE FROM event_logs WHERE id=(SELECT id FROM event_logs LIMIT 1)")
        with self.assertRaises(SeedError):
            seed_database(self.conn)
        self.assertEqual(count(self.conn, "SELECT count(*) FROM help_requests"), 200)  # 아무것도 지우지 않음


if __name__ == "__main__":
    unittest.main()

