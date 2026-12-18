# 공통 규격 — 16시간 개발 기준(검토용)

기준은 `source_manifest.md`의 S1 최종103항목이다. 기능 범위와 기존 공통 기본값은 유지한다. 이번에 확정된 브라우저 음성·수락 ETA가 이전 초안보다 우선한다. 중요한 결정과 대안은 `decision_log.md`에 있다. 기계 검증용 단일 값 목록·대표 JSON·API 레지스트리는 `contracts.json`이다. 코드 생성이나 실제 서비스 구현물이 아니다.

## 책임 경계와 형식

React UI(A/B) → `frontend/src/api` 어댑터 → FastAPI(C) → SQLite. 브라우저가 SpeechRecognition/webkitSpeechRecognition으로 STT, speechSynthesis로 TTS를 처리한다. LLM(D)만 FastAPI 내부 backend/ai 모듈이 외부 API로 호출한다. 제공자·모델은 미정이며 브라우저에 키를 전달하지 않는다. 음성 파일은 서버로 전송하지 않는다. 사용자 데이터 원장은 서버 DB다. localStorage는 명시적 Mock 모드/비밀 아닌 세션 정보만; 실제 API 모드에서 Mock DB와 혼용하지 않는다. 단일 서버·단일 SQLite 파일로 시연하며 백그라운드 작업자/Redis/푸시 인프라는 요구하지 않는다.

HTTP JSON·DB 컬럼은 snake_case. 프론트엔드 내부 camelCase는 adapter에서 변환한다. 응답에서 enum 구코드를 새코드와 동시에 허용하지 않는다. URL은 `/api`를 사용한다. API 성공은 `{data:T, meta:{request_id:string,server_time:string}}`, 오류는 `{error:{code:string,message:string,details:object|null},meta:{request_id,server_time}}`. 목록 data는 배열, 없음은 []/단일 선택 조회 null. 204를 쓰지 않고 삭제도200+data.deleted. 상세 필드/권한은 api_spec과 contracts의 예제를 따른다. 알 수 없는 필드 입력은400, 타입/필수값 검증도400으로 통일(기본422를 서버에서 변환).

모든 ID는 UUID 문자열 TEXT. User.id와 Senior.id, Ondal.id, Center.id는 별개다. 세션 User.profile_id를 통해 역할 프로필로 연결하며 user id를 senior id로 API에 넣지 않는다. 프론트 useUser의 기존 id 혼용을 먼저 고친다. phone은 숫자만 11자리(시연 휴대폰), 무휴대폰은 null. 빈문자 입력은 서버에서 null 정규화한다.

API 시간은 timezone 있는 ISO8601 `2026-12-18T17:00:00+09:00`, AI.datetime도 동일하다. DB는 고정 폭 UTC `2026-12-18T08:00:00.000Z` TEXT만 저장해 정렬/비교한다. UI는 표시 형식으로만 변환. 요청 일시를 '내일 오전'/한국어 표시 문자열로 저장하지 않는다. 클라이언트가 보낸 상태변경시각은 신뢰하지 않고 서버 시각 사용. duration_minutes는30~180, 기본60(기존 개발 기본값); [시작,종료)로 시간 충돌 판정한다. AI12필드에는 duration을 추가하지 않고 요청 확인 폼에서 입력한다. 사용자가 '지금'이라고 말하면 서버 시각 기준 5분 이내의 가까운 시각을 확인받는다. 확정 시 요청 시각이 서버 시각보다 5분 넘게 지났으면 재질문한다(기존 개발 기본값).

## 코드 사전

역할: elder, ondal, guardian, center. 어르신 홈/온달 홈/보호자 홈/센터 홈은 각각 /elder, /ondal, /guardian, /center. 공통 /; 공개 /visit, /visit/:token, /join/:token, /share/:token.

| category | 이름 | 구 프론트 코드 |
|---|---|---|
| hospital | 병원 동행 | 동일 |
| shopping | 장보기·심부름 | 동일 |
| device | 전자기기 도움 | 동일 |
| welfare_center | 주민센터 동행 | office |
| housework | 간단한 집안일 | 동일 |
| companion | 말벗·간단 상담 | 동일 |
| vehicle | 차량 동반 | ride |
| first_visit | 첫 방문 도움 | firstVisit |

요청자 requested_by는 elder/guardian/center/applicant(비로그인 방문 신청). 이는 User.role과 다르다. 온달 유형 adult/university_student/teenager/active_senior. 승인 pending/approved/rejected; 시연은 성인 자동approved, 청소년은 보호자 동의 전 pending. 배지의 demo_verified는 실제 공공 신원검증을 뜻하지 않는다.

## 데이터 모델과 DTO

대표 payload는 `contracts.json.examples`를 기준으로 한다. TS/Pydantic 구현 시 아래 의미와 null을 그대로 유지한다.

| DTO/필드 | 타입·검증 | DB/AI 대응 |
|---|---|---|
| User.id,role,profile_id,name,phone,consent_required | UUID, Role, UUID, string, string, bool | users + 역할별 프로필 |
| Senior.user_id | UUID/null | 센터 등록/방문 prospect는 null 허용 |
| Senior.birth_year,disability | int1900~현재/null, bool/null | 가입 전 생년null; 일반 가입 때 생년 필수, 장애여부 선택 |
| signup_path | direct/proxy/visit | 명시 저장, 추론 금지 |
| Ondal.skills | Category[] | DB JSON, 승인/활성·일정과 별개 |
| Location | dong_code,address,lat,lng,coordinate_source,mode | lat[-90,90],lng[-180,180],둘 다 있거나둘 다null |
| coordinate_source | geocoded/gps/demo/unknown | demo 대표점은 정밀좌표처럼 설명하지 않음 |
| mode | in_person/remote/center_supervised | 청소년은 remote 또는 center_supervised만 추천(기존 개발 기본값) |
| Request.category | Category | AI.category |
| Request.scheduled_at | timezone ISO 필수 | AI.datetime |
| Request.meeting | Location 필수 | AI.place를 사용자 확인/주소 선택해 구성 |
| Request.need_car/need_wheelchair | bool, 확정 시 null 불가 | AI 동일 필드 |
| Request.notes | string≤1000 | AI.notes |
| Request.extra_category | Category/null, first_visit 자체값 금지 | AI에는 없음; 방문 폼 필드 |
| Request.version | 양의int | 모든 변경 때+1; expected_version 불일치409 |
| times | 상태별 ISO의 부분 객체 | event_logs의 상태 이벤트로 생성 |
| condition,memo | normal/caution/danger/null, string≤500 | 완료 시 condition 필수, memo 선택 |
| reviews | 방향별 stars:int1~5/null, skipped:bool | null은 skipped=true일 때만 |

좌표를 서버가 보장할 수 없는 비자택 장소는 unknown으로 저장하고 거리확인 불가를 UI에 표시한다. 추천 거리는 기본 어르신 집 좌표 기준(최종 3km의 기존 해석)이며 실제 만남 장소와 구분한다. 같은 dong 대표점만 있으면 demo 지표임을 표시한다.

민감 DTO를 분리한다: RequestDetail은 본인/승인 보호자/등록센터/지정온달(단계별)·관리토큰 보유자만. 온달 대기 상세는 이름 마스킹, 전화/비상연락처 제거. accepted 이후 지정온달에게 필요한 연락처만 반환. 추천카드는 phone·전체 상세 주소 없음. 공개 공유는 category,scheduled_at,status,eta_at,times,ondal_display_name,badges,condition만; memo/주소/좌표/전화/가입토큰 제외. 역공고는 category,시간,행정동,거리,차량조건만. 관리토큰과 가입토큰은 일반 RequestDetail에 포함하지 않는다.

## 인증·가입·동의·보호자

시연 전용 모의0000이며 실제 본인인증이라고 발표하지 않는다. auth/code로 challenge_id(3분·3회·재발급30초제한), login으로 기존 세션 또는10분 signup_ticket. Bearer는 무작위 opaque token, DB hash 저장,12시간 만료; /auth/me로 복원, logout 즉시 폐기. JWT·외부OAuth 도입 불필요. User JSON이나 요청body의 user_id만으로 권한 부여 금지. center 신규가입은 공개 register 불가, 시드센터만 로그인. 프로덕션APP_ENV에서0000로그인 거절.

직접 가입은 signup_ticket·역할별 필수 필드·동의를 한 transaction으로 저장. 필수 privacy/matching_share, 온달은 location_activity도 필수, notify는선택. consent.version 저장. 청소년 유형은 보호자 동의 증거(시연 체크·서버시각) 없으면pending·추천제외. 사진은 선택적demo URL로 시작하며 파일 업로드/외부사진저장은 후순위지만 가입 폼 항목은 유지.

센터 등록은 senior.user_id=null, signup_path=proxy, registered_center_id 기록. 개인 동의 전 직접 요청은 금지하되 등록센터/승인 보호자의 대리 신청만 허용. 휴대폰 없으면 비상연락처 필수. 첫 로그인은 등록된 prospect 번호에 User를 연결하고 consent_required=true; 동의 전 API는 본인 정보/수정/동의/연결응답만 허용.

보호자 직접 가입/센터의 가족 연락은 family_connections pending 생성이며 즉시 승인하지 않는다. 어르신 본인만 approved/rejected,24시간 후expired,중복pending/approved409. 보호자는 approved 연결만 요청·연락처·메모 조회 허용. 첫 로그인 동의 전에도 자신의 연결 요청을 보고 승인/거절할 수 있으나 본인 직접 요청에는 동의필요. 센터가 대신 승인하지 않는다. 연락처가 아직 계정이 아니면 별도 초대 토큰 대신 가족이 번호 인증으로 가입하면 pending을 연결하는 기존 절차.

## 첫 방문·토큰

비로그인 /visits는 prospect senior+first_visit 요청+관리토큰 발급. 같은 번호 기존계정은409, 미가입 prospect의 활성 방문 중복도409; phone=null이면 이름/출생연도없음/주소/신청자번호를 조합해 중복의심409로 안내하고 자동합치지 않는다.

관리 토큰256bit난수/해시저장/7일만료, 해당 요청의 조회·추천·선택·대기취소·역공고·노쇼확인만 허용. `X-Visit-Token` 헤더로 재사용하며 Bearer와 동시에 보내면400. 관리토큰은 온달에게 반환하지 않는다. 공유 토큰은 별도256bit/7일, 읽기전용. token URL은 로그에서마스킹·Referrer-Policy:no-referrer.

도착한 지정온달이 /visits/{request_id}/join-token으로30분·일회용 가입토큰 발급. GET /join/{token}은 이름 일부/phone_hint/state만 반환. POST는 challenge검증+signup정보+동의 모두 성공 시 User연결·signup_path=visit·join_helper_id 기록+토큰소진을 원자처리. prospect에 번호가 있으면 인증번호의 번호와 일치, 번호정정은 센터/본인확인절차의 별도 결정으로 남김. 가입만으로done 금지, 온달 체크아웃이 완료를 결정한다. 센터 무휴대폰 등록으로도 대리요청 가능.

## 상태 전이와 취소

정상 waiting→accepted→moving→arrived→done. 취소 waiting→canceled. 예외 accepted/moving→canceled는 노쇼확인만. done/canceled는terminal이며 되돌리지 않는다. 다시 요청은 새request id(복사 입력 가능)로 생성한다. 지정/거절/10분해제/역공고는waiting 내 동작이지 새Status가 아니다.

| 전이/동작 | 주체 | 조건 |
|---|---|---|
| 지정 | 본인/승인보호자/등록센터/관리토큰 | waiting·미지정·조건 재검증·expected_version |
| 수락 | 지정 온달 | waiting·본인·승인/활성/조건/일정 재검증·미래 eta_at 필수. 수락+ETA 원자 저장 |
| 출발 | 지정 온달 | accepted·이미 저장한 ETA 사용. 출발 입력에 ETA 재설정 요구 없음 |
| 도착 | 지정 온달 | moving·좌표검사/먼거리확인(override_far=true) |
| 완료 | 지정 온달 | arrived·condition 필수·서버 종료시각 |
| 직접 취소 | 요청 관리권자 | waiting만 |
| 노쇼확인 취소 | 요청 관리권자 | accepted/moving·eta_at+30분≤서버now·미도착·confirm=true |
| 10분미수락 해제 | 시스템 | waiting·selected_at+10분≤now·선택온달 제외·waiting유지 |

10분 해제는 상태조회/변경 API 공통 preflight에서 transaction으로 수행(최종 BE-STS-001의조회시처리 요구 반영). 클라이언트 타이머만으로 상태변경하지 않는다. timeout_warning은 해제 이후도 제외이유/time 이벤트로true, need_reselect는 waiting&미지정. 노쇼는 자동취소 안 함. 수락에서ETA를필수저장하므로ETA없는accepted는유효한상태가아니다. 과거데이터에이상값이있으면조용히자동취소하지말고데이터오류로표시한다. accepted/moving에서는미래ETA수정가능하며노쇼판정은마지막저장값기준이다.

expected_version은 모든요청변경 body에필수. DB UPDATE에서id/status/version조건을 묶고 rowcount=0이면409, 다시GET후화면갱신. 한 senior당활성요청1개 partial UNIQUE, 같은ondal동일시간 수락은409 TIME_CONFLICT(초안). 요청자는 body요청자가 아니라 세션/토큰에서 결정하며 bodyrequested_by는 일치검사한다.

## 추천·역공고·가능 시간

필수 필터:3km이내,approved·active,해당지역/요일시간허용,차량·휠체어,청소년제한,양방향차단,거절/timeout제외,수락일정충돌. weekly슬롯은Asia/Seoul 월0~일6,09:00~12:00처럼당일만; 자정통과는2슬롯,겹침등록400. requested duration 전체가슬롯내여야 함.

청소년은 device/housework/companion만,need_car/need_wheelchair=false,보호자동의필수,remote/center_supervised만. 이 감독 조건은 기존 통합안의 개발 기본값이며 실제 운영 정책은 아니다. 정책을 변경할 때만 공통 문서를 함께 갱신한다.

score=100×(0.35×clamp(1-distance_km/3)+0.25×rating_score+0.20×experience_score+0.20×index/100). rating_score=avg/5,평가0건은0.5 prior. experience_score=min(동일카테고리완료횟수/20,1). 동점은거리오름차순→ondal_id사전순. 반올림은표시만2자리,정렬은원점수. XAI는실제점수/필터근거로최대2개,LLM호출안함. 정규화 상수는 기존 개발 기본값을 유지한다.

역공고는waiting·미지정일때신청자가생성. 이미open이면409. 기본만료24시간 또는scheduled_at 중빠른시각. 주변목록은위필수조건필터·개인주소/전화제거. apply/withdraw는지원상태일뿐수락아님. 신청자는applications에서재검증된지원자를점수순조회후기존select호출(source=recruitment). 지정transaction에서공고closed+지원미선정closed처리,최종자동배정없음. 지정해제후자동재개안하고사용자가재공고. open공고는요청취소/수락/만료때닫는다.

## 평가·차단·KPI

done후참여자만direction별1회. stars1~5, skipped=true일때stars=null. tags는kind/punctual/helpful/careful에서선택. elder_to_ondal만평균·지수갱신;지수=clamp(0,100,기존+stars-3),기존 시연 규칙 유지. 도움횟수는done때1증가. ondal_to_elder는저장만. never_again=true는review와동일transaction으로차단생성. 단독blocks는완료참여이력확인. 어느쪽차단도추천/공고/지원제외,설정자목록만공개/해제. waiting지정관계는해제,이미accepted이상은활동임의취소하지않음.

condition은완료시normal/caution/danger필수,memo선택. 공유토큰에는condition만,상세memo는승인보호자/센터에게만. 위험상태는의료진단/자동외부연락으로사용하지않으며UI안내만.

KPI는is_seed=false인서버이벤트만. 요청서시간=recording_started→draft_generated(성공·확정된draft연결),수락시간=request_confirmed→accepted,추천시간=request_confirmed→recommended. 지연clientrecording은observed_at으로보조기록하고허용clockskew±5분외집계제외. 완료율done/(done+canceled),분모0은null. seed200건은수요분석예시로는사용가능하지만실측KPI에서제외. 공개통계는data_source=public|csv|demo·기준연도·dataset_version명시. 인구/시설/요청집계를동코드로조인하며중복기간합산금지. 부족도기준은전체households/requests의1.5배(기존 개발 기본값). requests=0은ratio=null·underserved=true.

## 보안·검증 최소 규칙

CORS는기본127.0.0.1/localhost프론트origin목록,APP_ENV=demo로컬시연에서만확장허용. 세션/토큰·주소·음성원문·건강메모·실제번호로그금지. center는등록센터소유senior와자기관할집계만,비회원visit권한은해당request만. 모든승인·조건·유효성은서버에서다시검사. LLM출력은신뢰하지않고Pydantic/JSON Schema와서버지원범위검증. 누락/지원불가요청저장금지. 공개리포트에실제API키/사업계획서개인연락처전재금지.

## TypeScript·Pydantic 구현 기준 선언 예

아래는개발용타입계약예시다. 실제소스파일을생성한것은아니다. Python Pydantic은동일필드명/Optional/Literal을사용하고extra=forbid·timezone검증·model_validator로조건을추가한다. JS bool과SQLite0/1은DB어댑터에서만변환.

```ts
export type Role = 'elder' | 'ondal' | 'guardian' | 'center';
export type Category = 'hospital' | 'shopping' | 'device' | 'welfare_center' | 'housework' | 'companion' | 'vehicle' | 'first_visit';
export type Status = 'waiting' | 'accepted' | 'moving' | 'arrived' | 'done' | 'canceled';
export interface AIResult {
 category: Category | null; datetime: string | null; place: string | null;
 need_car: boolean | null; need_wheelchair: boolean | null; notes: string;
 missing_fields: Array<'category'|'datetime'|'place'|'need_car'|'need_wheelchair'>;
 followup_question: string | null; confirm_text: string | null; warnings: string[];
 is_unsupported: boolean; reject_reason: string | null;
}
export interface SessionUser {
 id: string; role: Role; profile_id: string; name: string; phone: string; consent_required: boolean;
}
export interface Location {
 dong_code: string; address: string; lat: number | null; lng: number | null;
 coordinate_source: 'geocoded'|'gps'|'demo'|'unknown'; mode: 'in_person'|'remote'|'center_supervised';
}
export interface RequestInput {
 client_request_id: string; senior_id: string; requested_by: 'elder'|'guardian'|'center';
 draft_id: string | null; category: Category; scheduled_at: string; duration_minutes: number;
 meeting: Location; need_car: boolean; need_wheelchair: boolean; notes: string; extra_category: Category | null;
}
export interface RequestStatus {
 request_id: string; status: Status; version: number; ondal_id: string | null; eta_at: string | null;
 times: Partial<Record<Status,string>>; timeout_warning: boolean; need_reselect: boolean; no_show_warning: boolean; cancel_reason: string | null;
}
export type ApiResult<T> = { data: T; meta: { request_id: string; server_time: string; draft_id?: string; revision?: number; model_mode?: 'live'|'mock'; need_button_input?: boolean } };
export interface ApiError { error: {code:string;message:string;details:Record<string,unknown>|null}; meta:{request_id:string;server_time:string} }
```

AI12필드의형식검증원장은 `ai_result.schema.json`이며Python/TS반복상수는검증으로일치확인한다.

## 검증 후 구체화한 보충

- 토큰은hash만저장하므로GET상세에서기존원문share_url을복원하지않는다. 생성응답의share_url은1회받고,이후공유버튼은REQUEST-SHARE-TOKEN으로발급한다. 같은요청의이전공유링크는원래TTL까지유지한다. 관리조회는join/share원문토큰목록을반환하지않는다.
- 녹음시작이AI분석보다먼저이므로EVENT는같은transaction으로소유자연결pending ai_draft를예약한다. result_json/generated_at은초기null,model_mode=pending. AI응답성공시live/mock와12필드로변경한다. 이pending은내부저장상태이며AI12필드/status에추가하지않는다.
- draft_generated이벤트는질문응답단계가아니라확인가능한유효초안시점에기록한다. 확정전보완은같은draft_generated이벤트를갱신하고요청확정후동결한다. recording_started/draft_generated는draft별중복금지,상태이벤트는request별중복금지다.
- RequestDetail의ondal은연락허용단계의카드+필요전화로제한하며본인프로필의전체location을재사용하지않는다. 미승인가족연결응답에는senior id/가린이름만있고주소·전화·생년은없다.


## 16시간 구현 기준 보충

원문 P0를 변경/삭제하지 않고 delivery_stage를 실제 순서로 쓴다. common/API/DB 계약은 integration-2026-12-18-v2. API53개, DB16테이블이며 줄인5개 API와5개 테이블의 대응은 api_spec/db_schema에 있다. 메타데이터 한 번의 동 목록/대표좌표로 폼을 채우고 resolveAddress는 순수함수로 유지한다. 별도 주소/지오코딩 API를 만들지 않는다. 좌표가 demo/unknown이면 그 사실을 표시하고 실제 거리 검증이라고 설명하지 않는다.

DB의 availability_json/요청 exclusions_json/시설 facilities_json은 작고 한 소유자 단위로 전체 갱신하는 필드다. 서버 검증과 transaction은 유지한다. 상태시각·KPI 원장은event_logs 하나이며request_events를별도로만들지않는다. 슬롯/제외ID/시설의FK를잃은대신서비스검증이필요함을db_schema에명시했다.

```ts
export interface AcceptRequestBody { status: 'accepted'; eta_at: string; expected_version: number; }
export interface DepartRequestBody { status: 'moving'; expected_version: number; }
```

기존 일반가입·가족승인·역공고·토큰·상호평가·KPI·접근성 등 범위는 그대로다. 단계 구분은 미구현 기능을 삭제/완료 처리하는 근거가 아니다.
