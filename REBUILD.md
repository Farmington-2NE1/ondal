# 온달 프론트엔드 재현 문서

| 항목 | 값 |
| --- | --- |
| 활성 계약 버전 | `integration-2026-12-18-v2` |
| 작성 브랜치 | `feat/frontend-b` (저장소 `Farmington-2NE1/ondal`) |
| 기준 문서 | `docs/common_spec.md`, `docs/api_spec.md`, `docs/contracts.json`, `docs/requirement_matrix.json` |
| 보조 문서 | 루트 `CLAUDE.md`, `frontend/CLAUDE.md`, `docs/team_tasks.md`, `docs/frontend_api_mapping.md`, `docs/ai_pipeline.md` |
| 읽은 코드 | `front_total` `feat/demo-flow`의 작업본(`9b7bcf5` + 미커밋 문서 수정). 새 저장소의 `frontend/src`에는 자리만 있다 |

**읽는 법**
- 값이 다르면 계약이 이긴다. 현재 코드가 계약과 다른 곳은 본문에 계약 값으로 적고, 차이는 [13장](#13-계약-불일치-목록)에 모았다.
- 【신규】는 계약에는 있지만 현재 코드에 없는 것이다. 문구는 이 문서의 제안이다.
- 【결정】은 계약이 정하지 않아 이 문서가 고른 구현 방법이다.
- 담당: A 공통·어르신, B 온달·보호자·방문, D 센터. C는 백엔드. 파일 소유권 원장은 `team_tasks.md`다.

**시작 조건:** 루트 `CLAUDE.md`에 따라 대회 시작과 팀장 승인 뒤에만 서비스 코드를 만든다. 사전 자료 사용이 대회 규정에 맞는지도 팀장이 먼저 확인한다. commit·push·merge는 팀장이 한다.

## 0. 당일 프롬프트

빈 `frontend/`에서 이 문서와 함께 넣는다. 혼자 전체를 만드는 경우의 프롬프트다. 나눠서 만들면 마지막 줄에 담당과 파일 범위를 적는다.

> `REBUILD.md`와 `docs/common_spec.md`, `docs/api_spec.md`, `docs/contracts.json`, `docs/requirement_matrix.json`을 읽고 `frontend/`에 온달 프론트엔드를 만들어라. 문서끼리 다르면 `docs/`의 계약이 우선이다. 11장의 순서대로 G0부터 한 단계씩 만들고, 단계마다 `npm run build`와 브라우저로 통과 기준을 확인한 뒤 다음으로 가라. 화면 문구와 모양은 3장과 9장을 그대로 따르고, 13장의 "코드 값"은 만들지 마라. 백엔드가 없으면 `VITE_DATA_MODE=mock`으로 확인하되 통합 성공이라고 보고하지 마라. commit과 push는 하지 마라.

## 1. 프로젝트 설정

### 1.1 의존성

| 구분 | 패키지 | `package.json` 범위 | 확인한 설치 버전 |
| --- | --- | --- | --- |
| 실행 | `react`, `react-dom` | `^19.3.1` | 19.3.1 |
| 실행 | `react-router` | `^8.5.4` | 8.5.5 |
| 실행 | `qrcode.react` | `^4.2.0` | 4.2.0 |
| 개발 | `vite` | `^8.4.4` | 8.4.4 |
| 개발 | `@vitejs/plugin-react` | `^6.3.1` | 6.3.1 |
| 개발 | `tailwindcss`, `@tailwindcss/vite` | `^4.3.5` | 4.3.5 |
| 개발 | `typescript` | `^7.0.2` | 7.0.2 |
| 개발 | `@types/react` | `^19.3.4` | 19.3.4 |
| 개발 | `@types/react-dom` | `^19.3.0` | 19.3.0 |
| 개발 | `vite-plugin-pwa` | `^2.0.0` | 2.0.0 |

- `name` `front_total`, `private` true, `version` `0.1.0`, `type` `module`.
- 스크립트: `dev` = `vite`, `build` = `tsc --noEmit && vite build`, `preview` = `vite preview`.
- Node 26.15에서 빌드를 확인했다. 상태 관리, UI 키트, 날짜, HTTP 라이브러리는 쓰지 않는다.

### 1.2 설정 파일

- **Vite:** 플러그인은 `react()`, `tailwindcss()`, `VitePWA()` 순서다.
- **PWA:** `registerType` `autoUpdate`. manifest는 `name`·`short_name` `온달`, `description` `어르신-조력자 매칭 서비스`, `lang` `ko`, `start_url` `/`, `display` `standalone`, `orientation` `portrait`, `theme_color`·`background_color` `#ffffff`. 아이콘은 `/icons/icon-192.png`(192), `/icons/icon-512.png`(512), 같은 512 파일의 `maskable`.
- **Tailwind v4:** 설정 파일이 없다. `src/index.css`에서 `@import 'tailwindcss'` 한 줄로 쓴다.
- **tsconfig:** target `ES2023`, lib `ES2023`·`DOM`·`DOM.Iterable`, module `ESNext`, moduleResolution `bundler`, types `vite/client`, jsx `react-jsx`. 켜는 옵션은 `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `resolveJsonModule`, `isolatedModules`, `skipLibCheck`, `noEmit`. include는 `src`.
- **index.html:** `lang="ko"`, viewport는 `width=device-width, initial-scale=1, viewport-fit=cover`, theme-color `#ffffff`, 설명 `어르신-조력자 매칭 서비스`, 아이콘 `/icons/icon.svg`, apple-touch-icon `/icons/icon-192.png`, 제목 `온달`. 공유·방문 토큰이 주소에 있으므로 `referrer`를 `no-referrer`로 둔다【신규】.
- **환경변수:** `VITE_API_BASE_URL`과 `VITE_DATA_MODE`만 쓴다. LLM 키는 브라우저에 두지 않는다. `VITE_DATA_MODE`는 `live`(기본) 또는 `mock`【결정】.
- **개발 서버:** `/api`를 FastAPI로 보내는 Vite proxy를 두거나 `VITE_API_BASE_URL`에 전체 주소를 쓴다. 포트는 C와 맞춘다.
- **.gitignore:** `node_modules/`, `dist/`, `.env*`(`.env.example` 제외).

### 1.3 아이콘

`public/icons/icon.svg`는 512 정사각형이다. 바탕 `#14213f`, 가운데(256, 256) 반지름 150의 원 `#ffd65a`. 원 안에 `#14213f` 마이크가 있다: 폭 68·높이 112·모서리 34인 몸통(왼쪽 위 222, 168), 그 아래를 감싸는 반지름 68의 반원 받침(x 188~324, y 250)과 y 318에서 아래로 32인 막대. 선 굵기 22, 끝은 둥글게. 같은 그림을 192와 512 PNG로도 만든다.

### 1.4 폴더

| 폴더 | 내용 | 담당 |
| --- | --- | --- |
| `src/types.ts` | 역할, 코드값, 데이터 타입 | A |
| `src/auth` | 세션과 라우트 보호 | A |
| `src/api` | 화면이 데이터를 얻는 유일한 길 | 함수별 표시([6장](#6-srcapi)) |
| `src/mocks` | mock 모드에서만 쓰는 가짜 서버와 JSON | A【결정】 |
| `src/lib` | 순수 함수 | A【결정】 |
| `src/hooks` | 공통 훅 | A. `useStatusToast`는 B |
| `src/components` | 공통 컴포넌트 | [8장](#8-공통-컴포넌트와-훅) |
| `src/pages/{home,elder}` | 공통·어르신 화면 | A |
| `src/pages/{ondal,guardian,visit,join,share}` | 온달·보호자·방문 화면 | B |
| `src/pages/center` | 센터 화면 | D |

자리로 있는 `elderly`, `helper`, `family`, `dashboard`, `shared` 폴더에 같은 화면을 또 만들지 않는다.

## 2. 라우트와 진입 조건

| 주소 | 화면 | 들어가는 조건 |
| --- | --- | --- |
| `/` | `HomePage` | 로그인 전. 로그인했으면 역할 홈으로 |
| `/elder` | `ElderPage` | `role=elder` |
| `/ondal` | `OndalPage` | `role=ondal` |
| `/guardian` | `GuardianPage` | `role=guardian` |
| `/center` | `CenterPage` | `role=center` |
| `/visit` | `VisitApplyPage` | 공개. `?dong=<dong_code>`로 동을 미리 채운다 |
| `/visit/:token` | `VisitStatusPage` | 관리 토큰 |
| `/join/:token` | `JoinPage` | 가입 토큰. 온달이 도착한 동안만 가입할 수 있다 |
| `/share/:token` | `SharePage` | 공유 토큰. 읽기 전용 |
| `*` | `/`로 보냄 | 없음 |

- 역할과 홈의 짝은 `ROLE_HOME`에만 둔다. 라우터의 역할 홈 주소도 `ROLE_HOME`에서 읽는다.
- `GuestOnly`: 사용자가 있으면 역할 홈으로 `replace`, 없으면 `Outlet`. 로그인 직후 이동도 여기서 일어난다.
- `RequireRole({ role })`: 사용자가 없으면 `/`로, 역할이 다르면 자기 홈으로 `replace`.
- 세션을 `/auth/me`로 확인하는 동안에는 두 곳 모두 이동하지 않고 `Loading`을 보인다【신규】.
- 트리: `StrictMode` → `BrowserRouter` → `SessionProvider` → `App`.

## 3. 공통 모양

UI 디자인은 따로 들어온다. 그전까지 Tailwind 기본 값만 쓴다.

- **바깥 틀:** 바탕 `gray-200`, 가운데 폭 `max-w-md`, 최소 높이 `dvh` 전체, 흰 배경, 글자 `gray-900`, 기본 크기 `text-xl`(20px).
- **글자 크기:** 어르신 화면의 안내·질문·버튼·카드 값 등 주요 글자는 24px(`text-2xl`) 이상이다(COM-UI-002). 20px는 보조 글자에만 쓴다. 20px보다 작은 글자는 센터의 지표 설명(`text-base`)에만 쓴다.
- **전역 CSS:** `word-break: keep-all`, `overflow-wrap: anywhere`, 탭 강조색 투명, 버튼은 `cursor: pointer`와 `touch-action: manipulation`.
- **카드:** `rounded-2xl`, 테두리 2px `gray-300`, 안쪽 여백 `p-5`. 강조 카드는 테두리 4px `gray-900`.
- **입력칸:** 최소 높이 64px, 가로 전체, `rounded-2xl`, 테두리 2px `gray-400`, `px-4`.
- **체크박스:** 32px. 글과 함께 카드 하나를 이룬다.
- **화면 간격:** `Screen`의 여백 `p-5`, 항목 간격 `gap-5`.
- **명도 대비:** 4.5:1 이상.

| 상태 | 문구 | 배지 색 (배경 / 글자) |
| --- | --- | --- |
| `waiting` | 대기 | amber-100 / amber-900 |
| `accepted` | 수락 | sky-100 / sky-900 |
| `moving` | 이동 중 | indigo-100 / indigo-900 |
| `arrived` | 도착 | violet-100 / violet-900 |
| `done` | 완료 | green-100 / green-900 |
| `canceled` | 취소 | gray-200 / gray-700 |
| 그 밖 | 확인 중 | `canceled`와 같은 색 |

## 4. `src/types.ts`

HTTP는 snake_case, 프론트 안은 camelCase다. 변환은 `api/client`의 어댑터 한 곳에서만 한다【결정: 전체를 camelCase로 통일】. 아래 필드는 camelCase로 적었고, HTTP 이름은 그대로 snake_case로 바꾼 것이다.

> 어댑터는 **필드 이름만** 바꾼다. 값은 바꾸지 않는다. `category_experience`처럼 키가 카테고리 코드인 객체는 키도 바꾸지 않는다. 바꾸면 `first_visit`이 `firstVisit`이 되어 코드값이 깨진다.

### 4.1 코드값

| 이름 | 값 | 계약 정의 |
| --- | --- | --- |
| `Role` | `elder`, `ondal`, `guardian`, `center` | contracts `roles` |
| `ROLE_LABEL` | 어르신, 온달, 보호자, 주민센터 | 화면 문구 |
| `ROLE_HOME` | `/elder`, `/ondal`, `/guardian`, `/center` | common_spec 코드 사전 |
| `PROGRESS` | `waiting`, `accepted`, `moving`, `arrived`, `done` | common_spec 상태 전이 |
| `Status` | `PROGRESS` + `canceled` | contracts `statuses` |
| `Category` | 아래 표 | contracts `categories` |
| `Requester` | `elder`, `guardian`, `center`, `applicant` | contracts `requesters` |
| `OndalType` | `adult`, `university_student`, `teenager`, `active_senior` | contracts `ondal_types` |
| `ConnectionStatus` | `pending`, `approved`, `rejected`, `expired`, `revoked` | contracts `connection_statuses` |
| `Condition` | `normal`, `caution`, `danger` | contracts `conditions` |
| `CoordinateSource` | `geocoded`, `gps`, `demo`, `unknown` | common_spec Location |
| `MeetingMode` | `in_person`, `remote`, `center_supervised` | common_spec Location |
| `SignupPath` | `direct`, `proxy`, `visit` | common_spec DTO 표 |
| `ReviewTag` | `kind`, `punctual`, `helpful`, `careful` | common_spec 평가 |
| `Side` | `elder`, `ondal` | 화면용. 평가 `direction`으로 바꿔 보낸다 |

| `Category` | 문구 |
| --- | --- |
| `hospital` | 병원 동행 |
| `shopping` | 장보기·심부름 |
| `device` | 전자기기 도움 |
| `welfare_center` | 주민센터 동행 |
| `housework` | 간단한 집안일 |
| `companion` | 말벗·간단 상담 |
| `vehicle` | 차량 동반 |
| `first_visit` | 첫 방문 도움 |

### 4.2 상태 전이

| 전이 | 하는 사람 | 조건 | API |
| --- | --- | --- | --- |
| `waiting` → `accepted` | 지정된 온달 | **미래 ETA 필수**, 함께 저장 | REQUEST-ADVANCE |
| `accepted` → `moving` | 지정된 온달 | 저장된 ETA를 쓴다 | REQUEST-ADVANCE |
| `moving` → `arrived` | 지정된 온달 | 위치 확인, 멀면 다시 확인 | REQUEST-ADVANCE |
| `arrived` → `done` | 지정된 온달 | `condition` 필수 | REQUEST-CHECKOUT |
| `waiting` → `canceled` | 요청 관리권자 | 바로 취소 | REQUEST-CANCEL |
| `accepted`·`moving` → `canceled` | 요청 관리권자 | ETA + 30분 지남, 미도착, 확인 | REQUEST-NOSHOW |

이 밖의 전이는 없다. `done`과 `canceled`는 끝이다. 지정, 거절, 10분 해제, 역공고는 모두 `waiting` 안에서 일어난다. 다시 요청하면 새 요청이 된다. 요청 관리권자는 어르신 본인, 승인된 보호자, 등록한 센터, 관리 토큰을 가진 신청자다.

### 4.3 타입

| 타입 | 필드 | 계약 정의 |
| --- | --- | --- |
| `SessionUser` | `id`, `role`, `profileId`, `name`, `phone`, `consentRequired` | common_spec `SessionUser`, examples `user` |
| `Location` | `dongCode`, `address`, `lat`(null), `lng`(null), `coordinateSource`, `mode` | common_spec `Location` |
| `Contact` | `name`, `phone`, `relation` | SENIOR-CREATE `emergency_contact` |
| `Consent` | `privacy`, `matchingShare`, `locationActivity`, `notify`, `version` | examples `consent` |
| `Senior` | `id`, `userId`(null), `name`, `birthYear`(null), `contactPhone`(null), `location`, `disability`(null), `emergencyContact`(null), `signupPath`, `registeredCenterId`(null), `joinHelperId`(null), `consentedAt`(null) | examples `senior` |
| `MaskedSenior` | `id`, `displayName` | ONDAL-REQUESTS·FAMILY-LIST 응답 |
| `OndalCardInfo` | `id`, `name`, `ondalType`, `skills`, `hasCar`, `wheelchairCapable`, `approvalStatus`, `verificationLevel`, `photoUrl`(null), `intro`, `ondalIndex`, `helpCount`, `ratingAvg`, `ratingCount`, `categoryExperience` | REQUEST-RECOMMEND의 `ondal` |
| `Ondal` | `OndalCardInfo` + `userId`, `birthYear`, `active`, `location` | examples `ondal` |
| `Slot` | `weekday`(월 0 ~ 일 6), `startTime`, `endTime` (`HH:MM`) | ONDAL-AVAILABILITY |
| `RequestInput` | `clientRequestId`, `seniorId`, `requestedBy`, `draftId`(null), `category`, `scheduledAt`, `durationMinutes`, `meeting`, `needCar`, `needWheelchair`, `notes`, `extraCategory`(null) | common_spec `RequestInput`, examples `request_create` |
| `RequestDetail` | `id`, `seniorId`, `ondalId`(null), `requestedBy`, `createdByUserId`(null), 요청 내용 8개(`category` ~ `extraCategory`), `status`, `version`, `createdAt`, `selectedAt`(null), `etaAt`(null), `times`, `arrivedPlace`(null), `condition`(null), `memo`, `cancelReason`(null), `draftId`(null), `senior`(`Senior` 또는 `MaskedSenior`), `ondal`(null) | examples `request` |
| `RequestStatus` | `requestId`, `status`, `version`, `ondalId`(null), `etaAt`(null), `times`, `timeoutWarning`, `needReselect`, `noShowWarning`, `cancelReason`(null) | common_spec `RequestStatus`, examples `status` |
| `Recommendation` | `ondal`(`OndalCardInfo`), `distanceKm`, `score`, `reasons`(최대 2), `badges`, `recommendedAt` | examples `recommendation` |
| `AIResult` | 12필드: `category`, `datetime`, `place`, `needCar`, `needWheelchair`, `notes`, `missingFields`, `followupQuestion`, `confirmText`, `warnings`, `isUnsupported`, `rejectReason` | contracts `ai_fields`, examples `ai` |
| `DraftMeta` | `draftId`, `revision`, `modelMode`(`live`·`mock`), `needButtonInput` | AI-PARSE `meta`, common_spec `ApiResult` |
| `Review` | `direction`(`elder_to_ondal`·`ondal_to_elder`), `stars`(1~5 또는 null), `skipped` | REQUEST-REVIEW |
| `Connection` | `id`, `guardianUserId`, `seniorId`, `relation`, `status`, `expiresAt`, `senior` | examples `connection`, FAMILY-LIST |
| `Block` | `id`, `targetType`, `targetId`, `displayName` | BLOCK-LIST |
| `Recruitment` | `id`, `requestId`, `status`, `category`, `scheduledAt`, `durationMinutes`, `dongCode`, `distanceKm`, `needCar`, `needWheelchair`, `applicationCount` | examples `post` |
| `SharedRequest` | `category`, `scheduledAt`, `status`, `etaAt`(null), `times`, `ondalDisplayName`(null), `badges`, `condition`(null) | SHARE |
| `Dong` | `code`, `name`, `lat`, `lng`, `coordinateSource` | META-DEMO `dongs` |
| `DongStat` | `dongCode`, `name`, `households`, `requests`, `householdsPerRequest`(null), `underserved`, `categories`(`{category, count}`) | DASHBOARD |
| `Facility` | `id`, `name`, `dongCode`, `lat`, `lng` | DASHBOARD |
| `Metrics` | `draft`·`accept`·`recommend`(각 `averageMs`(null), `count`), `done`, `canceled`, `ongoing`, `completionRate`(null), `dataSource` | examples `metrics` |

- 모든 id는 UUID다. `SessionUser.id`(사용자)와 `profileId`(어르신·온달·센터)를 섞지 않는다. 어르신·온달·센터 조회에는 `profileId`, 동의에는 `id`를 쓴다.
- `times`는 상태별 시각의 부분 객체다.
- 휴대폰이 없으면 빈 글이 아니라 `null`이다.
- `notes`는 1000자, `memo`는 500자까지다. `durationMinutes`는 30~180, 기본 60이다.

### 4.4 시간

- API에는 시간대가 있는 ISO8601만 보낸다(예: `2026-12-18T17:00:00+09:00`). '내일 오전' 같은 글을 보내거나 저장하지 않는다.
- `datetime-local` 값에는 `:00+09:00`을 붙여 보낸다.
- 확정할 때 시각이 5분 넘게 지났으면 다시 묻는다.

## 5. 인증

근거: common_spec '인증·가입·동의·보호자'.

1. **번호 입력 → AUTH-CODE.** `challenge_id`를 받는다. 3분 유효, 3번까지, 재발급은 30초 뒤부터.
2. **코드 입력 → AUTH-LOGIN.** 본문은 `role`, `phone`, `code`, `challenge_id`.
   - `result=authenticated`: `access_token`과 `user`를 저장한다.
   - `result=signup_required`: `signup_ticket`(10분)으로 가입 화면에 간다. 센터는 공개 가입이 없으므로 안내만 한다.
3. **요청마다** `Authorization: Bearer <token>`. 첫 방문 관리 화면만 `X-Visit-Token`을 쓴다. **둘을 함께 보내면 400이다.** 센터가 로그인한 채 `/visit/:token`을 열어도 Bearer를 빼야 한다.
4. **앱을 열 때** 토큰이 있으면 AUTH-ME로 복원한다. 401이면 지우고 `/`로 보낸다.
5. **로그아웃**은 AUTH-LOGOUT 뒤 토큰을 지운다. 서버 호출이 실패해도 화면에서는 로그아웃한다.

**시연용 `0000`의 자리:** `0000`은 AUTH-CODE 응답의 `demo_code`로 오고, 맞는지는 서버가 AUTH-LOGIN·JOIN-SUBMIT에서 판정한다. 프론트는 4자리인지만 본다. `APP_ENV`가 production이면 서버가 거절한다. 실제 본인인증이라고 말하지 않는다. mock 모드에서만 `src/mocks`의 가짜 서버가 `0000`을 검사한다.

**토큰 보관【결정】:** `sessionStorage`에만 둔다. 계약이 `localStorage`에는 비밀이 아닌 세션 정보만 두라고 하고, 탭마다 다른 역할로 시연해야 하기 때문이다. 새 탭에서는 다시 로그인한다. 저장된 사용자 JSON을 로그인 증거로 쓰지 않는다.

**`SessionProvider`가 주는 것:** `user`(null 가능), `loading`, `login(input)` → 로그인 완료 또는 가입 티켓, `register(input)`, `joinByVisit(token, input)`, `logout()`. 훅은 `useSession()`과, 로그인한 화면에서만 쓰는 `useUser()`다.

**동의:** 필수는 `privacy`와 `matching_share`, 온달은 `location_activity`도 필수다. `notify`는 선택. `version`은 `demo-v1`.

## 6. `src/api`

### 6.1 `client.ts` (A)

- `request<T>(method, path, { body, auth })`가 유일한 HTTP 출입구다. 성공하면 `data`와 `meta`, 실패하면 `ApiError(status, code, message, details)`를 던진다.
- `auth`는 `bearer`(기본), `none`, `{ visitToken }` 중 하나다.
- snake_case ↔ camelCase 변환과 `AbortSignal`을 여기서 처리한다.
- `VITE_DATA_MODE=mock`이면 `fetch` 대신 가짜 서버로 보낸다. 한 모드 안에서 서버와 `localStorage`를 섞지 않고, mock이면 화면에 `모의 데이터`라고 적는다.

| 오류 | 화면 동작 |
| --- | --- |
| 400 | 서버 `message`를 폼 아래에 보인다 |
| 401 | 세션을 지우고 `/`로. 단, 로그인 중의 `INVALID_CODE`는 실패로 센다 |
| 403 | `볼 수 있는 권한이 없어요.` |
| 404 | 공개 링크는 '볼 수 없는 링크' 안내, 그 밖은 다시 시도 |
| 409 | 최신 상태를 다시 읽고 `그 사이 상황이 바뀌었어요. 화면을 다시 확인해 주세요.` 자동으로 재시도하지 않는다. 화면마다 따로 정한 409 문구가 있으면 그것을 쓴다 |
| 429 | `잠시 후 다시 해 주세요.` |
| 503 (AI) | 다시 시도 최대 2번, 그다음 버튼 입력 |

### 6.2 함수 목록

기존 44개 함수의 이름을 유지하고 인자와 반환을 계약에 맞춘다. `v`는 `expected_version`이고, 요청을 바꾸는 함수는 화면이 가진 최신 `version`을 넘긴다. 예외는 평가·공유 링크·가입 링크로, 계약의 본문에 `expected_version`이 없다.

**`address.ts` (A)**

| 함수 | API ID · 경로 | 요청 → 반환 | 단계 |
| --- | --- | --- | --- |
| `listDongs()` | META-DEMO `GET /api/meta/demo` | 없음 → `Dong[]`. 한 번 받아 캐시 | G0 |
| `resolveAddress(dong, detail)` | 없음(동기 순수 함수) | `Dong`과 글 → `Location`. `address`는 `동이름 나머지`, 좌표는 동 대표점, `coordinateSource` `demo`, `mode` `in_person` | G1 |

**`auth.ts` (A)**

| 함수 | API ID · 경로 | 요청 → 반환 | 단계 |
| --- | --- | --- | --- |
| `sendCode(phone)` | AUTH-CODE `POST /api/auth/code` | `{phone}` → `{challengeId, expiresIn, retryAfter, demoCode}` | G0 |
| `checkCode(code)` | 없음 | 4자리 숫자인지만 검사 | G0 |
| `login({role, phone, code, challengeId})` | AUTH-LOGIN `POST /api/auth/login` | → 인증 결과 또는 가입 티켓 | G0 |
| `getMe()`【신규】 | AUTH-ME `GET /api/auth/me` | → `SessionUser` | G0 |
| `logout()`【신규】 | AUTH-LOGOUT `POST /api/auth/logout` | `{}` → `{deleted}` | G0 |
| `register({signupTicket, role, consent, profile})`【신규】 | AUTH-REGISTER `POST /api/auth/register` | 역할별 `profile` → 인증 결과 | G2 |
| `listDemoAccounts(role)` | META-DEMO | 역할로 거른 `{name, phone, role}[]` | G0 |
| `resetDemo()` | META-RESET `POST /api/meta/reset-demo` | `{confirm: true}` → `{reset, counts, sessionsRevoked}`. 센터 로그인 필요, 모든 세션이 끊긴다 | G4 |
| `checkHealth()`【신규】 | SYS-HEALTH `GET /api/health` | → `{status, schemaVersion, demoMode}` | G0 |

가입 `profile`: elder는 `name`, `birth_year`, `location`, `disability?`, `guardian_phone?`, `relation?`. ondal은 `name`, `birth_year`, `ondal_type`, `dong_codes`, `location`, `availability_slots`, `has_car`, `wheelchair_capable`, `photo_url`(null 가능), `intro`, `skills`, `guardian_consent`(청소년 필수). guardian은 `name`, `senior_phone`, `relation`.

**`requests.ts` (A)**

| 함수 | API ID · 경로 | 요청 → 반환 | 단계 |
| --- | --- | --- | --- |
| `toDetail()` | 없음 | 삭제. 서버가 어르신·온달을 합쳐 준다 | – |
| `emptyDraft(senior, category)` | 없음 | 폼 초기값. 어르신 댁, 60분, 차량은 `vehicle`이면 true, 휠체어 false | G1 |
| `draftFromSpeech(seniorId, text, draftId)` | AI-PARSE `POST /api/ai/parse-request` | `{raw_text, senior_id, client_draft_id}` → `{result: AIResult, meta: DraftMeta}` | G1 |
| `clarifyDraft(draftId, prev, reply)`【신규】 | AI-CLARIFY `POST /api/ai/clarify-request` | `{draft_id, prev_request, reply_text}` → 위와 같음. `prev_request`는 받은 12필드 그대로 | G1 |
| `draftFromCategory(senior, category)` | 없음 | 필수 폼 초기값. `draftId`는 null | G1 |
| `sendRecordingStarted(draftId, observedAt)`【신규】 | EVENT `POST /api/events` | `event_type` `recording_started`, `client_event_id`, `draft_id`, `observed_at`. 실패해도 요청을 막지 않는다 | G1 |
| `listElderRequests(seniorId)` | SENIOR-REQUESTS `GET /api/seniors/{senior_id}/requests` | `limit`(기본 20), `cursor` → `RequestDetail[]` 최근 순 | G1 |
| `getActiveRequest(seniorId)`【신규】 | SENIOR-ACTIVE `GET /api/seniors/{senior_id}/active-request` | → `RequestDetail` 또는 null | G1 |
| `getRequest(id)`【신규】 | REQUEST-DETAIL `GET /api/requests/{request_id}` | → `RequestDetail` | G1 |
| `getRequestStatus(id)`【신규】 | REQUEST-STATUS `GET /api/requests/{request_id}/status` | → `RequestStatus` | G1 |
| `createRequest(input)` | REQUEST-CREATE `POST /api/requests` | `RequestInput` → `{request, shareUrl}` | G1 |
| `listRecommendations(id)` | REQUEST-RECOMMEND `GET /api/requests/{request_id}/recommendations` | → `Recommendation[]` 최대 3 | G1 |
| `assignOndal(id, ondalId, v, source)` | REQUEST-SELECT `POST /api/requests/{request_id}/select` | `source`는 `recommendation`·`recruitment` → `RequestStatus` | G1 |
| `releaseOndal(id, v)` | REQUEST-REJECT `POST /api/requests/{request_id}/reject` | `reason` `timeout` → `RequestStatus` | G1 |
| `searchAgain(id, v)` | REQUEST-RETRY `POST /api/requests/{request_id}/retry-matching` | → `{status, recommendations}` | G1 |
| `cancelRequest(id, v)` | REQUEST-CANCEL `PATCH /api/requests/{request_id}/cancel` | `reason` `requester_canceled` → `RequestStatus`. `waiting`만 | G1 |
| `confirmNoShow(id, v)`【신규】 | REQUEST-NOSHOW `POST /api/requests/{request_id}/no-show` | `{confirm: true}` → `RequestStatus` + `canCreateNewRequest` | G3 |
| `issueShareLink(id)`【신규】 | REQUEST-SHARE-TOKEN `POST /api/requests/{request_id}/share-token` | `{}` → `{shareUrl, expiresIn}` | G1 |
| `getSharedRequest(token)` | SHARE `GET /api/share/{share_token}` | → `SharedRequest`. 요청 id를 토큰으로 쓰지 않는다 | G1 |
| `listOndalRequests(ondalId)` | ONDAL-REQUESTS `GET /api/ondals/{ondal_id}/requests` | → `RequestDetail[]`. 대기 중에는 `MaskedSenior` | G1 |
| `acceptRequest(id, ondalId, etaAt, v)` | REQUEST-ADVANCE `PATCH /api/requests/{request_id}/status` | `status` `accepted`, `eta_at` 필수 → `RequestStatus` | G1 |
| `declineRequest(id, ondalId, v)` | REQUEST-REJECT | `reason` `declined` → `RequestStatus` | G1 |
| `departRequest(id, ondalId, v)` | REQUEST-ADVANCE | `status` `moving`. ETA를 보내지 않는다 | G1 |
| `updateEta(id, ondalId, etaAt, v)` | REQUEST-ETA `PATCH /api/requests/{request_id}/eta` | 미래 시각. `accepted`·`moving` | G1 |
| `arriveRequest(id, ondalId, place, overrideFar, v)` | REQUEST-ADVANCE | `status` `arrived`, `place`(null 가능), `override_far` | G1 |
| `completeRequest(id, ondalId, condition, memo, v)` | REQUEST-CHECKOUT `PATCH /api/requests/{request_id}/checkout` | → `{request, activityMinutes}` | G1 |
| `reviewRequest(id, by, {stars, skipped, tags, neverAgain})` | REQUEST-REVIEW `POST /api/requests/{request_id}/reviews` | `by`를 `direction`으로 → `{review, ondalIndex}` | G3 저장, G4 감사 화면 |

`ondalId`는 본문에 넣지 않는다. 서버가 세션으로 확인한다. 인자는 api_spec의 프론트 표기에 맞춰 남긴 것이다.

**`people.ts` (B)**

| 함수 | API ID · 경로 | 요청 → 반환 | 단계 |
| --- | --- | --- | --- |
| `watchChanges()` | 없음 | 삭제. `useLive`의 2초 폴링이 대신한다 | – |
| `listLinkedElders()` | FAMILY-LIST `GET /api/family/connections` | `approved` 연결에서 어르신만 추린다 | G2 |
| `listConnections(status?)`【신규】 | FAMILY-LIST | → `Connection[]` | G2 |
| `requestConnection(seniorPhone, relation)`【신규】 | FAMILY-CREATE `POST /api/family/connections` | → `Connection`(`pending`, 24시간) | G2 |
| `answerConnection(id, action)`【신규】 | FAMILY-UPDATE `PATCH /api/family/connections/{connection_id}` | `approve`·`reject`·`revoke` → `Connection` | G2 |
| `getElder(seniorId)` | SENIOR-DETAIL `GET /api/seniors/{senior_id}` | → `Senior` | G1 |
| `saveConsent(userId, consent)` | USER-CONSENT `PATCH /api/users/{user_id}/consent` | **사용자 id** → `{consentedAt, consentRequired}` | G2 |
| `updateElderInfo(seniorId, {name, birthYear, location})` | SENIOR-UPDATE `PATCH /api/seniors/{senior_id}` | → `Senior`. 전화번호는 못 바꾼다 | G2 |
| `getOndal(ondalId)` | ONDAL-PROFILE `GET /api/ondals/{ondal_id}/profile` | → `Ondal` | G1 |
| `saveAvailability(ondalId, {active, dongCodes, slots, hasCar, wheelchairCapable})`【신규】 | ONDAL-AVAILABILITY `PATCH /api/ondals/{ondal_id}/availability` | 시간 전체를 바꾼다 → `{ondal, slots, conflicts}` | G3 |
| `listBlocked()` | BLOCK-LIST `GET /api/blocks` | → `Block[]`. 내가 정한 것만 | G3 |
| `createBlock(targetType, targetId)`【신규】 | BLOCK-CREATE `POST /api/blocks` | → `Block`. 평가와 함께면 `reviewRequest`의 `neverAgain`을 쓴다 | G3 |
| `unblock(blockId)` | BLOCK-DELETE `DELETE /api/blocks/{block_id}` | 상대 id가 아니라 **차단 id** | G3 |

**`visit.ts` (B)**

| 함수 | API ID · 경로 | 요청 → 반환 | 단계 |
| --- | --- | --- | --- |
| `applyVisit(input)` | VISIT-CREATE `POST /api/visits` | `applicant`, `senior{name, phone, location}`, `scheduled_at`, `duration_minutes`, `extra_category`, `notes` → `{requestId, manageUrl, manageToken, expiresAt}` | G2 |
| `getVisit(manageToken)` | VISIT-MANAGE `GET /api/visits/{manage_token}` | → `{request, joined}` | G2 |
| `issueJoinLink(requestId)`【신규】 | JOIN-TOKEN `POST /api/visits/{request_id}/join-token` | 도착한 지정 온달만 → `{joinUrl, expiresIn}` 30분·한 번 | G2 |
| `getJoinInfo(joinToken)` | JOIN-INFO `GET /api/join/{join_token}` | → `{seniorDisplayName, phoneHint, state}`. `early`·`ready`·`joined`·`closed` | G2 |
| `joinByVisit(joinToken, input)` | JOIN-SUBMIT `POST /api/join/{join_token}` | `challenge_id`, `phone`, `code`, `name`, `birth_year`, `location`, `consent`를 **한 번에** → 인증 결과 | G2 |

`/visit/:token` 화면에서 부르는 추천·지정·재검색·취소·역공고·노쇼 함수는 `{ visitToken }`으로 부른다.

**`recruitment.ts` (B)【신규】**

| 함수 | API ID · 경로 | 요청 → 반환 | 단계 |
| --- | --- | --- | --- |
| `createRecruitment(requestId, v)` | RECRUIT-CREATE `POST /api/requests/{request_id}/recruitment` | → `Recruitment` | G3 |
| `listRecruitments(ondalId)` | RECRUIT-LIST `GET /api/ondals/{ondal_id}/recruitments` | → `Recruitment[]` | G3 |
| `applyRecruitment(id, action)` | RECRUIT-APPLY `POST /api/recruitments/{recruitment_id}/applications` | `apply`·`withdraw` → `{recruitmentId, ondalId, status}` | G3 |
| `listApplicants(id)` | RECRUIT-APPLICANTS `GET /api/recruitments/{recruitment_id}/applications` | → `Recommendation[]` + `applicationStatus` | G3 |

**`center.ts` (D)**

| 함수 | API ID · 경로 | 요청 → 반환 | 단계 |
| --- | --- | --- | --- |
| `listRegisteredElders(centerId)` | CENTER-SENIORS `GET /api/centers/{center_id}/seniors` | → `Senior[]` | G2 |
| `registerElder(input)` | SENIOR-CREATE `POST /api/seniors` | `name`, `birth_year`, `phone`(null), `location`, `emergency_contact`(null), `id_checked` → `{senior, connectionStatus}` | G2 |
| `listDongStats(dongCode?)` | DASHBOARD `GET /api/dashboard/overview` | → `{year, dataSource, datasetVersion, stats, facilities}` | G4 |
| `getMetrics(from?, to?)` | DASHBOARD-KPI `GET /api/dashboard/kpi` | → `Metrics` | G4 |

`mockResponse()`는 live 경로에서 없애고 mock 모드에서만 쓴다. 200ms 기다린 뒤 `structuredClone`을 돌려준다.

## 7. `src/mocks`

mock 모드에서만 쓴다. JSON과 응답은 `contracts.json`의 `examples`와 같은 snake_case 모양이다. 원래 시드(어르신 10, 온달 20, 요청 200)는 서버(C)의 몫이고, 아래는 화면 확인용 작은 묶음이다.

### 7.1 구조【결정】

- `db.ts`: `localStorage` 키 `ondal.mock.v2`에 전체를 JSON으로 저장한다. `readDb`, `updateDb(change)`, `resetDb`. `change`가 오류를 던지면 저장하지 않는다. 모양을 바꾸면 키 숫자를 올린다.
- `server.ts`: 메서드와 경로를 받아 6장의 응답을 돌려준다. 상태 전이, `expected_version`, 권한, 10분 해제, ETA + 30분을 계약대로 검사한다.
- 표: `users`, `seniors`, `ondals`, `centers`, `connections`, `requests`, `reviews`, `blocks`, `recruitments`, `applications`, `tokens`.
- `parseTranscript.ts`: AI-PARSE를 흉내 내는 규칙. `meta.model_mode`는 `mock`이고 화면에 `모의 요청서`라고 적는다.
- id는 모두 UUID로 미리 정해 JSON에 적는다. `users`의 id와 프로필 id를 다르게 둔다.

### 7.2 시연 계정

인증번호는 모두 `0000`. live 모드의 계정은 META-DEMO가 주는 것을 그대로 쓴다.

| 역할 | 이름 | 번호 | 정보 |
| --- | --- | --- | --- |
| elder | 박순자 | 01000000001 | 1948년생, 행운동 은행나무길 12 (37.4815, 126.9565) |
| elder | 김영수 | 01000000002 | 1945년생, 낙성대동 솔밭길 7 (37.4775, 126.9655) |
| guardian | 박지민 | 01000000201 | 박순자와 `approved` 연결 |
| guardian | 김서윤 | 01000000202 | 김영수와 `approved` 연결 |
| center | 행운동 주민센터 | 01000000301 | |

두 어르신은 `signup_path` `direct`, `consented_at` `2026-12-01T09:00:00+09:00`, 비상연락처 없음.

| 온달 | 번호 | 특기 | 차량 | 활동 | 지수 | 도움 | 평점(수) | 좌표 | 소개 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 김하늘 | 01000000101 | hospital, welfare_center, companion | 없음 | O | 92 | 48 | 4.8 (40) | 37.4835, 126.9585 | 어르신 걸음에 맞춰 천천히 걸어요. |
| 이준호 | 01000000102 | hospital, vehicle, shopping | 있음 | O | 88 | 61 | 4.7 (52) | 37.479, 126.962 | 차로 편하게 모실게요. |
| 정다은 | 01000000103 | device, first_visit, companion | 없음 | O | 85 | 23 | 4.9 (20) | 37.4822, 126.953 | 휴대폰은 저에게 물어보세요. |
| 최민수 | 01000000104 | housework, shopping, vehicle | 있음 | O | 81 | 35 | 4.6 (31) | 37.476, 126.956 | 전구 교체, 무거운 짐 모두 맡겨 주세요. |
| 한지우 | 01000000105 | companion, welfare_center, shopping, first_visit | 없음 | O | 78 | 12 | 4.5 (10) | 37.485, 126.961 | 이야기 나누는 걸 좋아해요. |
| 오세영 | 01000000106 | shopping, housework | 없음 | X | 90 | 70 | 4.8 (66) | 37.481, 126.957 | 장보기와 집안일을 도와드려요. |

현재 데이터에 없는 온달 필드는 이렇게 채운다【결정】: `ondal_type` `adult`, `wheelchair_capable` false, `approval_status` `approved`, `verification_level` `demo_verified`, `photo_url` null, `birth_year` 1995, 활동 시간은 매일 09:00~21:00, 활동 지역은 다섯 동 전체. `category_experience`는 도움 횟수를 특기에 고르게 나눈다.

### 7.3 동과 통계

| 동 | 코드【결정】 | 좌표 | 고령 1인가구(2025) | 지난 요청 |
| --- | --- | --- | --- | --- |
| 행운동 | `demo-haengun` | 37.4815, 126.9565 | 1180 | hospital 9, shopping 6, device 5, companion 3 |
| 낙성대동 | `demo-nakseongdae` | 37.4775, 126.9655 | 960 | hospital 6, welfare_center 4, housework 4, device 2 |
| 청룡동 | `demo-cheongnyong` | 37.479, 126.95 | 1340 | hospital 5, shopping 3, vehicle 1 |
| 중앙동 | `demo-jungang` | 37.484, 126.95 | 1020 | companion 5, hospital 4, shopping 3, device 2 |
| 인헌동 | `demo-inheon` | 37.474, 126.964 | 890 | hospital 3, vehicle 2 |

계약 예제에 있는 코드는 `demo-haengun`뿐이다. 나머지 코드는 임시이며 live에서는 META-DEMO 값을 쓴다. 통계는 `data_source` `demo`로 표시한다.

### 7.4 요청 샘플

지난 요청 1건: 박순자 → 김하늘, `shopping`, 2026-12-15 14:00, 행운시장(댁이 아니므로 좌표 null, `unknown`), 메모 `시장에 같이 가 주세요`, `done`, `condition` `normal`. 시각은 대기 10:00, 지정 10:01, 수락 10:03, ETA 14:00, 출발 13:40, 도착 13:58, 완료 15:10. 양쪽 평가 5점. 이 요청은 `is_seed`로 보고 KPI에서 뺀다.

### 7.5 추천 흉내

점수는 계약 식과 같다: 100 × (0.35 × (1 − 거리/3) + 0.25 × 평점/5 + 0.20 × min(같은 종류 횟수/20, 1) + 0.20 × 지수/100). 괄호 안 거리 항은 0~1로 자르고, 평가가 없으면 평점 항은 0.5다. 같은 점수는 가까운 순, 그다음 id 순.

먼저 거른다: 어르신 댁에서 3km 안, 승인·활동 중, 활동 지역·요일·시간, 차량·휠체어, 청소년 제한, 차단, 거절·시간 초과로 뺀 사람, 일정 겹침. 이유는 `500m 거리`, `동일 도움 경험 8회`처럼 최대 2개.

### 7.6 요청서 흉내

- 종류는 위에서부터 먼저 맞는 것: `device`(휴대폰·카톡·문자·키오스크·컴퓨터·티비) → `hospital`(병원·의원·치과·진료·검진) → `welfare_center`(주민센터·동사무소·구청·서류·등본) → `housework`(전구·청소·분리수거·정리·설거지·빨래) → `shopping`(장보기·마트·시장·약국·은행·우체국·심부름) → `vehicle`(차로·태워·자동차·차량) → `companion`(산책·말벗·이야기·심심·외로·공원).
- `스마트폰`의 '마트', `세 시간`의 '세 시'를 잘못 알아듣지 않게 한다. 장소는 조사나 띄어쓰기로 끝날 때만 인정한다.
- 날짜와 시각이 모두 있어야 `datetime`을 채운다. 하나라도 없으면 null로 두고 `missing_fields`에 넣는다.
- 의료행위·투약, 신체 수발, 금전 대리, 유상 운송은 종류보다 먼저 보고 `is_unsupported`로 돌려준다.

## 8. 공통 컴포넌트와 훅

### 8.1 컴포넌트

| 이름 | props | 역할과 모양 | 담당 |
| --- | --- | --- | --- |
| `Screen` | `title`, `onBack?`, `children` | 화면 틀. 왼쪽에 48px `‹` 버튼(이름 `뒤로`), 제목 `text-2xl` 굵게 | A |
| `BigButton` | `tone?`(`primary`·`plain`·`quiet`) + 버튼 속성 | 최소 높이 64px, 가로 전체. primary는 검은 바탕, plain은 흰 바탕에 테두리, quiet는 밑줄 글자. 비활성은 투명도 40% | A |
| `Loading` | `text?` | 기본 `불러오고 있어요…`, `role=status` | A |
| `RetryMessage` | `text`, `onRetry` | 문구와 `다시 시도` | A |
| `ErrorText` | `text`(null) | 빨간 굵은 글자, `role=alert`. null이면 안 그린다 | A |
| `Toast` | `text`(null) | 화면 위쪽 고정 검은 상자, `role=status`, 누를 수 없음 | A |
| `StatusBadge` | `status` | 3장의 색과 문구 (COM-UI-001) | A |
| `StatusTimeline` | `times` | 5단계 목록. 지난 단계는 `●`와 시각, 남은 단계는 `○` | A |
| `RequestCard` | `request`, `badge?` | 종류 제목과 언제·어디·함께·차량·휠체어【신규】·내용. 없는 줄은 뺀다 | A |
| `CategoryPicker` | `value?`, `exclude?`, `disabled?`, `onPick` | 2열 버튼, 최소 높이 96px | A |
| `fields` | `TextField`, `PhoneField`, `BirthYearField`, `SelectField`, `NoteField`, `AddressFields` | 이름표가 위에 있는 입력칸. 전화는 숫자 11자리만 담고 `010-0000-0000`으로 보인다. 태어난 해는 1900~올해 | A |
| `phoneAuth/PhoneAuth` | `initialPhone?`, `demoAccounts?`, `onBack`, `onVerify(phone, code, challengeId)` | 번호 → 인증번호. 로그인과 현장 가입이 함께 쓴다 | A |
| `phoneAuth/NumberPad` | `value`, `maxLength`, `disabled?`, `onChange` | 3열 숫자판. 마지막 줄은 가운데 0, 오른쪽 `지움` | A |
| `LogoutButton` | `note?` | 맨 아래 `로그아웃` | A |
| `OndalCard` | `ondal`, `distanceKm?`, `reasons?`, `badges?` | 사진(없으면 이름 첫 글자 원), 이름, `거리 · 별점 4.8 · 온달 지수 92`, 이유 또는 소개 | B |
| `ChooseOndal` | `request`, `emptyHint?`, `onChanged` | 추천 고르기 ([9.2](#92-어르신-elder-a)) | B |
| `CancelButton` | `request`, `onChanged` | `waiting`에서만 보인다 | B |
| `NoShowCard`【신규】 | `request`, `status`, `onChanged` | `no_show_warning`일 때만 보인다. 전화와 확인 취소 | B |
| `CallButton` | `name`, `phone` | `tel:` 링크 `{이름}님에게 전화하기` | B |
| `CopyLink` | `getPath`, `label`, `done` | 누르면 링크를 발급받아 복사. 복사할 수 없으면 주소를 글로 보인다 | B |
| `ReviewForm` | `requestId`, `by`, `otherName`, `onDone` | 별점과 '다시 만나지 않기' | B |
| `BlockedList` | 없음 | 내가 차단한 사람. 없으면 안 그린다 | B |
| `care/ElderCare` | `seniorId`, `requestedBy`, `onBack?`, `intro?`, `footer?` | 어르신 한 분의 진행 상황과 대리 신청. 보호자와 센터가 함께 쓴다 | B |
| `care/CurrentRequest` | `request`, `status`, `onChanged` | 진행 중인 요청 한 건 | B |
| `care/PastRequests` | `requests` | 지난 도움 목록 | B |
| `care/ProxyRequestForm` | `senior`, `requestedBy`, `onClose` | 대리 신청 폼 | B |

`ChooseOndal`, `CancelButton`, `CallButton`은 `team_tasks.md`의 '선택/프로필카드'에 가까워 B로 적었다. 시작 전에 A와 확정한다.

### 8.2 훅

| 훅 | 모양 | 동작 |
| --- | --- | --- |
| `useLive(load, key)` | → `{ data, failed, refresh }` | 바로 불러오고 **2000ms**마다 다시 읽는다. 앞 요청이 끝나지 않았으면 겹쳐 부르지 않는다. 대상이 바뀌거나 화면이 사라지면 이전 응답을 버린다. 실패하면 마지막 `data`를 남긴다 |
| `useAction()` | → `{ run, pending, error }` | 버튼 동작. 하는 동안 잠그고 오류 문구를 담는다. 기본 문구 `잠시 후 다시 해 주세요.` |
| `useSpeechRecognition(onFinish)` | → `{ listening, transcript, problem, start, stop }` | 아래 참고 |
| `useSpeak(text)` | → 다시 읽는 함수 | `ko-KR`, 속도 0.9. 글이 바뀌면 앞의 말을 멈추고 읽는다. 지원하지 않으면 아무 일도 하지 않는다 |
| `useStatusToast(requests, messageFor)` | → 문구 또는 null | 상태가 바뀐 요청 중 알릴 문구가 있는 첫 번째를 4초 보인다. 처음 불러온 것은 알리지 않고, 같은 상태는 다시 알리지 않는다 |

**받아쓰기:** `SpeechRecognition` 또는 `webkitSpeechRecognition`, `ko-KR`, 중간 결과 받기, 연속 듣기 끄기. 3초 동안 조용하면 직접 멈춘다. 녹음 시작 시각은 마이크 허용 뒤 `onstart`에서 잰다. `problem`은 못 들었으면 `unheard`, 쓸 수 없으면 `blocked`다.

### 8.3 `src/lib`

`formatTime`(오후 3:28), `formatDateTime`(12월 19일 오전 10:00), `formatDistance`(1km 미만은 10m 단위, 이상은 소수 한 자리), `formatDuration`(`3.2초`, `2분 5초`), `etaText`(지나기 전 `{시각}쯤 도착해요`, 지난 뒤 `{시각} 도착 예정이었는데 조금 늦어지고 있어요`), `distanceKm`(하버사인), `isPhone`(`01`로 시작하는 11자리)·`onlyDigits`·`formatPhone`, `RELATIONS`(자녀, 배우자, 형제자매, 친척, 이웃, 복지관, 주민센터).

이름 가리기는 서버의 `display_name`을 그대로 쓴다.

대리 신청 문구(`proxyText`): 보호자 `보호자가 대신 신청했어요.`, 센터 `주민센터에서 대신 신청했어요.`, 첫 방문 `{신청자}님({관계})이 신청했어요.`

## 9. 화면

`코드체`로 적은 글은 화면 문구다. 화면마다 `requirement_matrix.json`의 요구사항 ID를 적었다.

### 9.1 공통 `/` (A)

**스플래시** · COM-ONB-001, COM-AUTH-002
- 아이콘 128px, `온달`, `말 한마디로 부르는 따뜻한 이웃`. 1.2초.
- 토큰이 있으면 그동안 AUTH-ME를 부른다. 3초가 넘으면 `다시 시도`【신규】.

**역할 선택** · COM-ONB-002 · 제목 `어떤 분이신가요?`

| 버튼 | 작은 글 | 이동 |
| --- | --- | --- |
| `도움이 필요해요` (강조) | `어르신·장애인` | 어르신 로그인 |
| `도움을 드릴게요` | `온달` | 온달 로그인 |
| `가족을 살펴볼게요` | `보호자` | 보호자 로그인 |
| `어르신 댁에 찾아와 주세요` | `가족·이웃·복지관 신청, 로그인 없이` | `/visit` |
| `주민센터 담당자 로그인` (작게, 맨 아래) | | 센터 로그인 |

`시연 데이터 처음으로`는 센터 화면으로 옮긴다. 계약이 센터 로그인을 요구한다.

**번호 입력** · COM-AUTH-001 · 제목 `휴대폰 번호를 눌러 주세요`
- 큰 번호 표시, 숫자판, `인증번호 받기`(11자리부터 활성). 아래에 `시연용 계정` 이름 버튼. 누르면 번호가 채워진다.
- 형식 오류: `휴대폰 번호 11자리를 확인해 주세요.`

**인증번호** · COM-AUTH-002 · 제목 `인증번호 4자리를 눌러 주세요`
- `{번호}로 보냈어요. (시연용 0000)`. 빈 자리는 `·`. 4자리가 되면 자동으로 확인한다.
- `인증번호 다시 받기`는 30초 뒤부터 활성.
- 틀림: `인증번호가 맞지 않아요.` 3번: `3번 틀렸어요. 인증번호를 다시 받아 주세요.` 숫자판을 잠근다.
- 3분 지남: `시간이 지났어요. 인증번호를 다시 받아 주세요.`
- 다른 역할의 번호(409): `{역할} 계정으로 가입된 번호예요.` 실패 횟수에 넣지 않는다.
- 새 번호: 역할별 가입으로【신규】. 센터면 `가입되지 않은 번호예요.`

**일반 가입**【신규】
- **어르신** · SIGNUP-DIRECT-ELDER · 한 화면에 한 항목. `성함이 어떻게 되세요?` → `몇 년에 태어나셨어요?` → `어디에 사세요?` → `장애가 있으신가요?`(`네`·`아니요`·`말하지 않을래요`) → `가족 번호를 적어 주세요`(번호와 관계, 건너뛰기 가능) → 동의. 글 칸마다 `말로 할게요`. 빠뜨리면 칸을 강조하고 읽어 준다.
- **온달** · SIGNUP-DIRECT-ONDAL (B) · 이름, 태어난 해, 유형(`일반 성인`, `대학생`, `청소년`, `활동적인 어르신`), 사는 곳, 활동할 동, 가능한 요일과 시간, 차량, 휠체어, 잘하는 일, 사진(선택), 소개, 동의. 청소년은 `보호자가 동의했어요`가 필수다. 청소년 안내: `전자기기 도움, 간단한 집안일, 말벗만 할 수 있고, 비대면이나 센터에서 함께하는 활동만 연결돼요.` 승인 대기: `가입 확인을 기다리고 있어요.`
- **보호자** · SIGNUP-DIRECT-GUARD (B) · 이름, 어르신 번호, 관계, 동의 → `어르신께 연결을 요청했어요. 어르신이 승인하시면 볼 수 있어요.` 어르신이 미가입이면 첫 방문 신청과 주민센터 등록을 안내한다.
- **동의** · COM-AUTH-003 · 9.2의 동의 화면을 함께 쓴다. 온달에는 `[필수] 활동하는 동안 위치와 활동 기록을 남겨요`가 더 있다.

**로그아웃** · COM-AUTH-005 · 모든 역할 홈의 맨 아래. 진행 중인 요청이 있으면 `로그아웃해도 요청은 그대로 이어져요.`를 먼저 보인다.

### 9.2 어르신 `/elder` (A)

**무엇을 보일지** (위에서부터 먼저 맞는 것)

1. 조회에 실패했고 데이터도 없으면 마이크 화면 (ELD-HOME-001)
2. `consentRequired`면 첫 로그인
3. 진행 중 요청이 있고 온달이 정해졌으면 진행 화면, 아니면 온달 고르기
4. 끝났지만 평가하지 않은 요청이 있으면 평가
5. 처음 온 어르신이면 사용법 안내 (ELD-ONB-001【신규】)
6. 마이크 화면

가족 연결 요청이 있으면 어느 화면이든 맨 위에 카드를 둔다.

**가족 연결 카드** · ELD-FAM-001【신규】: `{이름}님이 가족으로 연결을 원해요`와 TTS. `네, 연결할게요` / `아니요`. 24시간이 지나면 사라진다. 첫 로그인 동의 전에도 답할 수 있다.

**첫 로그인** · SIGNUP-PROXY-002, COM-AUTH-003
1. 제목 `이 정보가 맞으세요?` 출처는 `주민센터에서 등록해 드렸어요.` 이름, 태어난 해, 사시는 곳, 가족·비상연락처를 카드로 보이고 읽어 준다. `맞아요` / `달라요` / `다시 듣기`.
2. `달라요`: 제목 `정보가 다르시군요`, `등록해 드린 주민센터에 말씀해 주세요.`
3. 동의: 제목 `동의해 주세요`.
   - `[필수] 이름, 주소, 연락처를 도움을 연결하는 데 써요`
   - `[필수] 내가 고른 온달에게 이름, 주소, 연락처를 알려요`
   - `[선택] 도움 진행 상황을 알림으로 받아요`
   - `모두 동의` ↔ `모두 동의함 ✓`, 필수를 모두 고르면 `시작하기` 활성.

**마이크** · ELD-HOME-001, ELD-REQ-001, AI-01, COM-AUTH-004 · 제목 `{이름}님, 안녕하세요`
- `눌러서 필요한 도움을 말씀하세요`. 지름 224px 검은 원 `말하기`. 듣는 동안 `듣고 있어요`, 빨간 원 `다 말했어요`가 깜박인다.
- 원 아래에는 예시 `“내일 오전 10시에 병원 같이 가 줘”` 또는 받아쓴 글.
- 못 들음: `말씀이 잘 안 들렸어요. 다시 눌러 주세요.` 쓸 수 없음: `마이크를 쓸 수 없어요. 버튼으로 골라 주세요.`
- `버튼으로 고를게요`, 차단 목록, 로그아웃.
- 녹음이 시작되면 UUID(`client_draft_id`)를 만들고 녹음 시작 이벤트를 보낸다.

**요청서 만들기** · ELD-REQ-002, AI-02, AI-06: `말씀을 정리하고 있어요…`

응답은 **이 순서로** 나눈다.
1. `isUnsupported` → 지원 불가 화면
2. `missingFields`가 있음 → 추가 질문
3. 그 밖 → 확인 화면

503이거나 10초가 넘으면 `지금은 정리하기 어려워요.`와 `다시 시도`(최대 2번), `버튼으로 고를게요`.

**지원 불가** · ELD-REQ-004, AI-04【신규】 · 제목 `도와드리기 어려운 일이에요`: `rejectReason`을 크게 보이고 읽어 준다. 확정 버튼은 없다. `다른 도움 말하기` / `처음으로`.

**추가 질문** · ELD-REQ-005, AI-03【신규】 · 제목 `하나만 더 여쭤볼게요`: `followupQuestion`을 보이고 읽어 준다. 말하면 AI-CLARIFY로 보낸다. 3번 안에 채우지 못하거나 `needButtonInput`이면 알아낸 값을 채운 버튼 입력으로 넘어간다.

**버튼 입력** · ELD-REQ-003 · 제목 `어떤 도움이 필요하세요?`
- 8개 중 하나를 고른 뒤【신규】 날짜와 시각, 걸리는 시간(30분·1시간·2시간·3시간, 기본 1시간), 장소(`우리 집` 또는 직접 입력), 차량, 휠체어를 받는다.
- 빠른 선택 `지금 바로`, `오늘 오후`, `내일 오전`, `내일 오후`는 실제 날짜와 시각(지금, 오늘 15:00, 내일 10:00, 내일 15:00)으로 바꿔 보인다【결정】. 이미 지난 선택은 숨긴다.
- 못 알아들어 넘어왔으면 `어떤 도움인지 잘 못 알아들었어요. 아래에서 골라 주세요.`

**확인** · ELD-CFM-001·002·003, AI-05 · 제목 `이렇게 부탁드릴까요?`
- 요청 카드와 `warnings`. `confirmText` 전체를 읽는다. 버튼 입력이면 일시·장소·종류·차량·휠체어로 같은 문장을 만든다.
- 말한 장소(`place`)는 글이므로 `meeting`으로 바꿔 보인다. 댁이면 어르신의 `location`, 댁이 아니면 주소만 넣고 좌표는 null, `unknown`으로 둔다.
- `맞아요`(높이 96px, `text-3xl`) / `다시 말할게요` / `다시 듣기`. `맞아요` 전에는 저장하지 않는다.
- 다시 누를 때를 대비해 `clientRequestId`는 확인 화면마다 하나로 고정한다. 저장이 실패하면 같은 값으로 다시 보낸다.
- 인식 실패나 다시 말하기가 3번 이어지면 `버튼으로 고르시면 더 쉬워요.`와 버튼 입력으로 간다.

**온달 고르기** · ELD-MAT-001·002 · 제목 `어떤 온달을 부를까요?`, TTS `어떤 온달을 부를까요? 마음에 드는 분을 눌러 주세요.`
- 최대 3장. 첫 장은 테두리 4px와 `가장 추천해요`. 카드를 누르면 바로 지정한다.
- 불러오는 중 `가까운 온달을 찾고 있어요…`. 30초가 넘으면 `다시 찾기`【신규】.
- 거절·시간 초과 뒤: `고르신 온달이 이번에는 어려워요. 다른 온달을 골라 주세요.`
- 0명: `근처에 부를 수 있는 온달이 없어요.`와 `다시 시도`(REQUEST-RETRY), `동네 온달에게 알리기`(역공고).
- 다른 사람이 신청했으면 누가 했는지와 요청 카드를 먼저 보인다.
- 맨 아래 `요청 취소하기`.

**역공고** · ELD-MAT-003【신규】: `동네 온달에게 알리기` → `지원한 온달을 기다리고 있어요.` 지원자를 추천과 같은 카드로 보이고 **직접 고른다**. 자동으로 정하지 않는다. 지원자가 없으면 `아직 지원한 온달이 없어요.`

**진행** · ELD-STS-001 · 제목 `지금 이렇게 되고 있어요`
- 순서: 상태 배지와 안내 → (노쇼 카드) → 온달 카드 → 전화(수락 뒤) → 타임라인 → `다시 듣기` → 취소(대기일 때) → 로그아웃.

| 상태 | 안내 (바뀔 때마다 읽는다) |
| --- | --- |
| `waiting` | `{온달}님의 대답을 기다리고 있어요.` |
| `accepted` | `{온달}님이 도와드리기로 했어요.` + ETA 문구 |
| `moving` | `{온달}님이 오고 있어요.` + ETA 문구 |
| `arrived` | `{온달}님이 도착했어요.` |

- **10분 무응답:** 서버가 지정을 푼다. 화면은 `timeoutWarning`·`needReselect`를 보고 온달 고르기로 돌아간다. 프론트 시계로 풀지 않는다.
- **노쇼** · ELD-STS-002【신규】: `noShowWarning`일 때만 `온달이 늦고 있어요` 카드. `{시각}에 도착하기로 했어요. 먼저 전화해 보세요.`, 전화, `만나지 못했어요. 취소할게요` → `정말 취소할까요?` → REQUEST-NOSHOW. 취소되면 `같은 내용으로 다시 부를까요?`로 새 요청의 확인 화면을 연다.
- **대기 중 취소** · ELD-STS-002: `요청 취소하기` → `정말 취소할까요?` → `네, 취소할게요` / `아니요`.
- 연결이 끊기면 마지막 화면을 그대로 두고 계속 다시 읽는다.

**평가** · ELD-RAT-001 · 제목 `도움이 끝났어요`, TTS `도움이 끝났어요. 오늘 어떠셨는지 별을 눌러 주세요.`
- `{이름}님과 함께한 시간은 어떠셨어요?`, 별 5개(56px, 고른 별 amber-500).
- `다시 만나지 않기` / `앞으로 서로 연결하지 않아요. 상대에게는 알리지 않아요.` (COM-BLK-001)
- `보내기`는 별점을 골라야 활성. `건너뛰기`는 `skipped=true`, `stars=null`이고 '다시 만나지 않기'를 골랐으면 함께 보낸다.
- 보낸 뒤 `고맙습니다` 화면을 잠깐 보이고 홈으로【신규】.

**차단 목록** · COM-BLK-001: `다시 만나지 않기로 한 분`, 이름 옆 `다시 만나기`.

**사용법 안내** · ELD-ONB-001【신규】: 그림 3장(말하기 → 맞아요 → 온달 고르기)과 TTS. `다음`, `건너뛰기`, `다시 보지 않기`.

### 9.3 온달 `/ondal` (B)

아래 탭은 `요청`, `동네 공고`【신규】, `내 정보`.

**요청 목록** · OND-HOME-001 · 제목 `{이름}님, 반가워요`
- `진행 중`(수락~도착, 아직 평가하지 않은 완료)과 `나를 부른 요청`(대기).
- 카드: 종류와 배지, 일시, 거리, `· 차량 필요`. 거리는 `meeting` 좌표로 재고 좌표가 없으면 `거리를 알 수 없어요`.
- 없음: `새 요청이 아직 없어요. 어르신이 부르면 여기에 나타나요.`
- 토스트: `새 요청이 왔어요.`, 취소되면 `요청이 취소됐어요.`

**대기 상세** · OND-REQ-001·002·003 · 제목 `{가린 이름} 어르신`
- 요청 카드, 대신 신청한 사람, `지도에서 위치 보기`(카카오맵). 좌표가 `demo`면 `동 대표 위치예요`를 함께 적는다. 전화번호는 보이지 않는다.
- **`언제쯤 도착하세요?`를 고르고 `수락할게요`.** ETA 없이는 누를 수 없다.
- `이번엔 어려워요`(거절).
- 일정이 겹치면 `같은 시간에 이미 맡은 요청이 있어요.` 마지막 판정은 서버의 409다.
- 지정이 풀리거나 취소되면 목록으로 돌아간다.

**ETA 고르기** · OND-ACT-005
- 수락할 때는 **약속 시각 기준**이다【결정】: `20분 전`, `10분 전`(기본), `약속 시각`. 내일 10시 요청을 오늘 수락할 수 있어야 하므로 '지금부터 몇 분'으로는 안 된다.
- 이동 중이거나 약속이 1시간 안이면 **지금 기준**이다: `10분`, `20분`(기본), `30분`, `60분`.
- `−`·`+`로 5분씩 바꾸고 결과 시각을 크게 보인다. 지난 시각은 고를 수 없다.

**수락 뒤** · OND-ACT-001: `지도에서 길 찾기`, 전화, 저장된 ETA, `출발할게요`, `도착 예정 시간 바꾸기`. 출발할 때 ETA를 다시 묻지 않는다. 온달이 수락을 취소하는 버튼은 없다.

**이동 중** · OND-ACT-002·005: ETA 문구, `도착했어요`, `도착 예정 시간 바꾸기`(→ `이 시간으로 바꾸기` / `그대로 두기`).
- 위치를 최대 5초 찾고(`위치를 확인하고 있어요…`) 못 찾으면 null로 보낸다.
- 서버가 409 `FAR_FROM_MEETING`이면 `만나는 곳에서 500m 넘게 떨어져 있어요. 도착하신 게 맞나요?` → `네, 도착했어요`(`override_far=true`) / `아직이에요`.

**도착 뒤** · OND-ACT-003
- `어르신 상태는 어떠셨어요?`【신규】 `괜찮으셨어요`(normal) / `조금 걱정돼요`(caution) / `바로 살펴봐야 해요`(danger). **필수다.**
- `어르신 상태 메모 (선택, 보호자·주민센터에 보여요)`, `끝났어요`.
- danger여도 자동으로 연락하지 않고 전화를 권하는 안내만 한다.
- 첫 방문이면 가입 돕기를 위에 둔다.

**가입 돕기** · SIGNUP-VISIT-002
- `가입 도와주기` → 이때 JOIN-TOKEN을 발급받는다(30분, 한 번).
- `어르신 휴대폰 카메라로 비춰 주세요. 번호 입력과 동의는 어르신이 직접 하셔야 해요.` QR 224px, `가입 링크 복사하기`, `이 기기에서 열기`, `어르신 휴대폰이 없어요`(주민센터 대리 등록 안내).
- 가입하면 `✓ 어르신이 가입을 마쳤어요`와 사용법 3줄. 요청은 저절로 끝나지 않는다.

**완료** · OND-ACT-004 · 제목 `수고하셨어요`: `함께한 시간 {n}분`(서버의 `activityMinutes`), 평가, 감사 화면【신규】.

**동네 공고** · OND-REC-001【신규】: 조건에 맞는 공고의 종류, 일시, 동, 거리, 차량. `도와드릴게요`(지원) ↔ `지원 취소`. `지원하면 어르신이 보고 직접 골라요.` 지원은 수락이 아니다.

**내 정보** · OND-PRF-001·002, COM-BLK-001: 온달 지수(`text-5xl`), `{n}번 활동 · 별점 4.8`, 0회면 `첫 활동을 시작해 보세요`. 소개, 종류별 도움 횟수(`categoryExperience`), 차량, 활동 시간·지역 바꾸기【신규】, 차단 목록, 로그아웃.

### 9.4 보호자 `/guardian` (B)

· FAM-HOME-001, FAM-NTF-001, FAM-REQ-001
- 승인된 어르신이 없으면 제목 `{이름}님, 안녕하세요`, `연결된 어르신이 없어요.` 기다리는 연결은 `어르신의 승인을 기다리고 있어요.`와 가린 이름만 보인다【신규】.
- 둘 이상이면 위에 이름 버튼을 두고 고른다.

**`ElderCare`** (센터와 함께 씀) · 제목 `{이름} 어르신`
- 요청 없음: `지금 진행 중인 도움이 없어요.`, `대신 신청하기`.
- 온달 미정: 요청 카드, `어떤 온달을 부를까요?`, `ChooseOndal`.
- 온달 정해짐: 요청 카드, ETA, (노쇼 카드), 온달 카드, 타임라인, 전화 또는 취소, `진행 상황 공유하기`.
- `지난 도움`: 종류, 배지, 날짜, 온달, 상태, 메모.
- 공유 링크는 누를 때 발급받는다(7일). 완료 문구 `링크를 복사했어요. 가족에게 붙여 넣어 보내세요.`

| 토스트 | 문구 |
| --- | --- |
| `accepted` | `{온달}님이 수락했어요.` |
| `moving` | `{온달}님이 출발했어요.` |
| `arrived` | `{온달}님이 {어르신} 어르신께 도착했어요.` |
| `done` | `도움이 끝났어요.` |
| `canceled` | `요청이 취소됐어요.` |

**대신 신청하기**: `{이름} 어르신께 필요한 도움을 골라 주세요.` 종류, 언제(필수), 걸리는 시간, 어디서(비워 두면 어르신 댁), `차량이 필요해요`, `휠체어를 쓰세요`【신규】, `온달에게 전할 말 (선택)`, `온달 찾기`. 종류를 안 고르면 `어떤 도움이 필요한지 골라 주세요.` 어르신은 대기 중에 이 요청을 취소할 수 있다.

### 9.5 주민센터 `/center` (D)

**홈** · ADM-KPI-001 · 제목은 센터 이름. `어르신 대리 등록`, `사각지대 동네 보기`(둘 다 높이 96px), 성과지표, `등록한 어르신 {n}명`, `시연 데이터 처음으로`(확인을 받고 초기화 뒤 `/`로), 로그아웃.
- 등록 어르신 카드: 이름, `이용 중`(`consentedAt` 있음) / `첫 로그인 전` / `휴대폰 없음`, 주소.
- 성과지표: 평균 요청서 생성, 평균 수락까지, 평균 추천까지【신규】, 완료율. 표본이 없으면 `–`. `실제로 쓴 기록만 재고, 시연용 자료는 뺐어요.`

**대리 등록** · ADM-REG-001, SIGNUP-PROXY-001 · 제목 `어르신 대리 등록`
- `신분증으로 본인을 확인했어요`, 이름, 태어난 해, 주소, `어르신 휴대폰 (없으면 비워 두세요)`.
- `가족·비상연락처`: `어르신 휴대폰이 없으면 꼭 적어 주세요.` 이름, 관계, 번호.
- 오류: `어르신 휴대폰이 없으면 가족·비상연락처가 꼭 필요해요.`, `이미 등록된 어르신이에요. 기존 계정을 그대로 쓰시면 돼요.`(`등록한 어르신 목록 보기`)
- 마침: `등록을 마쳤어요`, `지금 대신 신청하기` / `목록으로`. 가족은 바로 연결되지 않는다: `{가족}님이 이 번호로 가입하고 어르신이 승인하시면 연결돼요.`

**어르신 상세** · ADM-REQ-001: `ElderCare` 위에 태어난 해, 주소, 번호, 비상연락처.

**사각지대 동네** · ADM-MAP-001 · 제목 `사각지대 동네`
- `요청 1건당 고령 1인가구 수`, `막대가 길수록 혼자 사는 어르신에 비해 요청이 적은 동네예요.`
- 동마다 막대. `underserved`면 주황색과 `⚠ 먼저 살필 동네`, 요청이 없으면 `요청 없음`.
- 누르면 종류별 건수와 비율, 복지시설, `{동}에 첫 방문 도움 신청`(`/visit?dong=<dong_code>`).
- 지도와 시설 위치【신규】. 아래에 기준 연도, 출처(`dataSource`), `datasetVersion`.

### 9.6 첫 방문 `/visit` (B)

**신청** · SIGNUP-VISIT-001 · 제목 `첫 방문 도움 신청`
- `온달이 어르신 댁에 찾아가 가입과 사용법을 도와드려요. 로그인하지 않아도 신청할 수 있어요.`
- **어르신**: 이름, 주소, 번호(없으면 비움). **방문**: 언제(필수), 걸리는 시간, `함께 부탁할 일 (선택)`(첫 방문 제외, 다시 누르면 풀림), 전할 말. **신청하는 분**: 이름, 관계, 번호.
- `적어 주신 정보를 방문 연결에 쓰는 데 동의해요`【신규】 필수.
- 센터로 로그인한 채 열면 신청자에 센터 이름과 번호, 관계 `주민센터`를 채운다.
- `온달 찾기` → `/visit/:token`.

**관리** `/visit/:token` · SIGNUP-VISIT-001 · 제목 `{이름} 어르신 첫 방문`
- 온달 고르기와 진행은 `ChooseOndal`, `CurrentRequest`를 쓴다. 온달이 없을 때 `가까운 주민센터에 문의하시면 대리 등록으로 도와드려요.`
- 완료: 가입했으면 `어르신이 가입을 마쳤어요. 이제 직접 도움을 요청할 수 있어요.`, 아니면 `방문은 끝났지만 아직 가입하지 않으셨어요. 주민센터에서 대리 등록을 할 수 있어요.` 취소: `신청을 취소했어요.`
- 맨 아래 `이 화면 주소 복사하기`, `처음 화면으로`. 관리 토큰이 7일 만에 끝나므로 복사 뒤 문구는 `복사했어요. 이 주소로 7일 동안 다시 볼 수 있어요.`로 한다.
- 잘못되거나 끝난 링크: `볼 수 없는 링크예요. 주소를 다시 확인해 주세요.`

### 9.7 현장 가입 `/join/:token` (B)

· SIGNUP-VISIT-002 · 제목 `{이름}님, 안녕하세요`
- `온달과 함께 천천히 가입해요. 세 가지만 하면 끝나요.` 1 휴대폰 번호 확인, 2 이름과 주소 확인, 3 동의하기. `시작하기`.
- 번호와 코드(`phoneHint`로 안내) → 이름·태어난 해·주소 → 동의. **세 단계를 모아 JOIN-SUBMIT 한 번으로 보낸다.** 끝나면 `/elder`.
- 코드는 마지막에 검사된다. 틀렸으면 적은 내용을 남긴 채 코드 화면으로 돌아간다. 정보를 적는 동안 3분이 지나면 코드를 다시 받는다.

| `state` | 문구 |
| --- | --- |
| `early` | `온달이 도착하면 함께 가입할 수 있어요.` |
| `joined` | `이미 가입을 마치셨어요. 처음 화면에서 로그인해 주세요.` |
| `closed` | `이미 끝난 방문이에요. 가입은 주민센터에서 도와드려요.` |
| 404 | `볼 수 없는 링크예요. 온달에게 다시 받아 주세요.` |

### 9.8 공유 `/share/:token` (B)

· FAM-SHR-001 · 제목 `도움 진행 상황`: 종류와 배지, 일시, `{온달} 온달이 함께해요.`, 인증 배지, 이동 중이면 ETA, 타임라인, 완료 뒤 상태(`condition`). 메모, 주소, 전화는 없다. 잘못되거나 만료되면 `볼 수 없는 링크예요. 보내 주신 분께 다시 확인해 주세요.`

## 10. 꼭 지킬 것

- 상태를 바꾸는 요청에는 최신 `version`을 보낸다. 409면 다시 읽고 사람이 판단하게 한다.
- 시간 초과와 노쇼는 서버가 판정한다. 프론트 시계로 상태를 바꾸지 않는다.
- 지원 불가이거나 빠진 항목이 있으면 저장하지 않는다.
- 토큰, 전화번호, 주소, 메모를 콘솔에 찍지 않는다.
- 화면에서 `fetch`나 mock을 직접 부르지 않는다.
- 음성 없이도 모든 일을 할 수 있어야 한다.
- 로드맵 기능(정산, 봉사시간, 수요 예측, 기관 연계, 안심번호, 온달 등급)은 자리도 만들지 않는다.

## 11. 구현 순서

`requirement_matrix.json`의 `delivery_stage` 순서다. 앞 단계가 통과하기 전에 다음 단계를 열지 않는다.

| 단계 (시간) | 프론트 요구사항 | 만드는 순서 | 통과 기준 |
| --- | --- | --- | --- |
| **G0** (0–1h) | COM-ONB-002, COM-AUTH-001, COM-AUTH-005, COM-UI-001. 시드 로그인만 먼저: COM-AUTH-002 | 설정 → `types` → `client`·어댑터 → 기본 컴포넌트 → `SessionProvider`·라우트 → 로그인 → `useLive` | health → meta → 로그인 → me가 실제 HTTP로 된다 |
| **G1** (1–5h) | ELD-HOME-001, ELD-REQ-001, ELD-REQ-002, ELD-REQ-003, ELD-REQ-004, ELD-REQ-005, ELD-CFM-001, ELD-CFM-002, ELD-CFM-003, ELD-MAT-001, ELD-MAT-002, ELD-STS-001, ELD-STS-002, OND-HOME-001, OND-REQ-001, OND-REQ-002, OND-REQ-003, OND-ACT-001, OND-ACT-002, OND-ACT-003, OND-ACT-005, FAM-SHR-001, COM-AUTH-004, COM-UI-002, AI-01, AI-02, AI-03, AI-04, AI-05, AI-06 | ① 버튼 입력 → 요청 → 추천·지정(T+2.5h) ② 수락(ETA) → 완료(T+4h) ③ 음성·LLM·TTS(T+5h) → 공유 | 로그인부터 완료까지 한 번 완주하고 두 화면이 2초 안팎으로 갱신된다 |
| **G2** (5–8h) | COM-AUTH-002, COM-AUTH-003, SIGNUP-DIRECT-ELDER, SIGNUP-DIRECT-ONDAL, SIGNUP-DIRECT-GUARD, SIGNUP-PROXY-001, SIGNUP-PROXY-002, SIGNUP-VISIT-001, SIGNUP-VISIT-002, ELD-FAM-001, FAM-HOME-001, FAM-NTF-001, FAM-REQ-001, ADM-REG-001, ADM-REQ-001 | 가입·동의 → 가족 요청·승인 → `ElderCare`·대리 신청 → 센터 등록 → 첫 방문 → 현장 가입 | 승인 전 보호자는 못 보고, 승인 뒤 대신 신청할 수 있다 |
| **G3** (8–10h) | COM-BLK-001, ELD-MAT-003, OND-REC-001, OND-PRF-002. 마무리: ELD-STS-001의 시간 초과, ELD-STS-002의 노쇼 | 평가 최소 저장 → 차단 → 노쇼 → 역공고 → 활동 시간 | 지원이 수락이 되지 않고, ETA + 30분 전에는 취소할 수 없다 |
| **G4** (10–11.5h) | COM-ONB-001, ELD-ONB-001, ELD-RAT-001, OND-ACT-004, OND-PRF-001, ADM-MAP-001, ADM-KPI-001 | 감사 화면·프로필 → KPI → 지도·시설 → 사용법 안내 → 접근성 점검 | 서버 집계와 화면이 같고, 표본 0은 `–`로 보인다 |
| **R** (11.5–16h) | 새 기능 없음 | 통합 오류 수정, 실기기, 발표 | 핵심 흐름을 3번 이어서 성공 |

## 12. 시연 시나리오

준비: 시연 데이터를 초기화하고, 같은 서버를 보는 탭 3개에 어르신(박순자), 온달(김하늘), 보호자(박지민)로 로그인한다. live에서는 META-DEMO의 계정을 쓴다. 마이크·위치·복사는 HTTPS나 localhost에서만 된다.

1. **핵심 흐름.** 어르신이 `말하기` → `내일 오전 10시에 병원 같이 가 줘` → 빠진 것(장소)에 답함 → 확인을 듣고 `맞아요` → 김하늘 선택. 온달이 도착 시간을 고르고 `수락할게요`. 어르신·보호자 화면이 함께 바뀐다.
2. **이동과 완료.** 온달이 출발 → 도착 예정 시간 변경 → 도착 → 상태 `괜찮으셨어요`와 메모 → `끝났어요`. 양쪽 평가.
3. **공유.** 보호자가 `진행 상황 공유하기`로 만든 링크를 로그인 없이 연다.
4. **AI 예외.** `집에서 주사 놔 줘`는 지원 불가로 막힌다. 마이크를 거부하면 버튼으로 신청한다.
5. **가족 연결과 대리 신청.** 새 보호자가 가입해 연결을 요청하고, 어르신이 승인한 뒤 대신 신청한다.
6. **첫 방문과 현장 가입.** 센터가 `먼저 살필 동네`에서 첫 방문을 신청 → 온달 도착 → `이 기기에서 열기`로 어르신이 가입 → 온달이 완료.
7. **매칭 예외.** 온달이 거절하면 다시 고르고, 추천이 없으면 역공고로 지원자를 고른다.
8. **노쇼.** ETA에서 30분이 지난 요청으로 확인 취소와 다시 부르기를 보인다. 실제로 30분을 기다릴 수 없어 C가 준비한 시연 데이터가 필요하다.
9. **센터 지표.** 앞에서 쌓인 성과지표와 사각지대 동네.

## 13. 계약 불일치 목록

'코드 값'은 `front_total`의 현재 구현이다. 다시 만들 때는 계약 값을 쓴다.

### 13.1 코드와 계약이 다른 것

| 번호 | 파일 | 항목 | 계약 값 | 코드 값 |
| --- | --- | --- | --- | --- |
| M01 | `types.ts`, mock JSON | 카테고리 코드 | `welfare_center`, `vehicle`, `first_visit` | `office`, `ride`, `firstVisit` |
| M02 | `types.ts` `User` | 사용자와 프로필 | `id`, `profile_id` 분리, `consent_required` | `id` 하나가 역할 id를 겸함 |
| M03 | `types.ts` `RequestDraft` | 일시 | `scheduled_at` ISO | `when` 표시용 글 |
| M04 | `types.ts` `RequestDraft` | 장소 | `meeting` Location | `where`, `atHome` |
| M05 | `types.ts` `RequestDraft` | 이동 조건과 시간 | `need_wheelchair`, `duration_minutes` 필수 | 필드 없음 |
| M06 | `types.ts` `HelpRequest` | 경합 방지 | `version`, `expected_version` | 없음 |
| M07 | `types.ts` `HelpRequest` | 취소 기록 | `cancel_reason` (`requester_canceled`, `no_show`) | `cancel{by, reason, seenBy}`, 사유 5종 |
| M08 | `types.ts` `HelpRequest` | 완료 상태 | `condition` | 없음 |
| M09 | `types.ts` `Review` | 평가 | `direction`, `stars`, `skipped`, `tags` | 방향별 `stars`만, 건너뛰기는 null |
| M10 | `types.ts` `VisitInfo` | 방문 토큰 | 요청 상세에 넣지 않음 | 관리·가입 토큰이 요청에 들어 있음 |
| M11 | `types.ts` `Elder` | 어르신 필드 | `user_id`, `disability`, `signup_path`, `consented_at` 등 | `registeredBy`, `consent{at, notify}`, 평평한 주소 |
| M12 | `types.ts` `Ondal` | 온달 필드 | 유형, 휠체어, 승인, 검증, 사진, 종류별 경험, `active` | 없음. 활동 여부는 `available` |
| M13 | `types.ts` `Guardian` | 가족 연결 | `pending`~`revoked` 연결 | `elderIds` 배열 |
| M14 | `types.ts` `Recommendation` | 추천 정보 | `score`, `reasons[]`, `badges[]` | `reason` 글 하나 |
| M15 | `types.ts` `SharedRequest` | 공유 정보 | `badges`, `condition` 포함 | 없음 |
| M16 | `types.ts` `Metrics`, `DongStat` | 통계 | `recommend`, `completion_rate`, `dong_code`, `facilities`, 출처 | 없음 |
| M17 | `api/auth.ts` `checkCode` | `0000` 판정 | 서버 | 브라우저에서 비교 |
| M18 | `api/auth.ts` `sendCode` | 인증 요청 | `challenge_id`, 재발급 30초 제한 | 아무것도 돌려주지 않음, 제한 없음 |
| M19 | `api/auth.ts` `login` | 새 번호 | `signup_ticket`으로 가입 | 오류로 막음 |
| M20 | `auth/SessionProvider.tsx` | 세션 | 토큰과 `/auth/me` | 사용자 JSON을 `localStorage`·`sessionStorage`에 저장하고 믿음 |
| M21 | `auth/SessionProvider.tsx` | 로그아웃 | 서버 세션 폐기 | 저장소만 지움 |
| M22 | `pages/home/HomePage.tsx` | 시연 초기화 | 센터 로그인 필요, `/api/meta/reset-demo` | 누구나 첫 화면에서 |
| M23 | `pages/elder/Consent.tsx`, `api/people.ts` | 동의 저장 | 항목별 값과 `version`, 사용자 id | `notify`만, 어르신 id |
| M24 | `hooks/useLive.ts` | 갱신 | 2000ms, 이전 응답 취소 | 5000ms와 DB 구독, 취소 없음 |
| M25 | `api/requests.ts` `cancelRequest` | 수락 뒤 취소 | ETA + 30분 뒤 노쇼 확인만 | 사유를 고르면 도착 전 언제든 취소 |
| M26 | `api/requests.ts` `cancelByOndal` | 온달의 취소 | 그런 전이가 없음 | '못 가게 됐어요'로 취소 |
| M27 | `api/requests.ts` `reportNotMet` | 도착 뒤 취소 | `arrived`에서는 `done`만 | '만나지 못했어요'로 취소 |
| M28 | `lib/late.ts`, `LateCard.tsx` | 늦음 기준 | ETA + 30분, 서버의 `no_show_warning` | ETA + 10분, 브라우저 시계 |
| M29 | `api/requests.ts` `replaceLateRequest` | 다시 부르기 | 취소 뒤 신청자가 새로 요청 | 취소와 새 요청을 한 번에 저장 |
| M30 | `api/requests.ts` `NO_SHOW_PENALTY` | 노쇼와 지수 | 지수는 어르신 평가로만 바뀜 | 노쇼마다 −3 |
| M31 | `api/requests.ts` `acceptRequest` | 수락 | 미래 `eta_at` 필수 | ETA 없이 수락 |
| M32 | `api/requests.ts` `departRequest` | 출발 | 저장된 ETA 사용 | 출발할 때 ETA를 정함 |
| M33 | `api/requests.ts` `updateEta` | ETA 수정 | `accepted`, `moving` | `moving`만 |
| M34 | `pages/ondal/EtaPicker.tsx` | ETA 범위 | 약속에 맞는 미래 시각 | 지금부터 5~180분. 내일 요청에 맞출 수 없음 |
| M35 | `ChooseOndal.tsx` `NoAnswerButton` | 10분 무응답 | 서버가 자동으로 해제 | 브라우저 시계로 버튼을 보이고 사람이 해제 |
| M36 | `pages/ondal/RequestView.tsx` `Moving` | 500m 확인 | 서버 409 뒤 `override_far` | 브라우저가 계산, 댁일 때만 |
| M37 | `api/requests.ts` `completeRequest` | 완료 | `condition` 필수 | 메모만 |
| M38 | `api/requests.ts` `createRequest` | 요청 생성 | `client_request_id`, 생성된 요청 반환 | 중복 방지 없음, 반환 없음 |
| M39 | `api/requests.ts` `getSharedRequest` | 공유 링크 | 따로 발급한 토큰, 7일 | 요청 id가 토큰, 만료 없음 |
| M40 | `api/requests.ts` `listOndalRequests` | 대기 중 개인정보 | 가린 이름, 전화 없음 | 전체 정보를 받아 화면에서만 가림 |
| M41 | `mocks/recommend.ts` | 추천 점수 | 35/25/20/20 | 특기 50 + 지수 × 0.5 − 거리 × 20 |
| M42 | `mocks/recommend.ts` | 추천 조건 | 시간·지역·휠체어·청소년·일정 겹침 포함 | 활동 여부·3km·차량·차단·거절만 |
| M43 | `mocks/parseTranscript.ts`, `api/requests.ts` | 요청서 | 서버 LLM의 12필드 | 브라우저 정규식, 4필드 |
| M44 | `pages/elder/ConfirmDraft.tsx` | 읽어 주기 | `confirm_text` 전체 | 일시·장소·종류만 |
| M45 | `pages/elder/NewRequest.tsx` | 3회 실패 | 이어진 인식 실패 | '다시 말할게요'를 누른 횟수 |
| M46 | `ReviewForm.tsx` | 보내기 | 별점을 골라야 활성 | 차단만 골라도 활성 |
| M47 | `api/people.ts` `unblock` | 차단 해제 | 차단 id | 상대 id |
| M48 | `pages/visit/VisitApplyPage.tsx` | 방문 일시 | 필수 | 비우면 '되도록 빨리' |
| M49 | `pages/visit/VisitApplyPage.tsx` | 개인정보 안내 | 확인 체크 | 없음 |
| M50 | `api/visit.ts` `applyVisit` | 관리 토큰 | 7일, `X-Visit-Token` | 만료 없음, 요청에 저장 |
| M51 | `api/visit.ts`, `JoinHelp.tsx` | 가입 토큰 | 도착 뒤 발급, 30분, 한 번 | 신청할 때 미리 만들고 만료 없음 |
| M52 | `api/visit.ts` `joinByVisit` | 현장 가입 | 번호·정보·동의를 한 번에 | 번호만 먼저, 나머지는 `/elder`에서 |
| M53 | `api/visit.ts` `getJoinInfo` | 공개 정보 | `phone_hint` | 전화번호 전체 |
| M54 | `api/center.ts` `registerElder` | 가족 연결 | `pending`, 어르신이 승인 | 보호자 계정을 만들고 바로 연결 |
| M55 | `api/center.ts` `listDongStats`, `getMetrics` | 집계 | 서버 집계와 출처 | 브라우저에서 계산 |
| M56 | 전체 어르신 화면 | 주요 글자 | 24px 이상 | 기본 20px |
| M57 | `pages/ondal/Profile.tsx` | 경험 | 종류별 실제 횟수 | 특기 목록 |
| M58 | `types.ts`, `api/center.ts`, `api/visit.ts` | 휴대폰 없음 | `null` | 빈 글 |
| M59 | `mocks/db.ts` | 데이터 원장 | 서버 DB. `localStorage`는 mock 모드만 | 늘 `localStorage` |
| M60 | `pages/home/HomePage.tsx` | 스플래시 | 세션 확인, 3초 넘으면 다시 시도 | 1.2초 뒤 넘어감 |

### 13.2 계약에는 있지만 코드에 없는 것

| 번호 | 요구사항 | 없는 것 |
| --- | --- | --- |
| N01 | SIGNUP-DIRECT-ELDER | 어르신 일반 가입 |
| N02 | SIGNUP-DIRECT-ONDAL | 온달 일반 가입 |
| N03 | SIGNUP-DIRECT-GUARD | 보호자 일반 가입과 연결 요청 |
| N04 | ELD-FAM-001 | 가족 연결 승인 |
| N05 | ELD-REQ-004, AI-04 | 지원 불가 안내 |
| N06 | ELD-REQ-005, AI-03 | 추가 질문과 보완 |
| N07 | ELD-MAT-003 | 역공고와 지원자 선택 |
| N08 | OND-REC-001 | 동네 공고와 지원 |
| N09 | OND-PRF-002 | 활동 시간·지역 설정 |
| N10 | ELD-ONB-001 | 사용법 안내 |
| N11 | ELD-RAT-001, OND-ACT-004 | 감사 화면 |
| N12 | ADM-MAP-001 | 지도와 복지시설 |
| N13 | ADM-KPI-001 | 서버로 보내는 녹음 시작 이벤트 |
| N14 | ELD-MAT-001 | 온달 사진과 검증 배지 |
| N15 | ELD-CFM-002 | 30초 넘을 때 다시 찾기 |
| N16 | ELD-REQ-003 | 버튼 입력의 장소·차량·휠체어 |

## 14. 다른 담당자에게 필요한 것

### C (백엔드)

1. `RequestDetail`에 **평가 여부**가 없다. 어르신과 온달 화면은 이미 평가했는지 알아야 한다. common_spec에는 `reviews`가 있지만 api_spec 응답 예에는 없다.
2. **진행 중인 공고를 다시 찾을 방법**이 없다. 공고 id는 만들 때만 받으므로 새로고침하면 지원자를 볼 수 없다. 요청 상세에 공고 id가 필요하다.
3. 지정이 풀린 것이 **거절 때문인지** 구분할 값이 없다. `need_reselect`는 처음 고를 때도 true다.
4. 수락 뒤 온달에게 주는 어르신 정보의 정확한 모양이 필요하다. 휴대폰이 없는 어르신은 비상연락처로 걸어야 한다.
5. 첫 방문에서 온달이 **어르신의 가입 여부**를 알 값(`joined`)이 요청 상세에 필요하다.
6. 첫 방문의 **신청자 이름과 관계**가 요청 상세에 없다. 온달 화면의 "누가 신청했는지"에 쓴다.
7. 댁이 아닌 장소를 `unknown`으로 보낼 때 `dong_code`에 무엇을 넣을지 정해야 한다. 이 문서는 어르신 댁의 동을 넣는다고 보았다.
8. VISIT-MANAGE 응답 예가 `requested_by: elder`, `category: hospital`이다. `applicant`, `first_visit`이 맞는지 확인이 필요하다.
9. 동 코드와 좌표, 시연 계정 목록, 개발 서버 포트. 노쇼 시연용으로 ETA가 30분 넘게 지난 요청.

### A (공통·어르신)

1. `types.ts`, `client.ts`, `requests.ts`를 G0에 먼저 맞춘다. 온달·보호자·방문 화면이 모두 기다린다.
2. B가 쓰는 함수: `acceptRequest`(ETA 필수), `arriveRequest`(`overrideFar`), `completeRequest`(`condition`), `confirmNoShow`, `issueShareLink`. 첫 방문 화면은 `visitToken`으로 부를 수 있어야 한다.
3. `PhoneAuth`가 `challengeId`를 넘겨야 로그인과 현장 가입이 함께 쓸 수 있다.
4. `ChooseOndal`은 A와 B의 화면이 모두 쓴다. 누가 고칠지 시작 전에 정한다.

### D (AI·센터)

1. 정상, 추가 질문, 지원 불가, 503의 AI 응답 예 4개.
2. 센터 화면은 `ElderCare`(B)를 함께 쓴다. props를 바꿀 때 서로 알린다.

### 팀장

1. 대회 규정에서 기존 프론트 코드와 이런 사전 문서를 써도 되는지 확인한다.
2. **어르신이 안 계실 때.** 온달이 도착했는데 만나지 못하면 계약에는 끝낼 길이 없다. `arrived`에서는 완료만 되기 때문이다.
3. **온달이 수락한 뒤 못 가게 됐을 때.** 온달이 취소할 수 없어 어르신이 ETA + 30분까지 기다려야 한다.
4. 2와 3을 받아들일지, 계약을 고칠지 정해야 한다. 프론트에서 따로 만들지 않는다.
