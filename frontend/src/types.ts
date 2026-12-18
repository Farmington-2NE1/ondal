/**
 * 공통 타입 원장(A 소유). 필드명은 docs/api_spec.md와 docs/contracts.json
 * (integration-2026-12-18-v2)의 snake_case를 그대로 쓴다. camelCase로 바꾸지 않는다.
 */

// ── 코드 사전 ───────────────────────────────────────────────

export const ROLES = ['elder', 'ondal', 'guardian', 'center'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABEL: Record<Role, string> = {
  elder: '어르신',
  ondal: '온달',
  guardian: '보호자',
  center: '주민센터',
}

/** 로그인한 뒤 이동할 역할별 홈 */
export const ROLE_HOME: Record<Role, string> = {
  elder: '/elder',
  ondal: '/ondal',
  guardian: '/guardian',
  center: '/center',
}

export const CATEGORIES = [
  'hospital',
  'shopping',
  'device',
  'welfare_center',
  'housework',
  'companion',
  'vehicle',
  'first_visit',
] as const
export type Category = (typeof CATEGORIES)[number]

export const CATEGORY_LABEL: Record<Category, string> = {
  hospital: '병원 동행',
  shopping: '장보기·심부름',
  device: '전자기기 도움',
  welfare_center: '주민센터 동행',
  housework: '간단한 집안일',
  companion: '말벗·간단 상담',
  vehicle: '차량 동반',
  first_visit: '첫 방문 도움',
}

/** 정상으로 진행될 때 거치는 순서 */
export const PROGRESS = ['waiting', 'accepted', 'moving', 'arrived', 'done'] as const
export type Status = (typeof PROGRESS)[number] | 'canceled'

export const STATUS_LABEL: Record<Status, string> = {
  waiting: '대기',
  accepted: '수락',
  moving: '이동 중',
  arrived: '도착',
  done: '완료',
  canceled: '취소',
}

/** 요청을 신청한 사람. Role과 다르다(applicant = 로그인 없는 첫 방문 신청자). */
export type Requester = 'elder' | 'guardian' | 'center' | 'applicant'
export type OndalType = 'adult' | 'university_student' | 'teenager' | 'active_senior'
export type ApprovalStatus = 'pending' | 'approved' | 'rejected'
export type ConnectionStatus = 'pending' | 'approved' | 'rejected' | 'expired' | 'revoked'
export type Condition = 'normal' | 'caution' | 'danger'
export type SignupPath = 'direct' | 'proxy' | 'visit'

// ── 응답 봉투 ───────────────────────────────────────────────

export interface ApiMeta {
  /** 추적용 id. 도움 요청의 id가 아니다. */
  request_id: string
  server_time: string
  draft_id?: string
  revision?: number
  model_mode?: 'live' | 'mock'
  need_button_input?: boolean
  location_unverified?: boolean
}

export interface ApiResult<T> {
  data: T
  meta: ApiMeta
}

export interface ApiError {
  error: { code: string; message: string; details: Record<string, unknown> | null }
  meta: { request_id: string; server_time: string }
}

// ── 사람 ────────────────────────────────────────────────────

/** id는 사용자 id다. 어르신·온달·센터 API에는 profile_id를 보낸다. */
export interface SessionUser {
  id: string
  role: Role
  profile_id: string
  name: string
  phone: string
  consent_required: boolean
}

/** DOM에도 같은 이름의 전역 타입이 있으니 꼭 import해서 쓴다. */
export interface Location {
  dong_code: string
  address: string
  /** lat과 lng는 둘 다 있거나 둘 다 null이다. */
  lat: number | null
  lng: number | null
  coordinate_source: 'geocoded' | 'gps' | 'demo' | 'unknown'
  mode: 'in_person' | 'remote' | 'center_supervised'
}

export interface Contact {
  name: string
  phone: string
  relation: string
}

export interface Senior {
  id: string
  /** 아직 가입하지 않은 대리 등록·첫 방문 어르신은 null */
  user_id: string | null
  name: string
  birth_year: number | null
  contact_phone: string | null
  location: Location
  disability: boolean | null
  emergency_contact: Contact | null
  signup_path: SignupPath
  registered_center_id: string | null
  join_helper_id: string | null
  consented_at: string | null
}

/** 수락 전 온달이나 승인 전 보호자에게 보이는 가린 정보 */
export interface SeniorSummary {
  id: string
  display_name: string
}

/** 추천·지정 화면에 보이는 온달. 전화번호와 주소가 없다. */
export interface OndalCard {
  id: string
  name: string
  ondal_type: OndalType
  skills: Category[]
  has_car: boolean
  wheelchair_capable: boolean
  approval_status: ApprovalStatus
  verification_level: string
  photo_url: string | null
  intro: string
  ondal_index: number
  help_count: number
  rating_avg: number
  rating_count: number
  category_experience: Partial<Record<Category, number>>
}

/** 온달 본인의 프로필 */
export interface Ondal extends OndalCard {
  user_id: string
  birth_year: number
  active: boolean
  location: Location
}

/** weekday는 월요일 0 ~ 일요일 6, 시각은 HH:MM */
export interface AvailabilitySlot {
  weekday: number
  start_time: string
  end_time: string
}

export interface Consent {
  privacy: boolean
  matching_share: boolean
  location_activity: boolean
  notify: boolean
  version: string
}

// ── 인증 ────────────────────────────────────────────────────

export interface CodeChallenge {
  challenge_id: string
  expires_in: number
  retry_after: number
  /** 시연 환경이 아니면 null */
  demo_code: string | null
}

export interface LoginInput {
  role: Role
  phone: string
  code: string
  challenge_id: string
}

export interface Authenticated {
  result: 'authenticated'
  access_token: string
  token_type: 'bearer'
  expires_at: string
  user: SessionUser
}

export interface SignupRequired {
  result: 'signup_required'
  signup_ticket: string
  role: Role
  expires_in: number
}

export type LoginResult = Authenticated | SignupRequired

export interface ElderProfileInput {
  name: string
  birth_year: number
  location: Location
  disability: boolean | null
  guardian_phone: string | null
  relation: string | null
}

export interface OndalProfileInput {
  name: string
  birth_year: number
  ondal_type: OndalType
  dong_codes: string[]
  location: Location
  availability_slots: AvailabilitySlot[]
  has_car: boolean
  wheelchair_capable: boolean
  photo_url: string | null
  intro: string
  skills: Category[]
  /** 청소년은 true여야 한다. */
  guardian_consent: boolean
}

export interface GuardianProfileInput {
  name: string
  senior_phone: string
  relation: string
}

export type RegisterInput = { signup_ticket: string; consent: Consent } & (
  | { role: 'elder'; profile: ElderProfileInput }
  | { role: 'ondal'; profile: OndalProfileInput }
  | { role: 'guardian'; profile: GuardianProfileInput }
)

// ── 시연 메타 ───────────────────────────────────────────────

export interface DemoAccount {
  name: string
  phone: string
  role: Role
}

export interface Dong {
  code: string
  name: string
  lat: number
  lng: number
  coordinate_source: Location['coordinate_source']
}

export interface DemoMeta {
  accounts: DemoAccount[]
  categories: Category[]
  poll_ms: number
  dongs: Dong[]
}

// ── AI 요청서 (12필드 고정) ─────────────────────────────────

export type AIMissingField = 'category' | 'datetime' | 'place' | 'need_car' | 'need_wheelchair'

export interface AIResult {
  category: Category | null
  datetime: string | null
  place: string | null
  need_car: boolean | null
  need_wheelchair: boolean | null
  notes: string
  missing_fields: AIMissingField[]
  followup_question: string | null
  confirm_text: string | null
  warnings: string[]
  is_unsupported: boolean
  reject_reason: string | null
}

// ── 도움 요청 ───────────────────────────────────────────────

export interface RequestInput {
  /** 한 번 확정할 때 하나. 다시 보낼 때도 같은 값을 쓴다. */
  client_request_id: string
  senior_id: string
  requested_by: 'elder' | 'guardian' | 'center'
  draft_id: string | null
  category: Category
  scheduled_at: string
  /** 30~180 */
  duration_minutes: number
  meeting: Location
  need_car: boolean
  need_wheelchair: boolean
  notes: string
  /** first_visit은 넣을 수 없다. */
  extra_category: Category | null
}

/** 각 상태가 된 시각 */
export type StatusTimes = Partial<Record<Status, string>>

export interface RequestDetail {
  id: string
  senior_id: string
  ondal_id: string | null
  requested_by: Requester
  created_by_user_id: string | null
  category: Category
  scheduled_at: string
  duration_minutes: number
  meeting: Location
  need_car: boolean
  need_wheelchair: boolean
  notes: string
  extra_category: Category | null
  status: Status
  /** 요청을 바꿀 때 expected_version으로 보낸다. */
  version: number
  created_at: string
  selected_at: string | null
  eta_at: string | null
  times: StatusTimes
  arrived_place: { lat: number; lng: number } | null
  condition: Condition | null
  memo: string
  cancel_reason: string | null
  draft_id: string | null
  /** 온달이 수락하기 전에는 SeniorSummary다. 'display_name' in senior로 구분한다. */
  senior: Senior | SeniorSummary
  ondal: OndalCard | null
}

export interface RequestStatus {
  request_id: string
  status: Status
  version: number
  ondal_id: string | null
  eta_at: string | null
  times: StatusTimes
  timeout_warning: boolean
  need_reselect: boolean
  no_show_warning: boolean
  cancel_reason: string | null
}

export interface RequestCreated {
  request: RequestDetail
  /** 같은 client_request_id를 다시 보냈으면 null. 그때는 createShareToken을 쓴다. */
  share_url: string | null
}

export interface Recommendation {
  ondal: OndalCard
  distance_km: number
  score: number
  reasons: string[]
  badges: string[]
  recommended_at: string
}

export interface RejectResult extends RequestStatus {
  excluded_ondal_ids: string[]
}

export interface RetryResult {
  status: RequestStatus
  recommendations: Recommendation[]
}

export interface CheckoutResult {
  request: RequestDetail
  activity_minutes: number
}

export interface NoShowResult extends RequestStatus {
  can_create_new_request: boolean
}

export interface AcceptRequestBody {
  status: 'accepted'
  eta_at: string
  expected_version: number
}

export interface DepartRequestBody {
  status: 'moving'
  expected_version: number
}

export interface ShareToken {
  share_url: string
  expires_in: number
}

/** 공유 링크로 보는 내용. 주소, 전화번호, 메모는 없다. */
export interface SharedRequest {
  category: Category
  scheduled_at: string
  status: Status
  eta_at: string | null
  times: StatusTimes
  ondal_display_name: string | null
  badges: string[]
  condition: Condition | null
}

// ── 평가·차단 ───────────────────────────────────────────────

export type ReviewDirection = 'elder_to_ondal' | 'ondal_to_elder'
export type ReviewTag = 'kind' | 'punctual' | 'helpful' | 'careful'

export interface ReviewInput {
  direction: ReviewDirection
  /** skipped가 true일 때만 null */
  stars: number | null
  skipped: boolean
  tags: ReviewTag[]
  never_again: boolean
}

export interface ReviewResult {
  review: Pick<ReviewInput, 'direction' | 'stars' | 'skipped'>
  ondal_index: number
}

export interface Block {
  id: string
  target_type: 'elder' | 'ondal'
  target_id: string
  /** 목록 조회에만 있다. */
  display_name?: string
}

// ── 가족 연결 ───────────────────────────────────────────────

export interface FamilyConnection {
  id: string
  guardian_user_id: string
  senior_id: string
  relation: string
  status: ConnectionStatus
  expires_at: string
  /** 목록 조회에만 있다. 승인 전에는 가린 정보만 온다. */
  senior?: Senior | SeniorSummary
}

// ── 첫 방문·현장 가입 ───────────────────────────────────────

export interface VisitInput {
  applicant: Contact
  senior: { name: string; phone: string | null; location: Location }
  scheduled_at: string
  duration_minutes: number
  extra_category: Category | null
  notes: string
}

export interface VisitCreated {
  request_id: string
  manage_url: string
  manage_token: string
  expires_at: string
}

export interface VisitDetail {
  request: RequestDetail
  joined: boolean
}

export interface JoinToken {
  join_url: string
  expires_in: number
}

export interface JoinInfo {
  senior_display_name: string
  phone_hint: string
  state: 'early' | 'ready' | 'joined' | 'closed'
}

export interface JoinInput {
  challenge_id: string
  phone: string
  code: string
  name: string
  birth_year: number
  location: Location
  consent: Consent
}

// ── 역공고 ──────────────────────────────────────────────────

export type ApplicationStatus = 'applied' | 'withdrawn' | 'selected' | 'closed'

export interface Recruitment {
  id: string
  request_id: string
  status: 'open' | 'closed' | 'expired'
  category: Category
  scheduled_at: string
  duration_minutes: number
  dong_code: string
  distance_km: number
  need_car: boolean
  need_wheelchair: boolean
  application_count: number
}

export interface RecruitmentApplication {
  recruitment_id: string
  ondal_id: string
  status: ApplicationStatus
}

/** 지원은 수락이 아니다. 신청자가 selectOndal(source: 'recruitment')로 고른다. */
export interface RecruitmentApplicant extends Recommendation {
  application_status: ApplicationStatus
}

// ── 주민센터 ────────────────────────────────────────────────

export interface SeniorCreateInput {
  name: string
  birth_year: number
  /** 휴대폰이 없으면 null이고 emergency_contact가 꼭 있어야 한다. */
  phone: string | null
  location: Location
  emergency_contact: Contact | null
  id_checked: boolean
}

export interface SeniorCreated {
  senior: Senior
  connection_status: ConnectionStatus | null
}

export interface DongStat {
  dong_code: string
  name: string
  households: number
  requests: number
  /** 요청이 없으면 null */
  households_per_request: number | null
  underserved: boolean
  categories: { category: Category; count: number }[]
}

export interface DashboardOverview {
  year: string
  data_source: 'public' | 'csv' | 'demo'
  dataset_version: string
  stats: DongStat[]
  facilities: { id: string; name: string; dong_code: string; lat: number; lng: number }[]
}

export interface Metric {
  average_ms: number | null
  count: number
}

export interface Metrics {
  draft: Metric
  accept: Metric
  recommend: Metric
  done: number
  canceled: number
  ongoing: number
  completion_rate: number | null
  data_source: string
}
