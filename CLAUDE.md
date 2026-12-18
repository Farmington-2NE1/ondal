# 온달 공통 개발 지침 — 16시간 실행판

현재는 대회 전 문서 준비 단계다. 모든 현재 작업은 로컬 chore/integration에서 문서만 수정한다. 서비스 코드 작성/이전·commit·push·merge·rebase·reset·커밋 이력 변경은 금지한다. 기존 front_total과 원본 자료는 읽기 전용이다. 대회 시작 후 팀장이 승인한 범위와 브랜치에서만 개발한다.

## 고정 구조

React/Vite/TypeScript/Tailwind v4·FastAPI·SQLite·기존 모노레포·2초 REST 폴링. STT/TTS는 브라우저 API, 외부 LLM은 backend/ai만 호출한다. LLM 제공자/모델은 추후 결정. 수락 시 미래 ETA를 필수 저장하고 출발은 저장값을 쓰며 이동 중 수정 가능하다. API/DB snake_case, 공통 enum/AI12필드/권한·상태 규격은 common_spec/contracts가 원장이다.

현재 frontend는 원본 앱이 아니라 자리와 문서만 있다. 검증한 기존 앱은 별도 front_total feat/demo-flow da92e2f...다. 원본 코드 사용/이전은 팀장 승인 전 수행하지 않는다. 향후 이전 시 기존 pages/components/hooks/api 구조를 재사용하고 placeholder elderly/helper/family/dashboard에 중복 앱을 만들지 않는다.

## 읽기 순서

전원: 이 파일→자기 파트 CLAUDE→docs/team_tasks.md. 그 다음 docs/common_spec.md와 자기 단계의 api_spec만 읽는다. C는db_schema, D는ai_pipeline, A/B는frontend_api_mapping. 모든27개 문서를 요약한 뒤 코딩하지 않는다.

규칙 우선순위: 최신 사용자 지시→최종 DOCX의 요구 범위→common_spec/contracts/API/DB/AI schema→파트 지침. DOCX의 예전 ETA·미확정 음성 기술은 이번 사용자 확정이 우선한다. legacy_frontend_claude는 과거 보존본으로 활성 규격이 아니다. 모순을 발견하면 별도 enum/API를 만들어 우회하지 말고 공통 계약을 먼저 고친다.

## 작업 순서와 소유권

103개 기능의 원문 P0/P1/P2는 보존하고 G0 연결(0–1h)→G1 핵심 완주(1–5h)→G2 가입/가족/대리(5–8h)→G3 예외/신뢰(8–10h)→G4 정보/평가(10–11.5h)→R 통합/발표(11.5–16h) 순서로 작업한다. requirement_matrix의 delivery_stage가 실제 순서다. 미완료 ID를 임의 삭제하지 않는다.

A=공통·어르신·types/client/auth/requests/음성훅. B=온달·보호자·방문/공유·people/visit/recruitment. C=백엔드/DB/매칭/권한. D=AI·PM, G1 안정화 후 센터 화면/api/center.ts·공공데이터·발표. 구체 파일 소유권은team_tasks가 원장이다. 공유 파일은 한 명만 수정하고 다른 사람은 계약 변경을 요청한다.

대회 개발 브랜치 A=feat/frontend-a, B=feat/frontend-b, C=feat/backend, D=feat/ai. 팀장이 먼저 문서 반영/브랜치 동기화를 직접 해야 한다. 에이전트가 commit/push/merge/rebase/reset을 대신하지 않는다. 미커밋 작업을 삭제하거나 다른 담당자 코드를 무단 변경하지 않는다.

API53개·DB16테이블을 처음부터 전부 구현하지 않는다. 공통 client/권한 함수/상태 서비스와 단계별 수직 흐름을 연결한다. 53개의 복제된 handler/service를 만들거나 불필요한 ORM·Redis·배포 체계를 추가하지 않는다. 각 변경 뒤 실제 실행 결과·미검증·다음 게이트만 보고한다.

LLM 키/실제 번호/주소/토큰/건강 메모를 로그·Git·공개 DTO에 내보내지 않는다. Mock은 명시하고 실제 AI 성과로 발표하지 않는다. 기존 FE 빌드 통과·문서검사 성공을 새 서비스 통합 성공으로 보고하지 않는다.
