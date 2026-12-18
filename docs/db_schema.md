# SQLite DB 설계 — 16시간 구현판

최종 16테이블이다. 기존21테이블의 기능을 삭제하지 않고 아래 5개 저장 단위를 합쳤다. SQLite·FastAPI·모노레포를 유지한다. Python sqlite3 한 종류와 짧은 transaction을 기본으로 하고 추가 ORM·migration 프레임워크·Redis·작업 큐를 도입하지 않는다. 실제 DB/서비스 코드는 아직 작성하지 않았다.

| 이전 테이블 | 최종 저장 위치 | 단순해지는 이유 / 보완 검증 |
|---|---|---|
|schema_meta|PRAGMA user_version|스키마 버전 하나에 테이블 불필요. seed는 고정 UUID 존재 확인+전체 transaction |
|availability_slots|ondals.availability_json|온달당 주간 슬롯이 작고 전체 교체 API이므로 별도 CRUD/조인 불필요. 서버에서 시간형식·요일·겹침·포함관계 검사 |
|request_events|event_logs|상태 시각과 KPI를 두 이벤트 원장에 중복 기록하지 않음. 아래 상태 매핑으로 times DTO 생성 |
|request_exclusions|help_requests.exclusions_json|한 요청 안의 짧은 후보 제외 목록. 상태/version transaction으로만 수정. ID 존재·중복·reason은 서버 검증 |
|public_facilities|public_dong_stats.facilities_json|읽기 전용 소량 동별 데이터. API에서는 기존 facilities 배열로 펼쳐 반환. 좌표·시설ID·출처를 적재 때 검증 |

JSON TEXT로 합친 필드에는 SQL FK/행별 CHECK가 적용되지 않는다. 이를 숨기지 않고 C가 전용 Python 검증 함수로 확인한다. users/세션/가족 승인/평가/차단/목적 토큰/역공고 지원처럼 권한·유일성이 필요한 관계는 테이블로 유지했다. 테이블 수를 맞추려고 6개로 되돌리면 최종 가입·보호자 승인·역공고 범위를 잃으므로 그렇게 하지 않는다.

## 전체 DDL (문서용)

연결마다 foreign_keys=ON, busy_timeout=5000. 기본 파일 data/ondal.db. UUID TEXT, DB 시간은 고정폭 UTC, API 시간은 +09:00. 아래는 검증 가능한 설계이고 프로젝트 DB를 생성하지 않는다.

```sql

PRAGMA foreign_keys = ON;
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
```

## 상태 원장과 JSON 규칙

- Request.times.waiting=event_logs.request_confirmed, 나머지 accepted/moving/arrived/done/canceled는 같은 이름의 event_type.server_at. request_id로 조회해 조립한다. selected는 상태가 아니며 waiting 시각을 덮지 않는다.
- 상태 UPDATE, version 증가, event_logs INSERT, 공고 마감·활동수 증가는 한 BEGIN IMMEDIATE transaction. 요청당 상태 이벤트 UNIQUE 인덱스로 이중 완료/수락을 막고 rowcount도 확인한다.
- 수락은 waiting+지정온달+expected_version+미래 eta_at을 같이 검증한다. accepted 이상에서 ETA null인 행은 DB CHECK도 거절한다. 출발은 기존 ETA를 사용하며 이동 중 새 미래 ETA로 수정할 수 있다.
- availability_json=[{weekday:0,start_time:"09:00",end_time:"18:00"}], 자정 통과는 두 슬롯, 시간 겹침400. 기간 전체가 슬롯에 포함되어야 매칭한다.
- exclusions_json=[{ondal_id,reason:"declined"|"timeout"|"blocked",at}], 동일 온달 중복 없음. 읽고 변경한 뒤 조건부 version UPDATE에 같이 넣는다. clear는 요청 제외만 지우고 blocks는 유지한다.
- facilities_json=[{id,name,lat,lng,data_source,dataset_version}]. JSON/CSV 적재 실패는 내장 demo 목록으로 폴백하고 출처를 공개한다. UI에는 지도/시설 기능을 남긴다.
- 처음 recording_started 이벤트는 같은 transaction에서 pending ai_draft를 예약한다. ready 결과에만 draft_generated를 기록하며 최종 확정 전 보완은 같은 draft 이벤트를 갱신한다. draft/result 저장을 없애 LLM을 중복 호출하지 않는다.

## 권한·관계 무결성

users↔역할 프로필 ID는 별개. 센터/현장가입 전 senior.user_id는null. 본인/승인된family_connections/registered_center_id/지정온달/목적 토큰을 서버가 검사한다. 가입경로·동의·차단·청소년 제한은 공통 규격 그대로다. phone 빈문자는null, users/seniors의 교차 번호 중복은 가입 transaction에서 검사한다. JSON 타입·UUID·현재연도 생년·주소·좌표쌍·동의는 서버에서도 검증한다.

## 시드와 KPI

어르신10명·온달20명·과거요청200건(done160/canceled40), 보호자2·센터1. 전부 가명/시연번호, 고정 UUID5로 중복 방지. 과거 요청의 수락/ETA/상태 이벤트도 정합하게 만들고 is_seed=1을 event_logs에 같이 기록한다. KPI는 is_seed=false만. 200건을 실제 시연 측정으로 설명하지 않는다.

데이터 적재는 완전한 한 transaction. PRAGMA user_version=1은 스키마 버전이며 시드 완료 자체와 혼동하지 않는다. 고정 seed 식별자가 이미 있고 예상 건수가 맞으면 삽입하지 않는다. 부분 적재 발견 시 운영 데이터를 자동 삭제하지 말고 로컬 관리자 reset 안내. reset은 demo+로컬센터+confirm, 세션 폐기 후 시드 복원.

KPI: recording_started→draft_generated, request_confirmed→recommended/accepted, done/(done+canceled). 단위ms, 표본0은null. request_id/draft_id와관할센터로조회하며 클라이언트시계오차±5분·음수표본은제외한다. 시설/인구/요청은동코드로결합하고과거고정집계와현재이력을중복합산하지않는다.

## 구현 단계

G0에 SQLite 연결·명시 DDL·seed/세션, G1에 요청/AI/상태event, G2에 가입/가족/방문, G3에 조건·차단·역공고, G4에 집계를 연결한다. 전체 DDL은 하나로 관리하되 첫날부터 16개 테이블의 모든 API를 동시에 구현하지 않는다. 테스트는 :memory: 또는 임시 DB에서만 한다.
