# 기존 프론트 Mock API → 실제 API 대응

44개export함수전부포함.40여HTTP경로로기계적복사하지않고동기헬퍼/구독/Mock응답은분리했다. API ID는api_spec/contracts.json을참조한다. STT/TTS는브라우저로확정,서버음성API는없다.

| 기존 파일·함수 | 전환 대상 | 담당 |
|---|---|---|
| `frontend/src/api/address.ts` `listDongs()` | META-DEMO.data.dongs | A |
| `frontend/src/api/address.ts` `resolveAddress()` | META-DEMO 동/대표좌표로 순수 조합 (동기 유지) | A |
| `frontend/src/api/auth.ts` `sendCode()` | AUTH-CODE | A |
| `frontend/src/api/auth.ts` `checkCode()` | 클라이언트형식검사만;서버AUTH-LOGIN/JOIN-SUBMIT | A |
| `frontend/src/api/auth.ts` `login()` | AUTH-LOGIN | A |
| `frontend/src/api/auth.ts` `listDemoAccounts()` | META-DEMO | A |
| `frontend/src/api/auth.ts` `resetDemo()` | META-RESET | A |
| `frontend/src/api/center.ts` `listRegisteredElders()` | CENTER-SENIORS | D |
| `frontend/src/api/center.ts` `registerElder()` | SENIOR-CREATE | D |
| `frontend/src/api/center.ts` `listDongStats()` | DASHBOARD | D |
| `frontend/src/api/center.ts` `getMetrics()` | DASHBOARD-KPI | D |
| `frontend/src/api/mockResponse.ts` `mockResponse()` | 실제API경로에서제거;개발Mock전용 | A |
| `frontend/src/api/people.ts` `watchChanges()` | 서버구독없음;useLive 2000ms REST | B |
| `frontend/src/api/people.ts` `listLinkedElders()` | FAMILY-LIST approved senior 추출 | B |
| `frontend/src/api/people.ts` `getElder()` | SENIOR-DETAIL | B |
| `frontend/src/api/people.ts` `saveConsent()` | USER-CONSENT (elderId→userId 매핑) | B |
| `frontend/src/api/people.ts` `updateElderInfo()` | SENIOR-UPDATE | B |
| `frontend/src/api/people.ts` `getOndal()` | ONDAL-PROFILE | B |
| `frontend/src/api/people.ts` `listBlocked()` | BLOCK-LIST | B |
| `frontend/src/api/people.ts` `unblock()` | BLOCK-DELETE (otherId→blockId 매핑) | B |
| `frontend/src/api/requests.ts` `toDetail()` | 서버REQUEST-DETAIL DTO;클라이언트Db조인삭제 | A |
| `frontend/src/api/requests.ts` `emptyDraft()` | 로컬폼초기값헬퍼유지,DB접근없음 | A |
| `frontend/src/api/requests.ts` `draftFromSpeech()` | AI-PARSE + AI12필드어댑터 | A |
| `frontend/src/api/requests.ts` `draftFromCategory()` | 로컬필수폼;확정REQUEST-CREATE | A |
| `frontend/src/api/requests.ts` `listElderRequests()` | SENIOR-REQUESTS | A |
| `frontend/src/api/requests.ts` `createRequest()` | REQUEST-CREATE (기존void→생성id/DTO) | A |
| `frontend/src/api/requests.ts` `listRecommendations()` | REQUEST-RECOMMEND | A |
| `frontend/src/api/requests.ts` `assignOndal()` | REQUEST-SELECT | A |
| `frontend/src/api/requests.ts` `releaseOndal()` | REQUEST-REJECT reason=timeout | A |
| `frontend/src/api/requests.ts` `searchAgain()` | REQUEST-RETRY | A |
| `frontend/src/api/requests.ts` `cancelRequest()` | REQUEST-CANCEL | A |
| `frontend/src/api/requests.ts` `getSharedRequest()` | REQUEST-SHARE-TOKEN 발급 후 SHARE (요청id가아닌share_token) | A |
| `frontend/src/api/requests.ts` `listOndalRequests()` | ONDAL-REQUESTS | A |
| `frontend/src/api/requests.ts` `acceptRequest()` | REQUEST-ADVANCE accepted + etaAt/expected_version 필수 | A |
| `frontend/src/api/requests.ts` `declineRequest()` | REQUEST-REJECT declined | A |
| `frontend/src/api/requests.ts` `departRequest()` | REQUEST-ADVANCE moving, 저장 ETA 사용 | A |
| `frontend/src/api/requests.ts` `updateEta()` | REQUEST-ETA | A |
| `frontend/src/api/requests.ts` `arriveRequest()` | REQUEST-ADVANCE arrived+place+override_far | A |
| `frontend/src/api/requests.ts` `completeRequest()` | REQUEST-CHECKOUT condition 필수추가 | A |
| `frontend/src/api/requests.ts` `reviewRequest()` | REQUEST-REVIEW by→direction,skip/null 변환 | A |
| `frontend/src/api/visit.ts` `applyVisit()` | VISIT-CREATE (토큰string→생성결과) | B |
| `frontend/src/api/visit.ts` `getVisit()` | VISIT-MANAGE | B |
| `frontend/src/api/visit.ts` `getJoinInfo()` | JOIN-INFO | B |
| `frontend/src/api/visit.ts` `joinByVisit()` | JOIN-SUBMIT (정보/동의동시제출) | B |

## 공통 변환 지점

| 기존 타입/필드 | 새규격 | 적용 |
|---|---|---|
| User.id=역할ID | User.id와profile_id분리 | 모든조회에profile_id,동의엔user.id |
| Elder/Ondal camelCase | Senior/Ondal snake_case DTO | adapter에서원래UI모양으로변환또는types일괄전환,혼용금지 |
| office/ride/firstVisit | welfare_center/vehicle/first_visit | types+시드+필터+표시전부변환 |
| when/where/atHome | scheduled_at/meeting/mode | 표시문자열저장금지,집여부별도UIderived |
| needsCar/note/extraCategory | need_car/notes/extra_category | 휠체어need_wheelchair추가 |
| requestedBy/assignedAt/etaAt | requested_by/selected_at/eta_at | version/expected_version추가 |
| reviews[elder/ondal] | direction별review | skipped/null·서버참여자검사 |
| visit.manageToken/joinToken | 일반상세에서제거 | 관리토큰은발급응답만,가입토큰은arrived발급API |
| getSharedRequest(request.id) | 발급share_url/token | Request.id를토큰대용으로쓰지않음 |
| Db.subscribe |2초REST | 중복요청방지·이전응답취소·lastdata유지 |
| localStorage User | 서버/ auth/me 검증 | User JSON을인증증거로쓰지않음 |
| RequestDraft 결과 | 고정AI12필드+meta.draft_id | unsupported→차단,missing→질문,그외서버필수검증 |

## 안전한 전환 순서 (대회 시작·코드 사용 승인 후)

1. A가api/client와DTO타입·enum·2000ms poll부터단일규격으로작성,Auth/session/읽기조회연결. B는 people/visit, D는 center 계약의 명시적 fixture로 UI를 준비할 수 있다.
2. A가requests모듈의상태쓰기까지소유. B는직접requests.ts를수정하지않고공통함수를호출. people.ts의consent/getElder는B소유이지만A가정의된함수를호출한다.
3. 최초요청/상태/평가의서버전환을한flow단위로완료. 같은flow의읽기는서버·쓰기는localStorage처럼혼합하지않는다.
4. 새기능은recruitment/family/availability모듈로분리,API ID를지침에기록. 기존UI컴포넌트는가능한유지하되API인자/반환변경은호출부까지같이확인.
5. AI미지원/누락/타임아웃fixture부터UI검증,live호출은D만키설정후수행. Mock이면화면/로그meta에명시하며성과를실측AI라고발표하지않는다.
6. resolveAddress는META-DEMO의dongs와대표좌표로주소를조합하는순수함수로유지한다. 지오코딩외부API를추가하지않고서버가동코드/주소/좌표출처를다시검증한다.

추가API:가입·세션복원·가족연결·역공고·일정·노쇼·서버이벤트·가입토큰발급. 원래toDetail은서버내부DTO조합에서만사용하고프론트가사용자전체DB를받아조인하지않는다.

## v2 적용

활성API53개. 동목록은META-DEMO에합쳤고주소해결HTTP는없다. STT/TTS는브라우저훅,LLM만AI-PARSE/CLARIFY. acceptRequest의etaAt은필수,departRequest는받지않고서버기존값사용. 센터API소유자는D. 각함수의원문이름44개는보존하며구현순서는각대응API의delivery_stage다.
