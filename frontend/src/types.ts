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

/** 정상으로 진행될 때 거치는 순서 */
export const PROGRESS = ['waiting', 'accepted', 'moving', 'arrived', 'done'] as const
/** 요청 상태. 모든 화면이 이 값만 쓴다. canceled는 done이 되기 전에 갈 수 있다. */
export type Status = (typeof PROGRESS)[number] | 'canceled'

export const STATUS_LABEL: Record<Status, string> = {
  waiting: '대기',
  accepted: '수락',
  moving: '이동 중',
  arrived: '도착',
  done: '완료',
  canceled: '취소',
}

export const CATEGORIES = [
  'hospital',
  'shopping',
  'device',
  'office',
  'housework',
  'companion',
  'ride',
  'firstVisit',
] as const
export type Category = (typeof CATEGORIES)[number]

export const CATEGORY_LABEL: Record<Category, string> = {
  hospital: '병원 동행',
  shopping: '장보기·심부름',
  device: '전자기기 도움',
  office: '주민센터 동행',
  housework: '간단한 집안일',
  companion: '말벗·간단 상담',
  ride: '차량 동반',
  firstVisit: '첫 방문 도움',
}

export interface Place {
  lat: number
  lng: number
}

export interface User {
  id: string
  name: string
  role: Role
  phone: string
}

export interface Contact {
  name: string
  relation: string
  phone: string
}

export interface Elder extends User, Place {
  role: 'elder'
  /** 첫 방문 도움으로 신청만 되어 있고 아직 모르면 null */
  birthYear: number | null
  address: string
  /** 가족·비상연락처. 휴대폰이 없어 phone이 빈 글이면 꼭 있다. */
  emergency: Contact | null
  /** 대리 등록한 주민센터. 직접 가입했으면 null */
  registeredBy: string | null
  /** 첫 방문에서 가입을 도운 온달. 그렇게 가입하지 않았으면 null */
  joinHelperId: string | null
  /** 본인이 동의한 기록. 다른 사람이 등록하거나 신청해 준 뒤 첫 로그인 전이면 null */
  consent: { at: string; notify: boolean } | null
}

export interface Ondal extends User, Place {
  role: 'ondal'
  intro: string
  skills: Category[]
  hasCar: boolean
  available: boolean
  /** 온달 지수 (0~100) */
  ondalIndex: number
  helpCount: number
  ratingAvg: number
  ratingCount: number
}

export interface Guardian extends User {
  role: 'guardian'
  elderIds: string[]
}

/** 온달이 도착해서 확인한 어르신의 상태. 완료할 때 꼭 고른다. */
export const CONDITION_LABEL = {
  normal: '괜찮으셨어요',
  caution: '조금 걱정돼요',
  danger: '바로 살펴봐야 해요',
}
export type Condition = keyof typeof CONDITION_LABEL

/** 저장하기 전의 요청서 */
export interface RequestDraft {
  category: Category
  when: string
  /** 약속 시각(시간대가 있는 ISO). 정해지지 않았으면 null */
  scheduledAt?: string | null
  where: string
  /** 만나는 곳이 어르신 댁인지 */
  atHome: boolean
  needsCar: boolean
  note: string
  /** 첫 방문 때 함께 부탁할 일 */
  extraCategory: Category | null
}

/** 도움을 주고받은 두 사람 중 한쪽 */
export type Side = 'elder' | 'ondal'

/** 요청을 신청한 사람. elder가 아니면 대리 신청이다. */
export type Requester = 'elder' | 'guardian' | 'center' | 'applicant'

/** 로그인 없이 신청한 첫 방문 도움에만 있는 정보 */
export interface VisitInfo {
  applicant: Contact
  /** 신청한 사람이 /visit/:token 에서 쓴다 */
  manageToken: string
  /** 어르신이 /join/:token 에서 가입할 때 쓴다 */
  joinToken: string
}

export const CANCEL_REASON_LABEL = {
  schedule: '일정 변경',
  noContact: '연락 안 됨',
  other: '기타',
  /** 온달이 늦어 다른 온달을 골랐다 */
  late: '도착이 늦음',
  /** 온달이 도착했지만 어르신이 안 계셨다 */
  absent: '자리에 안 계심',
}
export type CancelReason = keyof typeof CANCEL_REASON_LABEL

/** 취소한 기록. 취소한 시각은 HelpRequest.times에 있다. */
export interface CancelInfo {
  by: Requester | 'ondal'
  /** 수락되기 전에 취소했으면 null */
  reason: CancelReason | null
  /** 취소된 것을 아는 쪽. 취소한 본인은 처음부터 들어 있다. */
  seenBy: Side[]
}

export interface Review {
  /** 건너뛰었으면 null */
  stars: number | null
}

/** 요청서를 만든 과정의 시각. 확정·수락·완료 시각은 HelpRequest.times에 있다. */
export interface DraftTimes {
  /** 말로 하지 않고 종류를 골랐으면 null */
  recordingStartedAt: string | null
  draftedAt: string
}

export interface HelpRequest extends RequestDraft {
  id: string
  elderId: string
  /** 아직 온달을 고르지 않았거나 온달이 거절했으면 null */
  ondalId: string | null
  requestedBy: Requester
  status: Status
  /** 요청을 바꾸는 쪽이 expected_version으로 보내는 값. 바뀔 때마다 1씩 오른다. */
  version: number
  scheduledAt: string | null
  /** 완료할 때 온달이 고른 어르신 상태 */
  condition: Condition | null
  createdAt: string
  assignedAt: string | null
  /** 온달이 정한 도착 예정 시각 */
  etaAt: string | null
  /** 각 상태가 된 시각 */
  times: Partial<Record<Status, string>>
  arrivedPlace: Place | null
  /** 온달이 남긴 어르신 상태 메모 */
  memo: string
  /** 거절했거나 응답이 없어 추천에서 빼 둔 온달 */
  declinedOndalIds: string[]
  reviews: Partial<Record<Side, Review>>
  /** 취소되지 않았으면 null */
  cancel: CancelInfo | null
  visit: VisitInfo | null
  /** 어르신이 요청서를 거치지 않은 대리 신청이면 null */
  draftTimes: DraftTimes | null
}

export interface RequestDetail extends HelpRequest {
  elder: Elder
  ondal: Ondal | null
}

export interface Recommendation {
  ondal: Ondal
  distanceKm: number
  reason: string
}

/** '다시 만나지 않기'. 한쪽만 정해도 서로 추천되지 않는다. */
export interface Block {
  elderId: string
  ondalId: string
  by: Side
}

/** 동네 하나의 고령 1인가구와 요청 집계 */
export interface DongStat {
  dong: string
  households: number
  requests: number
  /** 요청 1건당 고령 1인가구 수. 클수록 도움이 덜 닿았다. 요청이 없으면 null */
  householdsPerRequest: number | null
  /** 전체 평균보다 크게 높아 먼저 살필 동네인지 */
  underserved: boolean
  /** 많은 순 */
  categories: { category: Category; count: number }[]
}

/** 주민센터에 보여 주는 성과지표 */
export interface Metrics {
  /** 녹음 시작 → 요청서 생성 */
  draft: { averageMs: number | null; count: number }
  /** 요청 확정 → 온달 수락 */
  accept: { averageMs: number | null; count: number }
  done: number
  canceled: number
  ongoing: number
}

/** 공유 링크로 보여 주는 내용. 연락처, 주소, 메모는 담지 않는다. */
export interface SharedRequest {
  category: Category
  when: string
  status: Status
  etaAt: string | null
  times: HelpRequest['times']
  ondalName: string | null
}
