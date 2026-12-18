# FastAPI API 명세 — 16시간 실행판

활성API는53개다. 각route의delivery_stage만보고작업한다. 53개의복제service를만들지말고공통권한·상태·DTO함수를재사용한다. 공통필드/코드/시간/오류는common_spec,기계원장은contracts.json(integration-2026-12-18-v2)이다.

## 복잡성 검토와 통합

| 이전 경로/계약 | v2 처리 | 기능 유지 방식 |
|---|---|---|
|서버STT/TTS/오디오3개|제거|사용자확정브라우저SpeechRecognition/speechSynthesis,실패는버튼/글자|
|GET /api/dongs|META-DEMO.data.dongs로통합|동목록·대표좌표캐시|
|POST /api/addresses/resolve|HTTP제거|프론트주소순수조합+서버좌표/주소재검증;외부지오코딩추가안함|
|나머지53개|유지·단계구분|인증/권한·토큰·가족·공고의구분은기능상필요.무리한범용단일endpoint로합치지않음|

실제핵심G0/G1API부터연결한다. getter/status별명은HTTP계약유지비용이낮고기존Mock변환을줄이므로유지했다. 가입 POST /api/ondals는이미AUTH-REGISTER(role=ondal)로통합된상태다. 핵심외API도요구에서삭제하지않고G2~G4로배정했다.

## 공통

JSON snake_case, `/api` prefix, 성공200 `{data:T,meta:{request_id,server_time}}`,오류 `{error:{code,message,details},meta:{request_id,server_time}}`. 리스트없음[],단일active없음null,삭제도200. 400입력/전이,401세션,403관계권한,404객체/공개토큰,409경합/중복,429제한,500서버,503LLM. 기본422는400으로변환한다. trace request_id와도메인request id를혼동하지않는다.

Bearer 또는 허용된 X-Visit-Token 한 종류만. body actor id는인증근거아님. path토큰은목적/만료검증. 예제 `<...>`는비밀이아닌placeholder다. 전체RequestDetail은관리자권한예제이며온달대기·미승인가족·공유·추천·공고는축소DTO를쓴다. 공개주소/전화/memo/관리·가입토큰반환금지.

수락 accepted body는미래eta_at필수,상태+ETA원자저장. moving body는status/expected_version만으로기존ETA사용;도착place/override_far정책유지. ETA수정은accepted/moving에서미래값만. 과거accepted에ETA없는값을정상시드로만들지않는다.

역할별가입profile: elder{name,birth_year,location,disability?,guardian_phone?,relation?}; ondal{name,birth_year,ondal_type,dong_codes,location,availability_slots,has_car,wheelchair_capable,photo_url(nullable),intro,skills,guardian_consent(청소년필수)}; guardian{name,senior_phone,relation}. center공개가입금지. availability_slots 요청배열은DB의availability_json에저장한다. consent필수항목은common_spec동일.

## 단계별 API 목록

| API ID | Method | Endpoint | 단계 | 호출·권한 |
|---|---|---|---|---|
| SYS-HEALTH | GET | `/api/health` | G0 | 공개 |
| AUTH-CODE | POST | `/api/auth/code` | G0 | 공개 |
| AUTH-LOGIN | POST | `/api/auth/login` | G0 | 공개 |
| AUTH-REGISTER | POST | `/api/auth/register` | G2 | signup_ticket |
| AUTH-ME | GET | `/api/auth/me` | G0 | Bearer |
| AUTH-LOGOUT | POST | `/api/auth/logout` | G0 | Bearer |
| USER-CONSENT | PATCH | `/api/users/{user_id}/consent` | G2 | 본인 Bearer |
| META-DEMO | GET | `/api/meta/demo` | G0 | demo 공개 |
| META-RESET | POST | `/api/meta/reset-demo` | G4 | demo+로컬관리센터 Bearer |
| SENIOR-CREATE | POST | `/api/seniors` | G2 | center Bearer |
| SENIOR-DETAIL | GET | `/api/seniors/{senior_id}` | G1 | 본인/승인보호자/등록센터 |
| SENIOR-UPDATE | PATCH | `/api/seniors/{senior_id}` | G2 | 본인 또는 등록센터 Bearer |
| SENIOR-ACTIVE | GET | `/api/seniors/{senior_id}/active-request` | G1 | 본인/승인보호자/등록센터 |
| SENIOR-REQUESTS | GET | `/api/seniors/{senior_id}/requests` | G1 | 본인/승인보호자/등록센터 |
| CENTER-SENIORS | GET | `/api/centers/{center_id}/seniors` | G2 | 해당 center Bearer |
| ONDAL-PROFILE | GET | `/api/ondals/{ondal_id}/profile` | G1 | 본인;매칭권한자는제한카드 |
| ONDAL-AVAILABILITY | PATCH | `/api/ondals/{ondal_id}/availability` | G3 | 본인 ondal Bearer |
| ONDAL-REQUESTS | GET | `/api/ondals/{ondal_id}/requests` | G1 | 본인 ondal Bearer |
| FAMILY-CREATE | POST | `/api/family/connections` | G2 | guardian Bearer |
| FAMILY-UPDATE | PATCH | `/api/family/connections/{connection_id}` | G2 | 어르신본인 승인/거절;승인당사자해제 |
| FAMILY-LIST | GET | `/api/family/connections` | G2 | elder/guardian Bearer |
| AI-PARSE | POST | `/api/ai/parse-request` | G1 | 본인/승인보호자/등록센터 Bearer |
| AI-CLARIFY | POST | `/api/ai/clarify-request` | G1 | AI-PARSE와동일권한 |
| REQUEST-CREATE | POST | `/api/requests` | G1 | 본인/승인보호자/등록센터 Bearer |
| REQUEST-DETAIL | GET | `/api/requests/{request_id}` | G1 | 관리권자/지정온달/해당X-Visit-Token |
| REQUEST-STATUS | GET | `/api/requests/{request_id}/status` | G1 | REQUEST-DETAIL 동일 |
| REQUEST-RECOMMEND | GET | `/api/requests/{request_id}/recommendations` | G1 | 본인/승인보호자/등록센터/관리토큰 |
| REQUEST-SELECT | POST | `/api/requests/{request_id}/select` | G1 | 요청관리권자 |
| REQUEST-REJECT | POST | `/api/requests/{request_id}/reject` | G1 | declined=지정온달;timeout=관리권자/시스템 |
| REQUEST-RETRY | POST | `/api/requests/{request_id}/retry-matching` | G1 | 요청관리권자 |
| REQUEST-CANCEL | PATCH | `/api/requests/{request_id}/cancel` | G1 | 요청관리권자 |
| REQUEST-ADVANCE | PATCH | `/api/requests/{request_id}/status` | G1 | 지정온달 Bearer |
| REQUEST-ETA | PATCH | `/api/requests/{request_id}/eta` | G1 | 지정온달 Bearer |
| REQUEST-CHECKOUT | PATCH | `/api/requests/{request_id}/checkout` | G1 | 지정온달 Bearer |
| REQUEST-NOSHOW | POST | `/api/requests/{request_id}/no-show` | G3 | 요청관리권자 |
| REQUEST-REVIEW | POST | `/api/requests/{request_id}/reviews` | G3 | 참여어르신/참여온달 Bearer |
| BLOCK-CREATE | POST | `/api/blocks` | G3 | 참여이력있는elder/ondal Bearer |
| BLOCK-LIST | GET | `/api/blocks` | G3 | Bearer |
| BLOCK-DELETE | DELETE | `/api/blocks/{block_id}` | G3 | 설정자 Bearer |
| VISIT-CREATE | POST | `/api/visits` | G2 | 공개 |
| VISIT-MANAGE | GET | `/api/visits/{manage_token}` | G2 | 관리토큰 URL |
| JOIN-TOKEN | POST | `/api/visits/{request_id}/join-token` | G2 | 지정온달 Bearer |
| JOIN-INFO | GET | `/api/join/{join_token}` | G2 | 가입토큰 URL |
| JOIN-SUBMIT | POST | `/api/join/{join_token}` | G2 | 가입토큰+challenge |
| SHARE | GET | `/api/share/{share_token}` | G1 | 공유토큰 URL |
| RECRUIT-CREATE | POST | `/api/requests/{request_id}/recruitment` | G3 | 요청관리권자 |
| RECRUIT-LIST | GET | `/api/ondals/{ondal_id}/recruitments` | G3 | 본인 ondal Bearer |
| RECRUIT-APPLY | POST | `/api/recruitments/{recruitment_id}/applications` | G3 | 본인 ondal Bearer |
| RECRUIT-APPLICANTS | GET | `/api/recruitments/{recruitment_id}/applications` | G3 | 요청관리권자 |
| DASHBOARD | GET | `/api/dashboard/overview` | G4 | center Bearer |
| DASHBOARD-KPI | GET | `/api/dashboard/kpi` | G4 | center Bearer |
| EVENT | POST | `/api/events` | G1 | Bearer |
| REQUEST-SHARE-TOKEN | POST | `/api/requests/{request_id}/share-token` | G1 | 요청관리권자 |

## API별 계약

### SYS-HEALTH — 서버 준비 상태

- `GET /api/health` / G0
- 호출·권한: 공개
- 파라미터/검증: 없음
- 프론트: `신규 api/client`
- 기능: BE-SYS-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "status": "ok",
    "schema_version": 1,
    "demo_mode": true
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### AUTH-CODE — 모의 인증번호 준비

- `POST /api/auth/code` / G0
- 호출·권한: 공개
- 파라미터/검증: body phone
- 프론트: `api/auth.sendCode`
- 기능: COM-AUTH-001
- 오류: 400 INVALID_PHONE; 429 RATE_LIMITED

요청 예:

```json
{
  "phone": "01000000001"
}
```

응답 예:

```json
{
  "data": {
    "challenge_id": "<challenge_uuid>",
    "expires_in": 180,
    "retry_after": 30,
    "demo_code": "0000"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### AUTH-LOGIN — 기존 로그인 또는 가입 티켓

- `POST /api/auth/login` / G0
- 호출·권한: 공개
- 파라미터/검증: body; 새번호 응답은 result=signup_required,signup_ticket,role,expires_in=600 (token/user 없음)
- 프론트: `api/auth.login; SessionProvider.login`
- 기능: BE-AUTH-001 COM-AUTH-002
- 오류: 400 CHALLENGE_EXPIRED; 401 INVALID_CODE; 409 ROLE_MISMATCH; 429 CODE_ATTEMPTS_EXCEEDED

요청 예:

```json
{
  "role": "elder",
  "phone": "01000000001",
  "code": "0000",
  "challenge_id": "<challenge_uuid>"
}
```

응답 예:

```json
{
  "data": {
    "result": "authenticated",
    "access_token": "<session_token>",
    "token_type": "bearer",
    "expires_at": "2026-12-19T05:00:00+09:00",
    "user": {
      "id": "11111111-1111-4111-8111-111111111111",
      "role": "elder",
      "profile_id": "22222222-2222-4222-8222-222222222222",
      "name": "샘플어르신01",
      "phone": "01000000001",
      "consent_required": false
    }
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### AUTH-REGISTER — 역할별 직접 가입

- `POST /api/auth/register` / G2
- 호출·권한: signup_ticket
- 파라미터/검증: role별 profile는 아래 계약; center 공개가입 금지
- 프론트: `신규 signup API; JoinPage는 JOIN-SUBMIT 사용`
- 기능: BE-AUTH-002 BE-USR-003 SIGNUP-DIRECT-ELDER SIGNUP-DIRECT-ONDAL SIGNUP-DIRECT-GUARD
- 오류: 400 CONSENT_REQUIRED; 401 INVALID_SIGNUP_TICKET; 403 CENTER_SIGNUP_FORBIDDEN; 409 PHONE_ALREADY_EXISTS

요청 예:

```json
{
  "signup_ticket": "<signup_ticket>",
  "role": "elder",
  "consent": {
    "privacy": true,
    "matching_share": true,
    "location_activity": false,
    "notify": false,
    "version": "demo-v1"
  },
  "profile": {
    "name": "샘플어르신01",
    "birth_year": 1950,
    "location": {
      "dong_code": "demo-haengun",
      "address": "샘플동 시연길 1",
      "lat": 37.4815,
      "lng": 126.9565,
      "coordinate_source": "demo",
      "mode": "in_person"
    },
    "disability": null,
    "guardian_phone": null,
    "relation": null
  }
}
```

응답 예:

```json
{
  "data": {
    "result": "authenticated",
    "access_token": "<session_token>",
    "token_type": "bearer",
    "expires_at": "2026-12-19T05:00:00+09:00",
    "user": {
      "id": "11111111-1111-4111-8111-111111111111",
      "role": "elder",
      "profile_id": "22222222-2222-4222-8222-222222222222",
      "name": "샘플어르신01",
      "phone": "01000000001",
      "consent_required": false
    }
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### AUTH-ME — 세션 복원

- `GET /api/auth/me` / G0
- 호출·권한: Bearer
- 파라미터/검증: 없음
- 프론트: `SessionProvider.loadUser 대체`
- 기능: COM-AUTH-002
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "id": "11111111-1111-4111-8111-111111111111",
    "role": "elder",
    "profile_id": "22222222-2222-4222-8222-222222222222",
    "name": "샘플어르신01",
    "phone": "01000000001",
    "consent_required": false
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### AUTH-LOGOUT — 세션 폐기

- `POST /api/auth/logout` / G0
- 호출·권한: Bearer
- 파라미터/검증: 없음
- 프론트: `SessionProvider.logout`
- 기능: COM-AUTH-005
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{}
```

응답 예:

```json
{
  "data": {
    "deleted": true
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### USER-CONSENT — 첫 로그인 동의 저장

- `PATCH /api/users/{user_id}/consent` / G2
- 호출·권한: 본인 Bearer
- 파라미터/검증: path user_id UUID
- 프론트: `api/people.saveConsent`
- 기능: BE-AUTH-003 COM-AUTH-003 SIGNUP-PROXY-002
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "consent": {
    "privacy": true,
    "matching_share": true,
    "location_activity": false,
    "notify": false,
    "version": "demo-v1"
  }
}
```

응답 예:

```json
{
  "data": {
    "consented_at": "2026-12-18T17:00:00+09:00",
    "consent_required": false
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### META-DEMO — 시연 계정·역할·카테고리

- `GET /api/meta/demo` / G0
- 호출·권한: demo 공개
- 파라미터/검증: 카테고리·시연 계정·동/대표좌표를 한 번 조회하고 캐시. 외부 지오코딩 아님.
- 프론트: `api/auth.listDemoAccounts; CategoryPicker`
- 기능: BE-SYS-002 ADM-MAP-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "accounts": [
      {
        "name": "샘플어르신01",
        "phone": "01000000001",
        "role": "elder"
      }
    ],
    "categories": [
      "hospital",
      "shopping",
      "device",
      "welfare_center",
      "housework",
      "companion",
      "vehicle",
      "first_visit"
    ],
    "poll_ms": 2000,
    "dongs": [
      {
        "code": "demo-haengun",
        "name": "샘플동",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo"
      }
    ]
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### META-RESET — 시연 초기화

- `POST /api/meta/reset-demo` / G4
- 호출·권한: demo+로컬관리센터 Bearer
- 파라미터/검증: APP_ENV=demo+ALLOW_DEMO_RESET=true+루프백 접속; 전세션폐기
- 프론트: `api/auth.resetDemo`
- 기능: BE-SYS-003
- 오류: 403 DEMO_RESET_FORBIDDEN; 400 CONFIRM_REQUIRED; 500 RESET_FAILED

요청 예:

```json
{
  "confirm": true
}
```

응답 예:

```json
{
  "data": {
    "reset": true,
    "counts": {
      "seniors": 10,
      "ondals": 20,
      "requests": 200
    },
    "sessions_revoked": true
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### SENIOR-CREATE — 센터 대리 등록

- `POST /api/seniors` / G2
- 호출·권한: center Bearer
- 파라미터/검증: 등록센터는세션에서; 중복반환은같은센터권한일때만,타인정보반환금지
- 프론트: `api/center.registerElder`
- 기능: BE-USR-001 SIGNUP-PROXY-001 ADM-REG-001
- 오류: 400 EMERGENCY_CONTACT_REQUIRED; 409 DUPLICATE_SENIOR; 403 FORBIDDEN

요청 예:

```json
{
  "name": "샘플어르신11",
  "birth_year": 1950,
  "phone": null,
  "location": {
    "dong_code": "demo-haengun",
    "address": "샘플동 시연길 1",
    "lat": 37.4815,
    "lng": 126.9565,
    "coordinate_source": "demo",
    "mode": "in_person"
  },
  "emergency_contact": {
    "name": "샘플가족",
    "phone": "01000000901",
    "relation": "자녀"
  },
  "id_checked": true
}
```

응답 예:

```json
{
  "data": {
    "senior": {
      "id": "22222222-2222-4222-8222-222222222222",
      "user_id": null,
      "name": "샘플어르신01",
      "birth_year": 1950,
      "contact_phone": "01000000001",
      "location": {
        "dong_code": "demo-haengun",
        "address": "샘플동 시연길 1",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo",
        "mode": "in_person"
      },
      "disability": null,
      "emergency_contact": null,
      "signup_path": "proxy",
      "registered_center_id": null,
      "join_helper_id": null,
      "consented_at": null
    },
    "connection_status": "pending"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### SENIOR-DETAIL — 어르신 정보

- `GET /api/seniors/{senior_id}` / G1
- 호출·권한: 본인/승인보호자/등록센터
- 파라미터/검증: path senior_id
- 프론트: `api/people.getElder`
- 기능: ELD-HOME-001 SIGNUP-PROXY-002
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "id": "22222222-2222-4222-8222-222222222222",
    "user_id": "11111111-1111-4111-8111-111111111111",
    "name": "샘플어르신01",
    "birth_year": 1950,
    "contact_phone": "01000000001",
    "location": {
      "dong_code": "demo-haengun",
      "address": "샘플동 시연길 1",
      "lat": 37.4815,
      "lng": 126.9565,
      "coordinate_source": "demo",
      "mode": "in_person"
    },
    "disability": null,
    "emergency_contact": null,
    "signup_path": "direct",
    "registered_center_id": null,
    "join_helper_id": null,
    "consented_at": "2026-12-18T17:00:00+09:00"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### SENIOR-UPDATE — 본인 정보 정정

- `PATCH /api/seniors/{senior_id}` / G2
- 호출·권한: 본인 또는 등록센터 Bearer
- 파라미터/검증: phone·user_id·signup_path 변경금지; 가입토큰은JOIN-SUBMIT로
- 프론트: `api/people.updateElderInfo; EditInfo`
- 기능: SIGNUP-PROXY-002 SIGNUP-VISIT-002
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "name": "샘플어르신01",
  "birth_year": 1950,
  "location": {
    "dong_code": "demo-haengun",
    "address": "샘플동 시연길 1",
    "lat": 37.4815,
    "lng": 126.9565,
    "coordinate_source": "demo",
    "mode": "in_person"
  }
}
```

응답 예:

```json
{
  "data": {
    "id": "22222222-2222-4222-8222-222222222222",
    "user_id": "11111111-1111-4111-8111-111111111111",
    "name": "샘플어르신01",
    "birth_year": 1950,
    "contact_phone": "01000000001",
    "location": {
      "dong_code": "demo-haengun",
      "address": "샘플동 시연길 1",
      "lat": 37.4815,
      "lng": 126.9565,
      "coordinate_source": "demo",
      "mode": "in_person"
    },
    "disability": null,
    "emergency_contact": null,
    "signup_path": "direct",
    "registered_center_id": null,
    "join_helper_id": null,
    "consented_at": "2026-12-18T17:00:00+09:00"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### SENIOR-ACTIVE — 진행 요청

- `GET /api/seniors/{senior_id}/active-request` / G1
- 호출·권한: 본인/승인보호자/등록센터
- 파라미터/검증: 없으면data=null
- 프론트: `ElderPage 현재선택 최적화 가능`
- 기능: BE-USR-002 ELD-HOME-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "id": "44444444-4444-4444-8444-444444444444",
    "senior_id": "22222222-2222-4222-8222-222222222222",
    "ondal_id": null,
    "requested_by": "elder",
    "created_by_user_id": "11111111-1111-4111-8111-111111111111",
    "category": "hospital",
    "scheduled_at": "2026-12-19T10:00:00+09:00",
    "duration_minutes": 60,
    "meeting": {
      "dong_code": "demo-haengun",
      "address": "샘플동 시연길 1",
      "lat": 37.4815,
      "lng": 126.9565,
      "coordinate_source": "demo",
      "mode": "in_person"
    },
    "need_car": false,
    "need_wheelchair": false,
    "notes": "천천히 동행해 주세요.",
    "extra_category": null,
    "status": "waiting",
    "version": 1,
    "created_at": "2026-12-18T17:05:00+09:00",
    "selected_at": null,
    "eta_at": null,
    "times": {
      "waiting": "2026-12-18T17:05:00+09:00"
    },
    "arrived_place": null,
    "condition": null,
    "memo": "",
    "cancel_reason": null,
    "draft_id": "88888888-8888-4888-8888-888888888888",
    "senior": {
      "id": "22222222-2222-4222-8222-222222222222",
      "user_id": "11111111-1111-4111-8111-111111111111",
      "name": "샘플어르신01",
      "birth_year": 1950,
      "contact_phone": "01000000001",
      "location": {
        "dong_code": "demo-haengun",
        "address": "샘플동 시연길 1",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo",
        "mode": "in_person"
      },
      "disability": null,
      "emergency_contact": null,
      "signup_path": "direct",
      "registered_center_id": null,
      "join_helper_id": null,
      "consented_at": "2026-12-18T17:00:00+09:00"
    },
    "ondal": null
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### SENIOR-REQUESTS — 요청·평가 이력

- `GET /api/seniors/{senior_id}/requests` / G1
- 호출·권한: 본인/승인보호자/등록센터
- 파라미터/검증: query limit int1~100 default20, cursor UUID optional; created_at DESC,id tie
- 프론트: `api/requests.listElderRequests`
- 기능: FAM-HOME-001 ELD-RAT-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": [
    {
      "id": "44444444-4444-4444-8444-444444444444",
      "senior_id": "22222222-2222-4222-8222-222222222222",
      "ondal_id": null,
      "requested_by": "elder",
      "created_by_user_id": "11111111-1111-4111-8111-111111111111",
      "category": "hospital",
      "scheduled_at": "2026-12-19T10:00:00+09:00",
      "duration_minutes": 60,
      "meeting": {
        "dong_code": "demo-haengun",
        "address": "샘플동 시연길 1",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo",
        "mode": "in_person"
      },
      "need_car": false,
      "need_wheelchair": false,
      "notes": "천천히 동행해 주세요.",
      "extra_category": null,
      "status": "waiting",
      "version": 1,
      "created_at": "2026-12-18T17:05:00+09:00",
      "selected_at": null,
      "eta_at": null,
      "times": {
        "waiting": "2026-12-18T17:05:00+09:00"
      },
      "arrived_place": null,
      "condition": null,
      "memo": "",
      "cancel_reason": null,
      "draft_id": "88888888-8888-4888-8888-888888888888",
      "senior": {
        "id": "22222222-2222-4222-8222-222222222222",
        "user_id": "11111111-1111-4111-8111-111111111111",
        "name": "샘플어르신01",
        "birth_year": 1950,
        "contact_phone": "01000000001",
        "location": {
          "dong_code": "demo-haengun",
          "address": "샘플동 시연길 1",
          "lat": 37.4815,
          "lng": 126.9565,
          "coordinate_source": "demo",
          "mode": "in_person"
        },
        "disability": null,
        "emergency_contact": null,
        "signup_path": "direct",
        "registered_center_id": null,
        "join_helper_id": null,
        "consented_at": "2026-12-18T17:00:00+09:00"
      },
      "ondal": null
    }
  ],
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### CENTER-SENIORS — 등록 어르신 목록

- `GET /api/centers/{center_id}/seniors` / G2
- 호출·권한: 해당 center Bearer
- 파라미터/검증: path center_id, limit/cursor 동일
- 프론트: `api/center.listRegisteredElders`
- 기능: ADM-REG-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": [
    {
      "id": "22222222-2222-4222-8222-222222222222",
      "user_id": "11111111-1111-4111-8111-111111111111",
      "name": "샘플어르신01",
      "birth_year": 1950,
      "contact_phone": "01000000001",
      "location": {
        "dong_code": "demo-haengun",
        "address": "샘플동 시연길 1",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo",
        "mode": "in_person"
      },
      "disability": null,
      "emergency_contact": null,
      "signup_path": "direct",
      "registered_center_id": null,
      "join_helper_id": null,
      "consented_at": "2026-12-18T17:00:00+09:00"
    }
  ],
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### ONDAL-PROFILE — 온달 프로필

- `GET /api/ondals/{ondal_id}/profile` / G1
- 호출·권한: 본인;매칭권한자는제한카드
- 파라미터/검증: profile 상세수정은본인만; phone 비공개
- 프론트: `api/people.getOndal`
- 기능: BE-OND-002 OND-PRF-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "id": "33333333-3333-4333-8333-333333333333",
    "user_id": "99999999-9999-4999-8999-999999999999",
    "name": "샘플온달01",
    "ondal_type": "adult",
    "birth_year": 1995,
    "skills": [
      "hospital",
      "companion"
    ],
    "has_car": false,
    "wheelchair_capable": false,
    "active": true,
    "approval_status": "approved",
    "verification_level": "demo_verified",
    "photo_url": null,
    "intro": "시연용 소개",
    "ondal_index": 80.0,
    "help_count": 10,
    "rating_avg": 4.5,
    "rating_count": 10,
    "location": {
      "dong_code": "demo-haengun",
      "address": "샘플동 시연길 1",
      "lat": 37.4815,
      "lng": 126.9565,
      "coordinate_source": "demo",
      "mode": "in_person"
    },
    "category_experience": {
      "hospital": 8,
      "companion": 2
    }
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### ONDAL-AVAILABILITY — 활동 조건 저장

- `PATCH /api/ondals/{ondal_id}/availability` / G3
- 호출·권한: 본인 ondal Bearer
- 파라미터/검증: 전체슬롯교체; 진행활동과불일치하면409 conflicts명시
- 프론트: `신규 profile 수정`
- 기능: BE-OND-003 OND-PRF-002
- 오류: 400 INVALID_AVAILABILITY; 403 FORBIDDEN; 409 ACTIVE_REQUEST_CONFLICT

요청 예:

```json
{
  "active": true,
  "dong_codes": [
    "demo-haengun"
  ],
  "slots": [
    {
      "weekday": 0,
      "start_time": "09:00",
      "end_time": "18:00"
    }
  ],
  "has_car": false,
  "wheelchair_capable": false
}
```

응답 예:

```json
{
  "data": {
    "ondal": {
      "id": "33333333-3333-4333-8333-333333333333",
      "user_id": "99999999-9999-4999-8999-999999999999",
      "name": "샘플온달01",
      "ondal_type": "adult",
      "birth_year": 1995,
      "skills": [
        "hospital",
        "companion"
      ],
      "has_car": false,
      "wheelchair_capable": false,
      "active": true,
      "approval_status": "approved",
      "verification_level": "demo_verified",
      "photo_url": null,
      "intro": "시연용 소개",
      "ondal_index": 80.0,
      "help_count": 10,
      "rating_avg": 4.5,
      "rating_count": 10,
      "location": {
        "dong_code": "demo-haengun",
        "address": "샘플동 시연길 1",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo",
        "mode": "in_person"
      },
      "category_experience": {
        "hospital": 8,
        "companion": 2
      }
    },
    "slots": [
      {
        "weekday": 0,
        "start_time": "09:00",
        "end_time": "18:00"
      }
    ],
    "conflicts": []
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### ONDAL-REQUESTS — 지정 요청 목록

- `GET /api/ondals/{ondal_id}/requests` / G1
- 호출·권한: 본인 ondal Bearer
- 파라미터/검증: status optional Status,limit/cursor; 응답은단계별민감정보제거
- 프론트: `api/requests.listOndalRequests`
- 기능: BE-OND-001 OND-HOME-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": [
    {
      "id": "44444444-4444-4444-8444-444444444444",
      "senior_id": "22222222-2222-4222-8222-222222222222",
      "ondal_id": null,
      "requested_by": "elder",
      "created_by_user_id": null,
      "category": "hospital",
      "scheduled_at": "2026-12-19T10:00:00+09:00",
      "duration_minutes": 60,
      "meeting": {
        "dong_code": "demo-haengun",
        "address": "샘플동 시연길 1",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo",
        "mode": "in_person"
      },
      "need_car": false,
      "need_wheelchair": false,
      "notes": "천천히 동행해 주세요.",
      "extra_category": null,
      "status": "waiting",
      "version": 1,
      "created_at": "2026-12-18T17:05:00+09:00",
      "selected_at": null,
      "eta_at": null,
      "times": {
        "waiting": "2026-12-18T17:05:00+09:00"
      },
      "arrived_place": null,
      "condition": null,
      "memo": "",
      "cancel_reason": null,
      "draft_id": "88888888-8888-4888-8888-888888888888",
      "senior": {
        "id": "22222222-2222-4222-8222-222222222222",
        "display_name": "샘○어르신"
      },
      "ondal": null
    }
  ],
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### FAMILY-CREATE — 보호자 연결 요청

- `POST /api/family/connections` / G2
- 호출·권한: guardian Bearer
- 파라미터/검증: guardian_id body없음;기존값전달시본인일치검사
- 프론트: `신규 guardian API`
- 기능: BE-FAM-002 SIGNUP-DIRECT-GUARD
- 오류: 404 SENIOR_NOT_FOUND; 409 CONNECTION_EXISTS; 403 FORBIDDEN

요청 예:

```json
{
  "senior_phone": "01000000001",
  "relation": "자녀"
}
```

응답 예:

```json
{
  "data": {
    "id": "66666666-6666-4666-8666-666666666666",
    "guardian_user_id": "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
    "senior_id": "22222222-2222-4222-8222-222222222222",
    "relation": "자녀",
    "status": "pending",
    "expires_at": "2026-12-19T17:00:00+09:00"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### FAMILY-UPDATE — 승인·거절·해제

- `PATCH /api/family/connections/{connection_id}` / G2
- 호출·권한: 어르신본인 승인/거절;승인당사자해제
- 파라미터/검증: action approve/reject/revoke; approve/reject는pending·미만료
- 프론트: `신규 ElderPage 연결카드`
- 기능: BE-FAM-003 ELD-FAM-001
- 오류: 403 FORBIDDEN; 404 NOT_FOUND; 409 CONNECTION_EXPIRED

요청 예:

```json
{
  "action": "approve"
}
```

응답 예:

```json
{
  "data": {
    "id": "66666666-6666-4666-8666-666666666666",
    "guardian_user_id": "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
    "senior_id": "22222222-2222-4222-8222-222222222222",
    "relation": "자녀",
    "status": "approved",
    "expires_at": "2026-12-19T17:00:00+09:00"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### FAMILY-LIST — 본인 관련 연결 조회

- `GET /api/family/connections` / G2
- 호출·권한: elder/guardian Bearer
- 파라미터/검증: query status optional pending/approved/...;guardian는승인전senior상세제거
- 프론트: `api/people.listLinkedElders 어댑터가 approved senior배열추출`
- 기능: BE-FAM-004 FAM-HOME-001 ELD-FAM-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": [
    {
      "id": "66666666-6666-4666-8666-666666666666",
      "guardian_user_id": "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
      "senior_id": "22222222-2222-4222-8222-222222222222",
      "relation": "자녀",
      "status": "pending",
      "expires_at": "2026-12-19T17:00:00+09:00",
      "senior": {
        "id": "22222222-2222-4222-8222-222222222222",
        "display_name": "샘○어르신"
      }
    }
  ],
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### AI-PARSE — 요청 분석

- `POST /api/ai/parse-request` / G1
- 호출·권한: 본인/승인보호자/등록센터 Bearer
- 파라미터/검증: 현재시각/사용자기본정보는서버주입;data는정확히12필드;meta.draft_id/model_mode 추가
- 프론트: `api/requests.draftFromSpeech`
- 기능: BE-AI-001 AI-02 ELD-REQ-002
- 오류: 400 INVALID_TEXT; 403 FORBIDDEN; 503 AI_TIMEOUT_OR_INVALID_OUTPUT

요청 예:

```json
{
  "raw_text": "내일 오전10시 샘플의원에 같이 가 주세요",
  "senior_id": "22222222-2222-4222-8222-222222222222",
  "client_draft_id": "88888888-8888-4888-8888-888888888888"
}
```

응답 예:

```json
{
  "data": {
    "category": "hospital",
    "datetime": "2026-12-19T10:00:00+09:00",
    "place": "샘플의원 정문",
    "need_car": false,
    "need_wheelchair": false,
    "notes": "천천히 동행해 주세요.",
    "missing_fields": [],
    "followup_question": null,
    "confirm_text": "내일 오전 10시 샘플의원 정문에서 병원 동행을 부탁드릴까요? 차량과 휠체어는 필요하지 않아요.",
    "warnings": [],
    "is_unsupported": false,
    "reject_reason": null
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00",
    "draft_id": "88888888-8888-4888-8888-888888888888",
    "revision": 1,
    "model_mode": "live"
  }
}
```

### AI-CLARIFY — 요청 보완

- `POST /api/ai/clarify-request` / G1
- 호출·권한: AI-PARSE와동일권한
- 파라미터/검증: 서버저장draft와prev_request일치검사;revision은meta;3회넘으면입력대체
- 프론트: `신규 clarify API; NewRequest`
- 기능: BE-AI-002 AI-03 ELD-REQ-005
- 오류: 400 INVALID_PREVIOUS_DRAFT; 409 DRAFT_REVISION_CONFLICT; 503 AI_TIMEOUT_OR_INVALID_OUTPUT

요청 예:

```json
{
  "draft_id": "88888888-8888-4888-8888-888888888888",
  "prev_request": {
    "category": "hospital",
    "datetime": "2026-12-19T10:00:00+09:00",
    "place": "샘플의원 정문",
    "need_car": false,
    "need_wheelchair": false,
    "notes": "천천히 동행해 주세요.",
    "missing_fields": [],
    "followup_question": null,
    "confirm_text": "내일 오전 10시 샘플의원 정문에서 병원 동행을 부탁드릴까요? 차량과 휠체어는 필요하지 않아요.",
    "warnings": [],
    "is_unsupported": false,
    "reject_reason": null
  },
  "reply_text": "차는 필요 없어요"
}
```

응답 예:

```json
{
  "data": {
    "category": "hospital",
    "datetime": "2026-12-19T10:00:00+09:00",
    "place": "샘플의원 정문",
    "need_car": false,
    "need_wheelchair": false,
    "notes": "천천히 동행해 주세요.",
    "missing_fields": [],
    "followup_question": null,
    "confirm_text": "내일 오전 10시 샘플의원 정문에서 병원 동행을 부탁드릴까요? 차량과 휠체어는 필요하지 않아요.",
    "warnings": [],
    "is_unsupported": false,
    "reject_reason": null
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00",
    "draft_id": "88888888-8888-4888-8888-888888888888",
    "revision": 1,
    "model_mode": "live"
  }
}
```

### REQUEST-CREATE — 본인·보호자·센터 요청 확정

- `POST /api/requests` / G1
- 호출·권한: 본인/승인보호자/등록센터 Bearer
- 파라미터/검증: 방문applicant는VISIT-CREATE;client_request_id 재전송은동일내용기존결과,다른내용409
- 프론트: `api/requests.createRequest`
- 기능: BE-REQ-001 ELD-CFM-002 FAM-REQ-001 ADM-REQ-001
- 오류: 400 MISSING_FIELDS_OR_UNSUPPORTED; 403 FORBIDDEN; 409 ACTIVE_REQUEST_EXISTS

요청 예:

```json
{
  "client_request_id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "senior_id": "22222222-2222-4222-8222-222222222222",
  "requested_by": "elder",
  "draft_id": "88888888-8888-4888-8888-888888888888",
  "category": "hospital",
  "scheduled_at": "2026-12-19T10:00:00+09:00",
  "duration_minutes": 60,
  "meeting": {
    "dong_code": "demo-haengun",
    "address": "샘플동 시연길 1",
    "lat": 37.4815,
    "lng": 126.9565,
    "coordinate_source": "demo",
    "mode": "in_person"
  },
  "need_car": false,
  "need_wheelchair": false,
  "notes": "천천히 동행해 주세요.",
  "extra_category": null
}
```

응답 예:

```json
{
  "data": {
    "request": {
      "id": "44444444-4444-4444-8444-444444444444",
      "senior_id": "22222222-2222-4222-8222-222222222222",
      "ondal_id": null,
      "requested_by": "elder",
      "created_by_user_id": "11111111-1111-4111-8111-111111111111",
      "category": "hospital",
      "scheduled_at": "2026-12-19T10:00:00+09:00",
      "duration_minutes": 60,
      "meeting": {
        "dong_code": "demo-haengun",
        "address": "샘플동 시연길 1",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo",
        "mode": "in_person"
      },
      "need_car": false,
      "need_wheelchair": false,
      "notes": "천천히 동행해 주세요.",
      "extra_category": null,
      "status": "waiting",
      "version": 1,
      "created_at": "2026-12-18T17:05:00+09:00",
      "selected_at": null,
      "eta_at": null,
      "times": {
        "waiting": "2026-12-18T17:05:00+09:00"
      },
      "arrived_place": null,
      "condition": null,
      "memo": "",
      "cancel_reason": null,
      "draft_id": "88888888-8888-4888-8888-888888888888",
      "senior": {
        "id": "22222222-2222-4222-8222-222222222222",
        "user_id": "11111111-1111-4111-8111-111111111111",
        "name": "샘플어르신01",
        "birth_year": 1950,
        "contact_phone": "01000000001",
        "location": {
          "dong_code": "demo-haengun",
          "address": "샘플동 시연길 1",
          "lat": 37.4815,
          "lng": 126.9565,
          "coordinate_source": "demo",
          "mode": "in_person"
        },
        "disability": null,
        "emergency_contact": null,
        "signup_path": "direct",
        "registered_center_id": null,
        "join_helper_id": null,
        "consented_at": "2026-12-18T17:00:00+09:00"
      },
      "ondal": null
    },
    "share_url": "/share/<share_token>"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### REQUEST-DETAIL — 요청 상세

- `GET /api/requests/{request_id}` / G1
- 호출·권한: 관리권자/지정온달/해당X-Visit-Token
- 파라미터/검증: path request_id;공개share토큰사용불가;DTO권한별필드제거
- 프론트: `toDetail의서버대체; 신규 getRequest`
- 기능: OND-REQ-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "id": "44444444-4444-4444-8444-444444444444",
    "senior_id": "22222222-2222-4222-8222-222222222222",
    "ondal_id": null,
    "requested_by": "elder",
    "created_by_user_id": "11111111-1111-4111-8111-111111111111",
    "category": "hospital",
    "scheduled_at": "2026-12-19T10:00:00+09:00",
    "duration_minutes": 60,
    "meeting": {
      "dong_code": "demo-haengun",
      "address": "샘플동 시연길 1",
      "lat": 37.4815,
      "lng": 126.9565,
      "coordinate_source": "demo",
      "mode": "in_person"
    },
    "need_car": false,
    "need_wheelchair": false,
    "notes": "천천히 동행해 주세요.",
    "extra_category": null,
    "status": "waiting",
    "version": 1,
    "created_at": "2026-12-18T17:05:00+09:00",
    "selected_at": null,
    "eta_at": null,
    "times": {
      "waiting": "2026-12-18T17:05:00+09:00"
    },
    "arrived_place": null,
    "condition": null,
    "memo": "",
    "cancel_reason": null,
    "draft_id": "88888888-8888-4888-8888-888888888888",
    "senior": {
      "id": "22222222-2222-4222-8222-222222222222",
      "user_id": "11111111-1111-4111-8111-111111111111",
      "name": "샘플어르신01",
      "birth_year": 1950,
      "contact_phone": "01000000001",
      "location": {
        "dong_code": "demo-haengun",
        "address": "샘플동 시연길 1",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo",
        "mode": "in_person"
      },
      "disability": null,
      "emergency_contact": null,
      "signup_path": "direct",
      "registered_center_id": null,
      "join_helper_id": null,
      "consented_at": "2026-12-18T17:00:00+09:00"
    },
    "ondal": null
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### REQUEST-STATUS — 상태·ETA·시간초과

- `GET /api/requests/{request_id}/status` / G1
- 호출·권한: REQUEST-DETAIL 동일
- 파라미터/검증: 2초poll;10분지정해제preflight·경고계산·server_time
- 프론트: `useLive; api/requests 조회계열`
- 기능: BE-STS-001 ELD-STS-001 FAM-HOME-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "request_id": "44444444-4444-4444-8444-444444444444",
    "status": "waiting",
    "version": 1,
    "ondal_id": null,
    "eta_at": null,
    "times": {
      "waiting": "2026-12-18T17:05:00+09:00"
    },
    "timeout_warning": false,
    "need_reselect": true,
    "no_show_warning": false,
    "cancel_reason": null
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### REQUEST-RECOMMEND — 최대3명 추천

- `GET /api/requests/{request_id}/recommendations` / G1
- 호출·권한: 본인/승인보호자/등록센터/관리토큰
- 파라미터/검증: waiting에서만;없으면[];개인연락처제외
- 프론트: `api/requests.listRecommendations`
- 기능: BE-MAT-001 ELD-MAT-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": [
    {
      "ondal": {
        "id": "33333333-3333-4333-8333-333333333333",
        "name": "샘플온달01",
        "ondal_type": "adult",
        "skills": [
          "hospital",
          "companion"
        ],
        "has_car": false,
        "wheelchair_capable": false,
        "approval_status": "approved",
        "verification_level": "demo_verified",
        "photo_url": null,
        "intro": "시연용 소개",
        "ondal_index": 80.0,
        "help_count": 10,
        "rating_avg": 4.5,
        "rating_count": 10,
        "category_experience": {
          "hospital": 8,
          "companion": 2
        }
      },
      "distance_km": 0.5,
      "score": 75.67,
      "reasons": [
        "500m 거리",
        "동일 도움 경험 8회"
      ],
      "badges": [
        "시연 검증"
      ],
      "recommended_at": "2026-12-18T17:05:01+09:00"
    }
  ],
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:01+09:00"
  }
}
```

### REQUEST-SELECT — 후보·역공고 지원자 지정

- `POST /api/requests/{request_id}/select` / G1
- 호출·권한: 요청관리권자
- 파라미터/검증: source recommendation/recruitment;후자는활성지원확인·공고마감
- 프론트: `api/requests.assignOndal`
- 기능: BE-MAT-002 ELD-MAT-002 ELD-MAT-003
- 오류: 400 CANDIDATE_INELIGIBLE; 403 FORBIDDEN; 409 STATE_OR_VERSION_CONFLICT

요청 예:

```json
{
  "ondal_id": "33333333-3333-4333-8333-333333333333",
  "source": "recommendation",
  "expected_version": 1
}
```

응답 예:

```json
{
  "data": {
    "request_id": "44444444-4444-4444-8444-444444444444",
    "status": "waiting",
    "version": 2,
    "ondal_id": "33333333-3333-4333-8333-333333333333",
    "eta_at": null,
    "times": {
      "waiting": "2026-12-18T17:05:00+09:00"
    },
    "timeout_warning": false,
    "need_reselect": false,
    "no_show_warning": false,
    "cancel_reason": null
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### REQUEST-REJECT — 거절·무응답 해제

- `POST /api/requests/{request_id}/reject` / G1
- 호출·권한: declined=지정온달;timeout=관리권자/시스템
- 파라미터/검증: timeout은10분검증필수;지정해제waiting유지
- 프론트: `api/requests.declineRequest / releaseOndal`
- 기능: BE-MAT-003 OND-REQ-003
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "reason": "declined",
  "expected_version": 1
}
```

응답 예:

```json
{
  "data": {
    "request_id": "44444444-4444-4444-8444-444444444444",
    "status": "waiting",
    "version": 2,
    "ondal_id": null,
    "eta_at": null,
    "times": {
      "waiting": "2026-12-18T17:05:00+09:00"
    },
    "timeout_warning": false,
    "need_reselect": true,
    "no_show_warning": false,
    "cancel_reason": null,
    "excluded_ondal_ids": [
      "33333333-3333-4333-8333-333333333333"
    ]
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### REQUEST-RETRY — 제외 후보 재검색

- `POST /api/requests/{request_id}/retry-matching` / G1
- 호출·권한: 요청관리권자
- 파라미터/검증: waiting·미지정만;거절/timeout제외목록만비움,차단해제아님
- 프론트: `api/requests.searchAgain`
- 기능: ELD-MAT-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "expected_version": 1
}
```

응답 예:

```json
{
  "data": {
    "status": {
      "request_id": "44444444-4444-4444-8444-444444444444",
      "status": "waiting",
      "version": 1,
      "ondal_id": null,
      "eta_at": null,
      "times": {
        "waiting": "2026-12-18T17:05:00+09:00"
      },
      "timeout_warning": false,
      "need_reselect": true,
      "no_show_warning": false,
      "cancel_reason": null
    },
    "recommendations": [
      {
        "ondal": {
          "id": "33333333-3333-4333-8333-333333333333",
          "name": "샘플온달01",
          "ondal_type": "adult",
          "skills": [
            "hospital",
            "companion"
          ],
          "has_car": false,
          "wheelchair_capable": false,
          "approval_status": "approved",
          "verification_level": "demo_verified",
          "photo_url": null,
          "intro": "시연용 소개",
          "ondal_index": 80.0,
          "help_count": 10,
          "rating_avg": 4.5,
          "rating_count": 10,
          "category_experience": {
            "hospital": 8,
            "companion": 2
          }
        },
        "distance_km": 0.5,
        "score": 75.67,
        "reasons": [
          "500m 거리",
          "동일 도움 경험 8회"
        ],
        "badges": [
          "시연 검증"
        ],
        "recommended_at": "2026-12-18T17:05:01+09:00"
      }
    ]
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:01+09:00"
  }
}
```

### REQUEST-CANCEL — 대기 요청 취소

- `PATCH /api/requests/{request_id}/cancel` / G1
- 호출·권한: 요청관리권자
- 파라미터/검증: waiting만,공고닫기·토큰가입폐기
- 프론트: `api/requests.cancelRequest`
- 기능: BE-STS-002 ELD-STS-002
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "reason": "requester_canceled",
  "expected_version": 1
}
```

응답 예:

```json
{
  "data": {
    "request_id": "44444444-4444-4444-8444-444444444444",
    "status": "canceled",
    "version": 2,
    "ondal_id": null,
    "eta_at": null,
    "times": {
      "waiting": "2026-12-18T17:05:00+09:00"
    },
    "timeout_warning": false,
    "need_reselect": true,
    "no_show_warning": false,
    "cancel_reason": "requester_canceled"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### REQUEST-ADVANCE — 수락·출발·도착

- `PATCH /api/requests/{request_id}/status` / G1
- 호출·권한: 지정온달 Bearer
- 파라미터/검증: status=accepted는 미래 eta_at 필수, 지정온달/버전 확인 후 수락과 ETA를 한 transaction에 저장. status=moving은 기존 ETA를 유지하며 ETA 재입력을 요구하지 않음. status=arrived는 place/override_far 검증.
- 프론트: `api/requests.acceptRequest(id,ondalId,etaAt,version); departRequest(id,ondalId,version); arriveRequest`
- 기능: BE-ACT-001 OND-REQ-002 OND-ACT-001 OND-ACT-002
- 오류: 400 INVALID_TRANSITION_OR_ETA; 403 FORBIDDEN; 409 VERSION_OR_TIME_CONFLICT

요청 예:

```json
{
  "status": "accepted",
  "eta_at": "2026-12-19T09:50:00+09:00",
  "place": null,
  "override_far": false,
  "expected_version": 1
}
```

응답 예:

```json
{
  "data": {
    "request_id": "44444444-4444-4444-8444-444444444444",
    "status": "accepted",
    "version": 2,
    "ondal_id": "33333333-3333-4333-8333-333333333333",
    "eta_at": "2026-12-19T09:50:00+09:00",
    "times": {
      "waiting": "2026-12-18T17:05:00+09:00",
      "accepted": "2026-12-18T17:06:00+09:00"
    },
    "timeout_warning": false,
    "need_reselect": false,
    "no_show_warning": false,
    "cancel_reason": null
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:06:00+09:00"
  }
}
```

### REQUEST-ETA — ETA 갱신

- `PATCH /api/requests/{request_id}/eta` / G1
- 호출·권한: 지정온달 Bearer
- 파라미터/검증: accepted/moving에서 미래 시각만 수정. 최초 ETA는 반드시 REQUEST-ADVANCE의 accepted에서 설정됨.
- 프론트: `api/requests.updateEta`
- 기능: BE-ACT-003 OND-ACT-005
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "eta_at": "2026-12-19T09:50:00+09:00",
  "expected_version": 1
}
```

응답 예:

```json
{
  "data": {
    "request_id": "44444444-4444-4444-8444-444444444444",
    "status": "moving",
    "version": 2,
    "ondal_id": "33333333-3333-4333-8333-333333333333",
    "eta_at": "2026-12-19T09:50:00+09:00",
    "times": {
      "waiting": "2026-12-18T17:05:00+09:00",
      "accepted": "2026-12-18T17:06:00+09:00",
      "moving": "2026-12-19T09:40:00+09:00"
    },
    "timeout_warning": false,
    "need_reselect": false,
    "no_show_warning": false,
    "cancel_reason": null
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-19T09:40:00+09:00"
  }
}
```

### REQUEST-CHECKOUT — 활동 완료

- `PATCH /api/requests/{request_id}/checkout` / G1
- 호출·권한: 지정온달 Bearer
- 파라미터/검증: arrived만·condition필수,서버시각·help_count원자증가
- 프론트: `api/requests.completeRequest; RequestView.Finish`
- 기능: BE-ACT-002 OND-ACT-003
- 오류: 400 CONDITION_REQUIRED; 403 FORBIDDEN; 409 STATE_OR_VERSION_CONFLICT

요청 예:

```json
{
  "condition": "normal",
  "memo": "시연용 완료 메모",
  "expected_version": 1
}
```

응답 예:

```json
{
  "data": {
    "request": {
      "id": "44444444-4444-4444-8444-444444444444",
      "senior_id": "22222222-2222-4222-8222-222222222222",
      "ondal_id": "33333333-3333-4333-8333-333333333333",
      "requested_by": "elder",
      "created_by_user_id": "11111111-1111-4111-8111-111111111111",
      "category": "hospital",
      "scheduled_at": "2026-12-19T10:00:00+09:00",
      "duration_minutes": 60,
      "meeting": {
        "dong_code": "demo-haengun",
        "address": "샘플동 시연길 1",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo",
        "mode": "in_person"
      },
      "need_car": false,
      "need_wheelchair": false,
      "notes": "천천히 동행해 주세요.",
      "extra_category": null,
      "status": "done",
      "version": 2,
      "created_at": "2026-12-18T17:05:00+09:00",
      "selected_at": "2026-12-18T17:05:10+09:00",
      "eta_at": "2026-12-19T10:00:00+09:00",
      "times": {
        "waiting": "2026-12-18T17:05:00+09:00",
        "accepted": "2026-12-18T17:06:00+09:00",
        "moving": "2026-12-19T09:40:00+09:00",
        "arrived": "2026-12-19T10:00:00+09:00",
        "done": "2026-12-19T11:00:00+09:00"
      },
      "arrived_place": null,
      "condition": "normal",
      "memo": "시연용 완료 메모",
      "cancel_reason": null,
      "draft_id": "88888888-8888-4888-8888-888888888888",
      "senior": {
        "id": "22222222-2222-4222-8222-222222222222",
        "user_id": "11111111-1111-4111-8111-111111111111",
        "name": "샘플어르신01",
        "birth_year": 1950,
        "contact_phone": "01000000001",
        "location": {
          "dong_code": "demo-haengun",
          "address": "샘플동 시연길 1",
          "lat": 37.4815,
          "lng": 126.9565,
          "coordinate_source": "demo",
          "mode": "in_person"
        },
        "disability": null,
        "emergency_contact": null,
        "signup_path": "direct",
        "registered_center_id": null,
        "join_helper_id": null,
        "consented_at": "2026-12-18T17:00:00+09:00"
      },
      "ondal": null
    },
    "activity_minutes": 60
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-19T11:00:00+09:00"
  }
}
```

### REQUEST-NOSHOW — 확인 노쇼 취소

- `POST /api/requests/{request_id}/no-show` / G3
- 호출·권한: 요청관리권자
- 파라미터/검증: 수락 시 저장된 eta_at+30분, 미도착, accepted/moving, 신청권한·confirm=true 검증. 자동취소 없음.
- 프론트: `신규 noShowConfirm; ProgressView/CurrentRequest`
- 기능: BE-ACT-004 ELD-STS-002
- 오류: 400 CONFIRM_REQUIRED; 403 FORBIDDEN; 409 GRACE_NOT_ELAPSED_OR_STATE_CONFLICT

요청 예:

```json
{
  "confirm": true,
  "expected_version": 1
}
```

응답 예:

```json
{
  "data": {
    "request_id": "44444444-4444-4444-8444-444444444444",
    "status": "canceled",
    "version": 2,
    "ondal_id": "33333333-3333-4333-8333-333333333333",
    "eta_at": null,
    "times": {
      "waiting": "2026-12-18T17:05:00+09:00"
    },
    "timeout_warning": false,
    "need_reselect": false,
    "no_show_warning": false,
    "cancel_reason": "no_show",
    "can_create_new_request": true
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### REQUEST-REVIEW — 상호 평가·건너뛰기

- `POST /api/requests/{request_id}/reviews` / G3
- 호출·권한: 참여어르신/참여온달 Bearer
- 파라미터/검증: done·방향별1회·never_again동일transaction;보호자대리평가금지; G3 초반에별점/건너뛰기와차단의최소저장연결,G4감사/집계마무리.
- 프론트: `api/requests.reviewRequest`
- 기능: BE-RAT-001 ELD-RAT-001 OND-ACT-004
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "direction": "elder_to_ondal",
  "stars": 5,
  "skipped": false,
  "tags": [
    "kind"
  ],
  "never_again": false
}
```

응답 예:

```json
{
  "data": {
    "review": {
      "direction": "elder_to_ondal",
      "stars": 5,
      "skipped": false
    },
    "ondal_index": 82.0
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### BLOCK-CREATE — 다시 만나지 않기

- `POST /api/blocks` / G3
- 호출·권한: 참여이력있는elder/ondal Bearer
- 파라미터/검증: 완료참여관계검증·중복기존반환
- 프론트: `ReviewForm; api/requests.reviewRequest`
- 기능: BE-BLK-001 COM-BLK-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "target_type": "ondal",
  "target_id": "33333333-3333-4333-8333-333333333333"
}
```

응답 예:

```json
{
  "data": {
    "id": "<block_uuid>",
    "target_type": "ondal",
    "target_id": "33333333-3333-4333-8333-333333333333"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### BLOCK-LIST — 내 차단 목록

- `GET /api/blocks` / G3
- 호출·권한: Bearer
- 파라미터/검증: side/userId query신뢰금지
- 프론트: `api/people.listBlocked`
- 기능: BE-BLK-002 COM-BLK-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": [
    {
      "id": "<block_uuid>",
      "target_type": "ondal",
      "target_id": "33333333-3333-4333-8333-333333333333",
      "display_name": "샘플온달01"
    }
  ],
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### BLOCK-DELETE — 내 차단 해제

- `DELETE /api/blocks/{block_id}` / G3
- 호출·권한: 설정자 Bearer
- 파라미터/검증: path block_id;상대가설정한차단은유지
- 프론트: `api/people.unblock`
- 기능: BE-BLK-003 COM-BLK-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "deleted": true
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### VISIT-CREATE — 공개 첫 방문 신청

- `POST /api/visits` / G2
- 호출·권한: 공개
- 파라미터/검증: 일정필수·개인정보수집고지확인checkbox추가; rate limit
- 프론트: `api/visit.applyVisit`
- 기능: BE-VIS-001 SIGNUP-VISIT-001
- 오류: 400 MISSING_FIELDS; 409 EXISTING_ACCOUNT_OR_DUPLICATE_VISIT; 429 RATE_LIMITED

요청 예:

```json
{
  "applicant": {
    "name": "샘플신청자",
    "phone": "01000000901",
    "relation": "이웃"
  },
  "senior": {
    "name": "샘플어르신11",
    "phone": "01000000911",
    "location": {
      "dong_code": "demo-haengun",
      "address": "샘플동 시연길 1",
      "lat": 37.4815,
      "lng": 126.9565,
      "coordinate_source": "demo",
      "mode": "in_person"
    }
  },
  "scheduled_at": "2026-12-19T10:00:00+09:00",
  "duration_minutes": 60,
  "extra_category": "device",
  "notes": ""
}
```

응답 예:

```json
{
  "data": {
    "request_id": "44444444-4444-4444-8444-444444444444",
    "manage_url": "/visit/<manage_token>",
    "manage_token": "<manage_token>",
    "expires_at": "2026-12-25T17:00:00+09:00"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### VISIT-MANAGE — 신청 관리

- `GET /api/visits/{manage_token}` / G2
- 호출·권한: 관리토큰 URL
- 파라미터/검증: token만료/폐기404;join_token미포함
- 프론트: `api/visit.getVisit`
- 기능: BE-VIS-002 SIGNUP-VISIT-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "request": {
      "id": "44444444-4444-4444-8444-444444444444",
      "senior_id": "22222222-2222-4222-8222-222222222222",
      "ondal_id": null,
      "requested_by": "elder",
      "created_by_user_id": "11111111-1111-4111-8111-111111111111",
      "category": "hospital",
      "scheduled_at": "2026-12-19T10:00:00+09:00",
      "duration_minutes": 60,
      "meeting": {
        "dong_code": "demo-haengun",
        "address": "샘플동 시연길 1",
        "lat": 37.4815,
        "lng": 126.9565,
        "coordinate_source": "demo",
        "mode": "in_person"
      },
      "need_car": false,
      "need_wheelchair": false,
      "notes": "천천히 동행해 주세요.",
      "extra_category": null,
      "status": "waiting",
      "version": 1,
      "created_at": "2026-12-18T17:05:00+09:00",
      "selected_at": null,
      "eta_at": null,
      "times": {
        "waiting": "2026-12-18T17:05:00+09:00"
      },
      "arrived_place": null,
      "condition": null,
      "memo": "",
      "cancel_reason": null,
      "draft_id": "88888888-8888-4888-8888-888888888888",
      "senior": {
        "id": "22222222-2222-4222-8222-222222222222",
        "user_id": "11111111-1111-4111-8111-111111111111",
        "name": "샘플어르신01",
        "birth_year": 1950,
        "contact_phone": "01000000001",
        "location": {
          "dong_code": "demo-haengun",
          "address": "샘플동 시연길 1",
          "lat": 37.4815,
          "lng": 126.9565,
          "coordinate_source": "demo",
          "mode": "in_person"
        },
        "disability": null,
        "emergency_contact": null,
        "signup_path": "direct",
        "registered_center_id": null,
        "join_helper_id": null,
        "consented_at": "2026-12-18T17:00:00+09:00"
      },
      "ondal": null
    },
    "joined": false
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### JOIN-TOKEN — 현장 가입 링크 발급

- `POST /api/visits/{request_id}/join-token` / G2
- 호출·권한: 지정온달 Bearer
- 파라미터/검증: arrived만·이전미사용토큰폐기
- 프론트: `JoinHelp 신규 발급호출`
- 기능: BE-VIS-003 SIGNUP-VISIT-002
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{}
```

응답 예:

```json
{
  "data": {
    "join_url": "/join/<join_token>",
    "expires_in": 1800
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### JOIN-INFO — 현장 가입 상태

- `GET /api/join/{join_token}` / G2
- 호출·권한: 가입토큰 URL
- 파라미터/검증: early/ready/joined/closed;만료404;전화전체/관리토큰금지
- 프론트: `api/visit.getJoinInfo`
- 기능: SIGNUP-VISIT-002
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "senior_display_name": "샘플어르신11",
    "phone_hint": "010-****-0911",
    "state": "ready"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### JOIN-SUBMIT — 현장 본인 가입 완료

- `POST /api/join/{join_token}` / G2
- 호출·권한: 가입토큰+challenge
- 파라미터/검증: arrived+미사용·본인번호확인·동의성공시원자소진;done으로바꾸지않음
- 프론트: `api/visit.joinByVisit; SessionProvider.joinByVisit`
- 기능: BE-VIS-004 SIGNUP-VISIT-002
- 오류: 400 CONSENT_REQUIRED; 401 INVALID_CODE; 404 JOIN_TOKEN_INVALID; 409 PHONE_OR_STATE_CONFLICT

요청 예:

```json
{
  "challenge_id": "<challenge_uuid>",
  "phone": "01000000911",
  "code": "0000",
  "name": "샘플어르신11",
  "birth_year": 1950,
  "location": {
    "dong_code": "demo-haengun",
    "address": "샘플동 시연길 1",
    "lat": 37.4815,
    "lng": 126.9565,
    "coordinate_source": "demo",
    "mode": "in_person"
  },
  "consent": {
    "privacy": true,
    "matching_share": true,
    "location_activity": false,
    "notify": false,
    "version": "demo-v1"
  }
}
```

응답 예:

```json
{
  "data": {
    "result": "authenticated",
    "access_token": "<session_token>",
    "token_type": "bearer",
    "expires_at": "2026-12-19T05:00:00+09:00",
    "user": {
      "id": "11111111-1111-4111-8111-111111111111",
      "role": "elder",
      "profile_id": "22222222-2222-4222-8222-222222222222",
      "name": "샘플어르신01",
      "phone": "01000000001",
      "consent_required": false
    }
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### SHARE — 공개 안심 타임라인

- `GET /api/share/{share_token}` / G1
- 호출·권한: 공유토큰 URL
- 파라미터/검증: 7일만료·상세주소/전화/memo/토큰목록금지
- 프론트: `api/requests.getSharedRequest`
- 기능: BE-FAM-001 FAM-SHR-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "category": "hospital",
    "scheduled_at": "2026-12-19T10:00:00+09:00",
    "status": "waiting",
    "eta_at": null,
    "times": {
      "waiting": "2026-12-18T17:05:00+09:00"
    },
    "ondal_display_name": null,
    "badges": [],
    "condition": null
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:00+09:00"
  }
}
```

### RECRUIT-CREATE — 역공고 생성

- `POST /api/requests/{request_id}/recruitment` / G3
- 호출·권한: 요청관리권자
- 파라미터/검증: waiting·미지정·1open/request·24h또는일정중빠른만료
- 프론트: `신규 recruitment API; ChooseOndal`
- 기능: BE-REC-001 ELD-MAT-003
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "expected_version": 1
}
```

응답 예:

```json
{
  "data": {
    "id": "77777777-7777-4777-8777-777777777777",
    "request_id": "44444444-4444-4444-8444-444444444444",
    "status": "open",
    "category": "hospital",
    "scheduled_at": "2026-12-19T10:00:00+09:00",
    "duration_minutes": 60,
    "dong_code": "demo-haengun",
    "distance_km": 0.5,
    "need_car": false,
    "need_wheelchair": false,
    "application_count": 0
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### RECRUIT-LIST — 조건 충족 주변 공고

- `GET /api/ondals/{ondal_id}/recruitments` / G3
- 호출·권한: 본인 ondal Bearer
- 파라미터/검증: 조건필터·민감필드금지·2초poll
- 프론트: `신규 OndalPage 공고탭`
- 기능: BE-REC-002 OND-REC-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": [
    {
      "id": "77777777-7777-4777-8777-777777777777",
      "request_id": "44444444-4444-4444-8444-444444444444",
      "status": "open",
      "category": "hospital",
      "scheduled_at": "2026-12-19T10:00:00+09:00",
      "duration_minutes": 60,
      "dong_code": "demo-haengun",
      "distance_km": 0.5,
      "need_car": false,
      "need_wheelchair": false,
      "application_count": 0
    }
  ],
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### RECRUIT-APPLY — 공고 지원·철회

- `POST /api/recruitments/{recruitment_id}/applications` / G3
- 호출·권한: 본인 ondal Bearer
- 파라미터/검증: action apply/withdraw;같은행upsert·재지원허용·수락아님
- 프론트: `신규 recruitment API`
- 기능: BE-REC-003 OND-REC-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "action": "apply"
}
```

응답 예:

```json
{
  "data": {
    "recruitment_id": "77777777-7777-4777-8777-777777777777",
    "ondal_id": "33333333-3333-4333-8333-333333333333",
    "status": "applied"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### RECRUIT-APPLICANTS — 지원자 재검증 추천

- `GET /api/recruitments/{recruitment_id}/applications` / G3
- 호출·권한: 요청관리권자
- 파라미터/검증: 유효지원만·필수조건재검증·정렬식동일·최종선택기존select사용
- 프론트: `신규 ChooseOndal 지원자모드`
- 기능: BE-REC-004 ELD-MAT-003
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": [
    {
      "ondal": {
        "id": "33333333-3333-4333-8333-333333333333",
        "name": "샘플온달01",
        "ondal_type": "adult",
        "skills": [
          "hospital",
          "companion"
        ],
        "has_car": false,
        "wheelchair_capable": false,
        "approval_status": "approved",
        "verification_level": "demo_verified",
        "photo_url": null,
        "intro": "시연용 소개",
        "ondal_index": 80.0,
        "help_count": 10,
        "rating_avg": 4.5,
        "rating_count": 10,
        "category_experience": {
          "hospital": 8,
          "companion": 2
        }
      },
      "distance_km": 0.5,
      "score": 75.67,
      "reasons": [
        "500m 거리",
        "동일 도움 경험 8회"
      ],
      "badges": [
        "시연 검증"
      ],
      "recommended_at": "2026-12-18T17:05:01+09:00",
      "application_status": "applied"
    }
  ],
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:05:01+09:00"
  }
}
```

### DASHBOARD — 동별 지도·시설·통계

- `GET /api/dashboard/overview` / G4
- 호출·권한: center Bearer
- 파라미터/검증: query dong_code optional;center관할·집계만;CSV→내장샘플 fallback출처표시
- 프론트: `api/center.listDongStats; DongStats`
- 기능: BE-DAT-001 ADM-MAP-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "year": "2025",
    "data_source": "demo",
    "dataset_version": "demo-v1",
    "stats": [
      {
        "dong_code": "demo-haengun",
        "name": "샘플동",
        "households": 1000,
        "requests": 10,
        "households_per_request": 100.0,
        "underserved": false,
        "categories": [
          {
            "category": "hospital",
            "count": 10
          }
        ]
      }
    ],
    "facilities": [
      {
        "id": "<facility_uuid>",
        "name": "시연복지관",
        "dong_code": "demo-haengun",
        "lat": 37.4815,
        "lng": 126.9565
      }
    ]
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### DASHBOARD-KPI — 실측 KPI

- `GET /api/dashboard/kpi` / G4
- 호출·권한: center Bearer
- 파라미터/검증: query from/to optional ISO;center관할·기본세션전체실측
- 프론트: `api/center.getMetrics`
- 기능: BE-DAT-003 ADM-KPI-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
null
```

응답 예:

```json
{
  "data": {
    "draft": {
      "average_ms": null,
      "count": 0
    },
    "accept": {
      "average_ms": null,
      "count": 0
    },
    "recommend": {
      "average_ms": null,
      "count": 0
    },
    "done": 0,
    "canceled": 0,
    "ongoing": 0,
    "completion_rate": null,
    "data_source": "measured"
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### EVENT — 성과 측정 클라이언트 이벤트

- `POST /api/events` / G1
- 호출·권한: Bearer
- 파라미터/검증: 클라이언트 recording_started만 수신. event_logs는 상태 타임라인·KPI의 공통 원장. ai_draft 예약과 녹음시작 저장은 같은 transaction. 요청 전 이벤트 실패는 핵심 요청을 막지 않고 측정만 미측정 처리.;G1녹음이벤트수신뼈대,G4KPI집계.
- 프론트: `NewRequest/useSpeechRecognition 이벤트어댑터`
- 기능: BE-SYS-004 ADM-KPI-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{
  "event_type": "recording_started",
  "client_event_id": "<event_uuid>",
  "draft_id": "88888888-8888-4888-8888-888888888888",
  "observed_at": "2026-12-18T17:00:00+09:00"
}
```

응답 예:

```json
{
  "data": {
    "event_id": "<event_uuid>",
    "accepted_for_metrics": true
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

### REQUEST-SHARE-TOKEN — 공유 링크 발급

- `POST /api/requests/{request_id}/share-token` / G1
- 호출·권한: 요청관리권자
- 파라미터/검증: 해시저장으로원문복원불가하므로CopyLink클릭때발급;기존공유링크는TTL까지유지
- 프론트: `CurrentRequest/CopyLink 신규 발급호출`
- 기능: BE-FAM-001 FAM-SHR-001
- 오류: 400 VALIDATION_ERROR; 401 UNAUTHENTICATED; 403 FORBIDDEN; 404 NOT_FOUND; 409 STATE_CONFLICT

요청 예:

```json
{}
```

응답 예:

```json
{
  "data": {
    "share_url": "/share/<share_token>",
    "expires_in": 604800
  },
  "meta": {
    "request_id": "<trace_uuid>",
    "server_time": "2026-12-18T17:00:00+09:00"
  }
}
```

## 경계 규칙

expected_version누락400/오래된값409. 동일client_request_id와동일내용은기존생성결과,다른내용409. 500m밖도착은409 FAR_FROM_MEETING후확인재전송,위치실패null은meta.location_unverified로명시한다. 10분해제·노쇼유예는서버시각이며사용자타이머만으로전이하지않는다.

API body의availability_slots와DBavailability_json,APIfacilities와DBfacilities_json,exclusions의사유/시각을어댑터로연결한다. UUID/time/enum/JSON배열은C가검증한다. TypeScript/AI12필드는common_spec와ai_result.schema를따른다. 서버음성경로는구현하지않는다.
