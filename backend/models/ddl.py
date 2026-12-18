"""16테이블 명시 DDL. docs/db_schema.md '전체 DDL'과 동일하게 유지한다."""

DDL_PART1 = """
CREATE TABLE users(
 id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('elder','ondal','guardian','center')),
 phone TEXT UNIQUE, name TEXT NOT NULL, consent_json TEXT NOT NULL DEFAULT '{}', consented_at TEXT,
 created_at TEXT NOT NULL, CHECK(phone IS NULL OR (length(phone)=11 AND phone NOT GLOB '*[^0-9]*'))
);
CREATE TABLE centers(id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id), name TEXT NOT NULL, dong_codes_json TEXT NOT NULL DEFAULT '[]');
CREATE TABLE seniors(
 id TEXT PRIMARY KEY,user_id TEXT UNIQUE REFERENCES users(id),name TEXT NOT NULL,birth_year INTEGER,
 contact_phone TEXT UNIQUE,disability INTEGER CHECK(disability IN(0,1) OR disability IS NULL),
 dong_code TEXT NOT NULL,address TEXT NOT NULL,lat REAL,lng REAL,coordinate_source TEXT NOT NULL DEFAULT 'unknown',
 emergency_json TEXT,signup_path TEXT NOT NULL CHECK(signup_path IN('direct','proxy','visit')),
 registered_center_id TEXT REFERENCES centers(id),join_helper_id TEXT,consented_at TEXT,created_at TEXT NOT NULL,
 CHECK(birth_year IS NULL OR birth_year BETWEEN 1900 AND 2100),
 CHECK((lat IS NULL AND lng IS NULL) OR (lat IS NOT NULL AND lng IS NOT NULL AND lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180)),
 FOREIGN KEY(join_helper_id) REFERENCES ondals(id)
);
CREATE TABLE ondals(
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL UNIQUE REFERENCES users(id),birth_year INTEGER NOT NULL,
 ondal_type TEXT NOT NULL CHECK(ondal_type IN('adult','university_student','teenager','active_senior')),
 skills_json TEXT NOT NULL DEFAULT '[]',dong_codes_json TEXT NOT NULL DEFAULT '[]',
 availability_json TEXT NOT NULL DEFAULT '[]',
 has_car INTEGER NOT NULL DEFAULT 0 CHECK(has_car IN(0,1)),wheelchair_capable INTEGER NOT NULL DEFAULT 0 CHECK(wheelchair_capable IN(0,1)),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)),approval_status TEXT NOT NULL DEFAULT 'pending' CHECK(approval_status IN('pending','approved','rejected')),
 guardian_consented_at TEXT,verification_level TEXT NOT NULL DEFAULT 'unverified',photo_url TEXT,intro TEXT NOT NULL DEFAULT '',
 lat REAL,lng REAL,dong_code TEXT NOT NULL,address TEXT NOT NULL DEFAULT '',coordinate_source TEXT NOT NULL DEFAULT 'unknown',
 ondal_index REAL NOT NULL DEFAULT 50 CHECK(ondal_index BETWEEN 0 AND 100),help_count INTEGER NOT NULL DEFAULT 0 CHECK(help_count>=0),
 rating_avg REAL NOT NULL DEFAULT 0 CHECK(rating_avg BETWEEN 0 AND 5),rating_count INTEGER NOT NULL DEFAULT 0 CHECK(rating_count>=0),
 CHECK((lat IS NULL AND lng IS NULL) OR (lat IS NOT NULL AND lng IS NOT NULL AND lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180))
);
CREATE TABLE auth_challenges(
 id TEXT PRIMARY KEY,phone TEXT NOT NULL,role TEXT,expires_at TEXT NOT NULL,failures INTEGER NOT NULL DEFAULT 0,
 verified_at TEXT,signup_ticket_hash TEXT UNIQUE,signup_expires_at TEXT,consumed_at TEXT,created_at TEXT NOT NULL
);
CREATE TABLE sessions(
 id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),token_hash TEXT NOT NULL UNIQUE,expires_at TEXT NOT NULL,revoked_at TEXT,created_at TEXT NOT NULL
);
CREATE TABLE family_connections(
 id TEXT PRIMARY KEY,guardian_user_id TEXT REFERENCES users(id),guardian_phone TEXT NOT NULL,senior_id TEXT NOT NULL REFERENCES seniors(id),relation TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN('pending','approved','rejected','expired','revoked')),
 expires_at TEXT NOT NULL,created_at TEXT NOT NULL,responded_at TEXT
);
CREATE UNIQUE INDEX family_open_unique ON family_connections(guardian_phone,senior_id) WHERE status IN('pending','approved');
CREATE TABLE ai_drafts(
 id TEXT PRIMARY KEY,senior_id TEXT NOT NULL REFERENCES seniors(id),created_by_user_id TEXT NOT NULL REFERENCES users(id),
 result_json TEXT,revision INTEGER NOT NULL DEFAULT 1,clarification_count INTEGER NOT NULL DEFAULT 0,
 model_mode TEXT NOT NULL CHECK(model_mode IN('pending','live','mock')),created_at TEXT NOT NULL,generated_at TEXT,expires_at TEXT NOT NULL
);
"""

DDL_PART2 = """
CREATE TABLE help_requests(
 id TEXT PRIMARY KEY,client_request_id TEXT UNIQUE,senior_id TEXT NOT NULL REFERENCES seniors(id),ondal_id TEXT REFERENCES ondals(id),
 created_by_user_id TEXT REFERENCES users(id),requested_by TEXT NOT NULL CHECK(requested_by IN('elder','guardian','center','applicant')),
 category TEXT NOT NULL CHECK(category IN('hospital','shopping','device','welfare_center','housework','companion','vehicle','first_visit')),
 scheduled_at TEXT NOT NULL,duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK(duration_minutes BETWEEN 30 AND 180),
 meeting_dong_code TEXT NOT NULL,meeting_address TEXT NOT NULL,meeting_lat REAL,meeting_lng REAL,meeting_coordinate_source TEXT NOT NULL DEFAULT 'unknown',
 meeting_mode TEXT NOT NULL DEFAULT 'in_person' CHECK(meeting_mode IN('in_person','remote','center_supervised')),
 need_car INTEGER NOT NULL CHECK(need_car IN(0,1)),need_wheelchair INTEGER NOT NULL CHECK(need_wheelchair IN(0,1)),notes TEXT NOT NULL DEFAULT '',
 extra_category TEXT CHECK(extra_category IN('hospital','shopping','device','welfare_center','housework','companion','vehicle') OR extra_category IS NULL),
 status TEXT NOT NULL DEFAULT 'waiting' CHECK(status IN('waiting','accepted','moving','arrived','done','canceled')),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),created_at TEXT NOT NULL,selected_at TEXT,eta_at TEXT,arrived_lat REAL,arrived_lng REAL,
 condition TEXT CHECK(condition IN('normal','caution','danger') OR condition IS NULL),memo TEXT NOT NULL DEFAULT '',cancel_reason TEXT,
 exclusions_json TEXT NOT NULL DEFAULT '[]',visit_applicant_json TEXT,draft_id TEXT REFERENCES ai_drafts(id),is_seed INTEGER NOT NULL DEFAULT 0 CHECK(is_seed IN(0,1)),
 CHECK((ondal_id IS NULL AND selected_at IS NULL) OR (ondal_id IS NOT NULL AND selected_at IS NOT NULL)),
 CHECK(status NOT IN('accepted','moving','arrived','done') OR (ondal_id IS NOT NULL AND eta_at IS NOT NULL)),
 CHECK(status!='done' OR condition IS NOT NULL),CHECK((requested_by='applicant') OR created_by_user_id IS NOT NULL)
);
CREATE UNIQUE INDEX request_one_active ON help_requests(senior_id) WHERE status IN('waiting','accepted','moving','arrived');
CREATE INDEX request_ondal_status ON help_requests(ondal_id,status,scheduled_at);
CREATE INDEX request_senior_history ON help_requests(senior_id,created_at DESC,id);
CREATE TABLE reviews(
 id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES help_requests(id),created_by_user_id TEXT NOT NULL REFERENCES users(id),
 direction TEXT NOT NULL CHECK(direction IN('elder_to_ondal','ondal_to_elder')),stars INTEGER,skipped INTEGER NOT NULL DEFAULT 0 CHECK(skipped IN(0,1)),
 tags_json TEXT NOT NULL DEFAULT '[]',created_at TEXT NOT NULL,UNIQUE(request_id,direction),
 CHECK((skipped=1 AND stars IS NULL) OR (skipped=0 AND stars BETWEEN 1 AND 5 AND stars IS NOT NULL))
);
CREATE TABLE blocks(
 id TEXT PRIMARY KEY,senior_id TEXT NOT NULL REFERENCES seniors(id),ondal_id TEXT NOT NULL REFERENCES ondals(id),
 set_by_user_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,UNIQUE(senior_id,ondal_id,set_by_user_id)
);
CREATE INDEX blocks_pair ON blocks(senior_id,ondal_id);
CREATE TABLE visit_tokens(
 id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES help_requests(id),purpose TEXT NOT NULL CHECK(purpose IN('manage','join','share')),
 token_hash TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL,expires_at TEXT NOT NULL,consumed_at TEXT,revoked_at TEXT
);
CREATE INDEX token_request_purpose ON visit_tokens(request_id,purpose);
CREATE TABLE recruitment_posts(
 id TEXT PRIMARY KEY,request_id TEXT NOT NULL REFERENCES help_requests(id),status TEXT NOT NULL DEFAULT 'open' CHECK(status IN('open','closed','expired')),
 created_at TEXT NOT NULL,expires_at TEXT NOT NULL,closed_at TEXT
);
CREATE UNIQUE INDEX recruitment_one_open ON recruitment_posts(request_id) WHERE status='open';
CREATE TABLE recruitment_applications(
 id TEXT PRIMARY KEY,recruitment_id TEXT NOT NULL REFERENCES recruitment_posts(id),ondal_id TEXT NOT NULL REFERENCES ondals(id),
 status TEXT NOT NULL CHECK(status IN('applied','withdrawn','selected','closed')),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(recruitment_id,ondal_id)
);
CREATE TABLE event_logs(
 id TEXT PRIMARY KEY,request_id TEXT REFERENCES help_requests(id),draft_id TEXT REFERENCES ai_drafts(id),actor_user_id TEXT REFERENCES users(id),
 event_type TEXT NOT NULL CHECK(event_type IN('recording_started','draft_generated','request_confirmed','recommended','selected','accepted','moving','arrived','done','canceled')),
 client_event_id TEXT UNIQUE,observed_at TEXT,server_at TEXT NOT NULL,is_seed INTEGER NOT NULL DEFAULT 0 CHECK(is_seed IN(0,1)),metadata_json TEXT NOT NULL DEFAULT '{}',
 CHECK(request_id IS NOT NULL OR draft_id IS NOT NULL)
);
CREATE UNIQUE INDEX event_server_once ON event_logs(request_id,event_type) WHERE request_id IS NOT NULL AND event_type IN('request_confirmed','recommended','accepted','moving','arrived','done','canceled');
CREATE UNIQUE INDEX draft_event_once ON event_logs(draft_id,event_type) WHERE draft_id IS NOT NULL AND event_type IN('recording_started','draft_generated');
CREATE INDEX event_metric ON event_logs(is_seed,event_type,server_at);
CREATE TABLE public_dong_stats(
 dong_code TEXT PRIMARY KEY,name TEXT NOT NULL,households INTEGER NOT NULL CHECK(households>=0),year INTEGER NOT NULL,dataset_version TEXT NOT NULL,
 data_source TEXT NOT NULL CHECK(data_source IN('public','csv','demo')),lat REAL,lng REAL,facilities_json TEXT NOT NULL DEFAULT '[]'
);
"""

DDL = DDL_PART1 + DDL_PART2

