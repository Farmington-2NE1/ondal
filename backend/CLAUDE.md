# 백엔드 C 지침 — 단계별 구현

준비 단계는 문서만 작성한다. 대회 시작·팀장 승인 후 루트→team_tasks→common_spec→자기 단계 api_spec→db_schema를 읽는다. 기존 대화의 독립 C파트 최종본(P0 14/P1 7/P2 4)을 찾았고 차이는integration_review에 정리했다. 원본6테이블만 구현하면 최종 가입/가족/역공고 범위를 충족하지 못한다.

SQLite·FastAPI·로컬모노레포를 유지한다. 최종16테이블/53API. sqlite3+단일DB파일+명시DDL을기본으로 하고 추가ORM/비동기잡/Redis는 도입하지 않는다. routes=HTTP/권한/오류,services=상태/매칭/토큰/집계,models=DB,schemas=DTO,backend/ai=D소유. C가원본프론트나D의provider모듈을무단수정하지않는다.

## 작업 순서

G0 health/meta/login/me·실제DB→G1 요청/추천/지정/수락ETA/활동완료·AI HTTP→G2 가입/가족/방문→G3 공고/노쇼/차단/일정→G4 평가/KPI/공공조회. 1시간안실제HTTP,2.5시간버튼요청/지정,4시간활동완료를목표로A/B와작게연결한다. 첫통합을마지막까지미루지않는다.

세션/프로필ID/승인보호자/등록센터/지정온달/목적토큰을서버에서검사한다. body의actor를믿지않는다. accepted변경에는미래eta_at필수,상태와같은transaction에저장. moving은기존ETA사용,수정은accepted/moving의ETA API. ETA없는accepted는DDL CHECK도거절한다. 노쇼는ETA+30분신청자확인취소만,자동취소없음.

상태UPDATE+version+event_logs+활동횟수/평가/공고변경은짧은BEGIN IMMEDIATE. event_logs하나로타임라인/KPI생성. availability_json/exclusions_json/facilities_json은서버에서형식/참조/중복을검증하고한소유자단위로갱신. 공통소유검사/조건필터/DTO를재사용하되53개별서비스클래스를만들지않는다.

시드10/20/200·가명·seed제외KPI. schema_meta대신PRAGMA user_version,시드고정ID·건수확인후중복삽입방지. 일반기동에서작업DB자동초기화금지,reset은로컬demo센터+confirm·세션폐기. 독립명세의무인reset/무로그인역할전환을인증우회로옮기지않는다.

LLM HTTP라우트/권한/DB는C,backend/ai parse_request/clarify_request는D. 고정12필드·지원불가/누락검사·10초503. STT/TTS는브라우저이므로서버음성업로드/오디오API없음. 키는백엔드만,실제개인정보/토큰/음성원문로그금지.

검증은임시SQLite/TestClient. FK·활성중복·좌표쌍·ETA누락수락·이중수락/완료·미승인조회·토큰재사용·차단/일정·노쇼경계·0표본을우선한다. JSON합침으로없어진FK는서비스테스트로보완한다. 새서비스테스트를아직실행하지않았으므로문서검사를통합성공으로보고하지않는다. Git이력/commit/push/merge/rebase/reset금지.
