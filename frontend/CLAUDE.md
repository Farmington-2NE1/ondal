# 프론트엔드 A/B 지침 — 16시간 실행판

준비 단계는 문서만, 원본 front_total은 읽기 전용이다. 기존 지침 보존본은docs/legacy_frontend_claude.md이며 활성 규격은루트/공통/API 문서다. 현재 frontend가 바로npm실행 가능한 앱이라고 가정하지 않는다. 대회 시작·기존코드 사용/이전 승인 후 package/lockfile을 확인하고 npm ci, npm run build를 수행한다.

## 구조·소유권

기존 src/pages/<role>,components,auth,hooks,api,lib를 최대한 유지한다. Screen/BigButton/상태/요청/카테고리/평가/PhoneAuth/care 공통 흐름부터 재사용한다. 새 디렉터리 구조로 같은 화면을 다시 만들지 않는다.

A: App/main/index.css/types/auth, pages/home·elder, 기본UI/fields/phoneAuth, hooks/useLive/useAction/useSpeechRecognition/useSpeak, api/client/auth/address/requests. B: pages/ondal·guardian·visit·join·share, care/선택·프로필카드/ReviewForm/차단/복사, useStatusToast, api/people/visit/recruitment. **센터 pages/center와api/center.ts는D**. A의types/requests와 B의people·평가UI를 상대가 직접 고치지 않는다.

## 개발 순서

team_tasks의G0~G4를 따른다. A는먼저시드로그인/client/2초poll→버튼요청→AI분기·추천지정. B는먼저지정목록→수락ETA→출발/도착/condition완료. G1핵심이연결되기전가입/지도/공고를동시에열지않는다. G2가입·가족·방문,G3공고·노쇼·활동조건·차단,G4평가·집계·접근성회귀다. 11.5h부터통합수정만한다.

## 인터페이스

44개 함수 매핑은frontend_api_mapping. 화면에서fetch/Mock DB직접접근금지. API어댑터에서snake_case↔기존UI변환, User.id/profile_id분리, 한국어when을DB에저장하지않음. API모드의쓰기/읽기에localStorage를혼용하지않는다.

음성은브라우저SpeechRecognition(ko-KR)과speechSynthesis. A가훅을소유하고D가확인문장/오류fixture를협업한다. 서버음성API/파일업로드를추가하지않는다. 권한거부·미지원때버튼입력/텍스트안내를항상둔다. AI12필드지원불가→보완→확인분기,3회미해결버튼,503재시도상한을지킨다.

온달 waiting 상세에 ETA 선택+수락 버튼을 놓는다. acceptRequest는etaAt과version필수, 수락/ETA서버동시저장. 출발화면에서ETA를다시필수선택시키지않는다. 이동중수정은REQUEST-ETA. version409는최신조회후안내,무한재시도금지.

동 목록/대표좌표는META-DEMO의dongs로캐시. resolveAddress는순수조합함수,서버가동코드·주소·좌표를다시검증한다. 좌표demo/unknown을정밀GPS라고표시하지않는다. 공유·가입링크는목적별서버토큰,request.id대용금지.

2초poll은useLive한곳,대상변경/언마운트시이전응답취소,실패시마지막데이터유지. 주요24px/큰버튼/음성없는대체는G1부터,대비4.5:1·좁은화면검증은G4/R. 마이크·지도·전화·TTS를실행하지않고구현완료로보고하지않는다.

## 검증

각수직흐름마다타입/빌드+실제브라우저API/DB반영을확인한다. 401/403/409/503,미승인가족차단,지원불가확정금지,ETA없는수락거절,토큰재사용·노쇼유예·공고지원≠수락을우선한다. 무관한성능/스타일리팩터링은하지않는다. commit/push/merge/rebase/reset은팀장직접작업이다.
