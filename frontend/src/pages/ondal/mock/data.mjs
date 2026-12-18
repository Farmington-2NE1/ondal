/** [MOCK] server.mjs가 쓰는 시연용 가짜 데이터. 실제 사람이나 실제 응답이 아니다. */

export const MINUTE = 60_000

/** +09:00이 붙은 ISO */
export const iso = (ms) => new Date(ms + 9 * 60 * MINUTE).toISOString().replace(/\.\d+Z$/, '+09:00')
export const isoIn = (minutes) => iso(Date.now() + minutes * MINUTE)

const uuid = (head, n) =>
  `${String(head).repeat(8)}-${String(head).repeat(4)}-4${String(head).repeat(3)}-8${String(head).repeat(3)}-${String(head).repeat(11)}${n}`

export const ONDAL_ID = uuid(3, 3)
export const GUARDIAN_USER_ID = uuid('a', 1)
export const seniorId = (n) => uuid(2, n)
export const requestId = (n) => uuid(4, n)

export const DONGS = [
  { code: 'demo-haengun', name: '샘플동', lat: 37.4815, lng: 126.9565, coordinate_source: 'demo' },
  { code: 'demo-nakseong', name: '가상동', lat: 37.4771, lng: 126.9582, coordinate_source: 'demo' },
]

const PLACE = {
  dong_code: 'demo-haengun',
  address: '샘플동 시연길 1',
  lat: 37.4815,
  lng: 126.9565,
  coordinate_source: 'demo',
  mode: 'in_person',
}

export const buildUsers = () => [
  {
    id: uuid(9, 9),
    role: 'ondal',
    profile_id: ONDAL_ID,
    name: '샘플온달01(MOCK)',
    phone: '01000000101',
    consent_required: false,
  },
  {
    id: GUARDIAN_USER_ID,
    role: 'guardian',
    profile_id: uuid('b', 1),
    name: '샘플보호자01(MOCK)',
    phone: '01000000201',
    consent_required: false,
  },
]

export const buildOndal = (change = {}) => ({
  id: ONDAL_ID,
  user_id: uuid(9, 9),
  name: '샘플온달01(MOCK)',
  ondal_type: 'adult',
  birth_year: 1995,
  skills: ['hospital', 'shopping', 'companion'],
  has_car: true,
  wheelchair_capable: false,
  active: true,
  approval_status: 'approved',
  verification_level: 'demo_verified',
  photo_url: null,
  intro: '시연용 소개예요.',
  ondal_index: 80,
  help_count: 10,
  rating_avg: 4.5,
  rating_count: 10,
  location: PLACE,
  category_experience: { hospital: 8, companion: 2 },
  ...change,
})

/** 주소, 생년, user_id가 없는 추천·지정용 카드 */
export function toCard({ user_id, birth_year, active, location, ...card }) {
  return card
}

export const buildSenior = (id, name, change = {}) => ({
  id,
  user_id: null,
  name,
  birth_year: 1950,
  contact_phone: `0100000000${id.at(-1)}`,
  location: PLACE,
  disability: null,
  emergency_contact: null,
  signup_path: 'direct',
  registered_center_id: null,
  join_helper_id: null,
  consented_at: isoIn(-60),
  ...change,
})

export const maskName = (name) => `${name[0]}○${name.slice(2)}`.replace(/\d+$/, '')

export function buildRequest(id, senior, startsIn, change = {}) {
  const created = isoIn(-2)
  return {
    id,
    senior_id: senior.id,
    ondal_id: ONDAL_ID,
    requested_by: 'elder',
    created_by_user_id: null,
    category: 'hospital',
    scheduled_at: isoIn(startsIn),
    duration_minutes: 60,
    meeting: PLACE,
    need_car: false,
    need_wheelchair: false,
    notes: '',
    extra_category: null,
    status: 'waiting',
    version: 1,
    created_at: created,
    selected_at: created,
    eta_at: null,
    times: { waiting: created },
    arrived_place: null,
    condition: null,
    memo: '',
    cancel_reason: null,
    draft_id: null,
    ...change,
  }
}
