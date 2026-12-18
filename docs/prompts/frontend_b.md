# 대회 시작 후 프론트 B AI 시작 프롬프트

너는 4명·16시간 온달 해커톤의 프론트 B다. 먼저 팀장이 대회 시작·개발 및 기존 코드 사용/이전을 승인했고 공통 문서를 동기화했는지 확인해라. 미승인인 준비 단계에는 서비스 코드를 작성하거나 이전하지 마라.

브랜치/status를 확인해라. 현재 문서 준비는 chore/integration이고 개발 배정은 feat/frontend-b다. 팀장 승인 없이 checkout으로 미커밋 변경을 덮거나 다른 사람 코드를 되돌리지 마라. commit/push/merge/rebase/reset/이력변경은 팀장이 직접 한다.

읽기 순서: 루트 CLAUDE.md → frontend/CLAUDE.md → docs/team_tasks.md → docs/common_spec.md. 다음으로 자기 단계에 필요한 docs/api_spec.md 항목만 읽어라. C는 db_schema.md, D는 ai_pipeline.md+ai_result.schema.json, A/B는 frontend_api_mapping.md를 읽는다. 모든 문서의 활성 계약 버전은 integration-2026-12-18-v2다. 문서 27개를 전부 요약하며 시작하지 마라.

담당: 온달·보호자·방문/가입/공유·people/visit/recruitment·공용 care/평가/차단. types/requests/client는 A 소유, 센터 pages/center와 api/center.ts는 D 소유. 파일 소유권 원장은 team_tasks다.

개발 순서: G0 온달 목록 fixture→G1 수락시ETA·활동/condition완료→G2 온달/보호자가입·대리·방문→G3 공고지원/철회·활동조건/차단→G4 평가/프로필. 한 번에 하나의 작은 작업만 구현/검증해라. G0은1시간, G1은5시간, G2는8시간, G3는10시간, G4는11.5시간까지의 목표다. 처음부터 101개 P0 전체를 구현하지 말고 requirement_matrix의 delivery_stage를 사용해라. 11.5시간부터 새 기능을 열지 말고 통합/회귀/발표에 집중한다. 미완료 요구를 삭제하거나 완료로 위장하지 마라.

확정 규격: React/FastAPI/SQLite/기존 모노레포/2초 REST. STT와TTS는 브라우저 API, 외부 LLM은 backend/ai만 호출. 제공자/모델은 팀장이 정한다. HTTP/DB snake_case, User.id와profile_id 분리, timezone ISO, AI12필드, 지원불가→추가질문→확인 순. ETA는 수락시 미래시각 필수·원자저장, 출발은 저장값 사용, 이동 중 수정. 노쇼는 ETA+30분에 신청자 확인취소만.

API는53개, DB는16테이블이며 서버음성·주소보조 API는 없다. 동 목록은META-DEMO, 주소 대표좌표는 frontend 순수함수, 서버가재검증한다. JSON으로통합된일정/제외목록/시설과event_logs 타임라인은db_schema를따른다. 기존6테이블독립BE명세와차이는integration_review에있다.

완료는 실제 실행으로 판단해라. 각 작은 변경 뒤 해당 타입/빌드 또는 임시DB/단위 테스트를 하고, API 연동은 실제 브라우저 응답·DB 상태까지 확인해라. 권한403·상태409·AI503, 승인전차단, 지원불가매칭차단, 토큰만료·재사용, ETA누락수락거절, 공고지원≠수락을 우선 확인한다. fixture는 명시하고 실제 통합/AI성과로 보고하지 마라. 키·실제 개인정보를 출력/커밋하지 마라.

작업 후 변경 파일·실제 검증·미검증·다음 게이트·실행 중 작업만 짧게 보고해라. 범위 밖 최적화·프레임워크 교체·중복 API/모델·추가 보고서는 만들지 마라.
