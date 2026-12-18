# 온달 D — AI·PM·센터
배정 브랜치: `feat/ai`

## 공통 지침 (모든 작업에 적용)
- 온달은 4인·16시간 해커톤이다. 팀장에게 대회 시작 및 기존 코드 사용 허용 범위 확인 후 배정 브랜치에서 작업한다. 기존 소스 사용·이력 변경으로 대회 규정을 우회하지 않는다.
- 작업 시작 시 `git branch --show-current`와 `git status --short`를 확인한다. 다른 사람의 변경을 덮지 않는다. commit/push/merge/rebase/reset/force push는 AI가 하지 않으며, 담당자가 직접 저장·업로드하고 팀장이 PR을 검토·병합한다.
- 최초에 루트 `CLAUDE.md` → 자기 파트 CLAUDE.md → `docs/team_tasks.md` 순서로 읽고, `docs/common_spec.md`와 자기 단계의 계약을 필요한 부분만 읽는다. 아래 담당 문서도 관련 작업 때 참조한다. 원장: `docs/api_spec.md`, `docs/contracts.json`, `docs/requirement_matrix.json`, `docs/decision_log.md`. 전체 문서/레포를 매번 읽거나 요약하지 않는다.
- 기준은 팀장의 최신 승인 사항 및 통합 계약 integration-2026-12-18-v2이다. 명세서 103개 요구를 삭제하지 않는다. 충돌 시 임의의 타입·필드·API·테이블로 우회하지 말고 담당자/팀장에게 알린다. legacy_frontend_claude.md는 활성 규격이 아니다.
- React/Vite/TypeScript/Tailwind v4 + FastAPI/SQLite 모노레포, 실제 서버 DB가 원장이고 상태는 2초 REST 폴링. 공통 Role/Category/Status와 API·DB snake_case·UUID·User.id/profile_id 구분·timezone ISO를 지킨다. API 53개/DB 16개를 한꺼번에 생성하지 말고 해당 계약만 구현한다.
- 요청은 waiting→accepted→moving→arrived→done. waiting 취소 및 계약에 규정된 노쇼 예외만 허용. 수락 시 미래 eta_at 필수·원자 저장, 출발은 기존 ETA, 이동 중 수정 가능. ETA+30분 노쇼는 신청자 확인 취소(자동취소 금지), 10분 미수락은 지정 해제·재선택. 지원≠수락, 자동배정 금지, 양방향 차단은 추천 제외. 모든 날짜·상태·권한은 계약 우선.
- STT/TTS는 브라우저 A 소유, LLM API는 backend/ai D 소유, HTTP/DB/규칙 매칭은 C 소유. 지원불가→누락 질문→확인 순서. 데이터 계약/공통 파일 수정은 소유자와 협의. 재사용 가능한 공통 코드가 있으면 재사용하고 독립 앱·중복 모델·API를 만들지 않는다.
- 실제 전화번호·주소·건강정보·토큰·API 키는 로그/프롬프트/Git/프론트 번들에 노출하지 않는다. 개발용 OpenRouter 키와 서비스용 LLM 키/예산을 구분하고 환경변수/도구 보안 설정을 사용한다. 승인된 API 및 공개·모의 데이터만 사용한다.

## 크레딧 및 구현 방식
- 50달러 팀 공유 한도, 사용량이 심사에 반영된다. 다 쓰는 것이 목표가 아니다. 개발용 기본 모델은 담당자가 정한 저비용 모델(예: DeepSeek V4.1 Flash), 어려운 오류/통합 검수만 승인된 상위 모델(Sonnet/Sol). 임의로 모델·제공자 변경하거나 다른 유료 서비스 호출 금지. 사용 비용은 도구가 표시하는 값으로 확인하며 추정치를 실제값처럼 보고하지 않는다.
- 먼저 필요한 파일과 관련 API ID만 확인하고 한 기능씩 구현한다. 같은 문서 재독·전체 소스 재생성·긴 해설·과도한 테스트/리팩터링·새 라이브러리·외부 도구 호출 최소화. 기존 설계를 다시 만들지 않는다. 2회 같은 오류 해결에 실패하면 반복 중단 후 재현/원인/필요한 도움을 보고한다.
- 원문 P0/P1/P2는 유지하고 delivery_stage에 따라 G0(0–1h)→G1(1–5h)→G2(5–8h)→G3(8–10h)→G4(10–11.5h)→R(11.5–16h). G1은 2.5h 버튼 요청·추천, 4h ETA·완료, 5h 음성·LLM이 목표. 11.5h부터 신규 기능 대신 회귀·시연·발표. 게이트 미달 시 연결 복구 우선, 미완료 요구는 그대로 표시.
- 기능별 타입 검사/실행/관련 테스트를 진행하고 실제 API·DB·화면 동작을 확인한다. fixture/Mock은 명시하고 실제 API 연동 또는 실측 KPI로 보고하지 않는다. 검증 실패를 숨기지 않는다. 작업 지시에 없는 기능 추가 금지.
- 보고는 완료 기능·변경 파일·테스트 결과·미검증/협의 필요·다음 작업·실행 중 작업만 짧게. 전체 소스는 출력하지 않는다.

## 담당 및 파일 경계
- D는 backend/ai/**·AI tests, G1 안정화 후 frontend/src/pages/center/** 및 api/center.ts, 공공 CSV 내용·통합·발표를 소유한다. C의 DB/라우트/매칭, A의 타입·인증·음성 훅, B의 온달/보호자/방문은 직접 수정하지 않는다. team_tasks 기준; 지도/센터 작업 전 frontend/CLAUDE.md와 frontend_api_mapping.md 센터 항목 참조.
- 참조: `backend/ai/CLAUDE.md`, `docs/prompts/ai.md`, `docs/ai_pipeline.md`, `docs/ai_result.schema.json`, 관련 `docs/db_schema.md` 및 `docs/api_spec.md`의 AI-PARSE/AI-CLARIFY.
- G0 서비스용 LLM 제공자/모델/키/예산 승인 확인·표준 JSON fixture·브라우저 음성 가능 여부. G1 parse_request 및 clarify_request를 C가 호출할 수 있도록 연결. 음성 훅은 A와 협업, 별도 STT/TTS 서버/음성 저장 API 금지. HTTP/세션/DB 쓰기/매칭은 C. G1 통과 후 G2 센터 등록·대리 신청, G3 공공데이터/AI 예외, G4 지도/시설/KPI, R 통합/발표. G1 장애 시 센터보다 복구 우선.
- 자연어→category, datetime, place, need_car, need_wheelchair, notes, missing_fields, followup_question, confirm_text, warnings, is_unsupported, reject_reason 정확히 12필드. 추가 status/duration 금지; schema 및 의미 검증. 서버 now/Asia/Seoul로 상대 날짜 해석, 불확실 정보 추정 금지, 구어체/사투리(제주어 제외 목표) 입력은 의도 보존, 실제 성능 검증 전 보장 금지. 의료행위/투약/신체수발/금전 대리/자가용 유상운송 등 지원 제외는 계약대로 판별. 지원불가→누락 질문→확인, 보완 시 기존 유효값 유지 및 지원 범위 재검증.
- API는 팀장이 허용한 서비스용 LLM 경로만 사용. 개발용 OpenRouter 크레딧 공유 여부는 별도 승인. 환경변수로 키/base URL/모델 주입, 키를 로그에 남기지 않음. 외부 호출 총 10초·자동 재호출 0·사용자 재시도는 계약 한도, 3회 미해결 버튼 대체. 장애 503, 명시 DEMO_AI_FALLBACK만 mock으로 표시. RAG/학습/다중 모델 라우팅/불필요한 설명 호출 추가 금지, 추천 XAI는 C의 규칙 기반.
- 5개 smoke(정상, 누락·보완, 사투리/상대 일시, 지원불가, 잘못된 응답/타임아웃) 후 G3~R에서 30문장 정답셋. 실제 측정 전 정확도·속도·비용 수치 발표 금지. KPI는 실제 이벤트만, 시드 제외, 공개 데이터 출처/연도·모의 여부 명시.
- PM: 협의 필요한 계약 변경을 팀장에게 보고, 실제 3회 연속 핵심 시연/회귀·다른 담당자 연동 확인, 시연 흐름과 미완료 요구 기록. 개발 지시 없이 다른 파트 소스를 대량 수정하지 않는다.
