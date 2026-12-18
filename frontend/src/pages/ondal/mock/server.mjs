/**
 * [MOCK] 실제 백엔드가 아니다. 앱 코드에서 import하지 않는다.
 *
 * 백엔드에 아직 없는 API로 온달·보호자·첫 방문 화면을 확인하기 위한 서버다.
 * docs/contracts.json(integration-2026-12-18-v2) 형식으로 답하고, 데이터는 메모리에만 둔다.
 * 추천은 늘 같은 온달 한 명이고, 10분 지정 해제와 토큰 만료는 흉내 내지 않는다.
 *
 *   node src/pages/ondal/mock/server.mjs   (frontend 폴더, 127.0.0.1:8000. 실제 백엔드는 꺼 둔다)
 *   npm run dev                            (다른 터미널. 시연용 계정, 인증번호 0000)
 */
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import {
  buildOndal,
  buildRequest,
  buildSenior,
  buildUsers,
  DONGS,
  GUARDIAN_USER_ID,
  iso,
  isoIn,
  maskName,
  MINUTE,
  requestId,
  seniorId,
  toCard,
} from './data.mjs'

const ACTIVE = ['waiting', 'accepted', 'moving', 'arrived']

class MockError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}
const invalid = (message) => new MockError(400, 'VALIDATION_ERROR', message)
const forbidden = () => new MockError(403, 'FORBIDDEN', '볼 수 있는 권한이 없어요.')
const notFound = () => new MockError(404, 'NOT_FOUND', '찾을 수 없어요.')
const conflict = (message = '그 사이 내용이 바뀌었어요. 다시 확인해 주세요.') =>
  new MockError(409, 'STATE_OR_VERSION_CONFLICT', message)

/** 명세에 없는 값이 오거나 꼭 있어야 할 값이 없으면 400 */
function check(body, required, optional = []) {
  const keys = Object.keys(body ?? {})
  const extra = keys.find((key) => !required.includes(key) && !optional.includes(key))
  const missing = required.find((key) => !keys.includes(key))
  if (extra) throw invalid(`모르는 값: ${extra}`)
  if (missing) throw invalid(`빠진 값: ${missing}`)
}

const connection = (senior_id, status, change = {}) => ({
  id: randomUUID(),
  guardian_user_id: GUARDIAN_USER_ID,
  senior_id,
  relation: '자녀',
  status,
  expires_at: isoIn(24 * 60),
  ...change,
})

function buildDb() {
  const s1 = buildSenior(seniorId(1), '샘플어르신01')
  const s2 = buildSenior(seniorId(2), '가상어르신02')
  const s3 = buildSenior(seniorId(3), '나무어르신03')
  const s4 = buildSenior(seniorId(4), '하늘어르신04')
  return {
    users: buildUsers(),
    ondals: [buildOndal()],
    seniors: [s1, s2, s3, s4],
    requests: [
      buildRequest(requestId(1), s1, 24 * 60, { notes: '천천히 동행해 주세요.' }),
      buildRequest(requestId(2), s2, 24 * 60 + 30, {
        category: 'shopping',
        requested_by: 'guardian',
        need_car: true,
      }),
      buildRequest(requestId(3), s3, 30, { category: 'companion' }),
    ],
    connections: [connection(s4.id, 'approved'), connection(s2.id, 'pending')],
    posts: [],
    /** 공고 id → { 온달 id: 지원 상태 } */
    applications: {},
    /** 거절·무응답으로 추천에서 뺀 요청 id */
    excluded: new Set(),
    reviews: [],
    blocks: [],
    sessions: new Map(),
    challenges: new Map(),
    tickets: new Map(),
    // 토큰 → 요청 id
    manage: new Map(),
    join: new Map(),
    share: new Map(),
  }
}

/** 서버마다 데이터를 새로 만들어, 테스트마다 따로 쓸 수 있다. */
export function createMockServer() {
  const db = buildDb()

  // ── 응답 모양 ─────────────────────────────────────────────
  const seniorOf = (id) => db.seniors.find((s) => s.id === id)
  const ondalOf = (id) => db.ondals.find((o) => o.id === id)
  const requestOf = (id) => db.requests.find((r) => r.id === id)
  const summary = (senior) => ({ id: senior.id, display_name: maskName(senior.name) })

  function toDetail(row, forOndal) {
    const senior = seniorOf(row.senior_id)
    const ondal = ondalOf(row.ondal_id)
    return {
      ...row,
      senior: forOndal && row.status === 'waiting' ? summary(senior) : senior,
      ondal: ondal && !forOndal ? toCard(ondal) : null,
    }
  }
  const toStatus = (row) => ({
    request_id: row.id,
    status: row.status,
    version: row.version,
    ondal_id: row.ondal_id,
    eta_at: row.eta_at,
    times: row.times,
    timeout_warning: false,
    need_reselect: row.status === 'waiting' && row.ondal_id === null,
    no_show_warning: false,
    cancel_reason: row.cancel_reason,
  })
  const recommend = (ondal) => ({
    ondal: toCard(ondal),
    distance_km: 0.5,
    score: 75.67,
    reasons: ['500m 거리', '같은 도움 경험 8회'],
    badges: ['시연 검증'],
    recommended_at: isoIn(0),
  })

  // ── 권한과 검사 ───────────────────────────────────────────
  const linked = (user, id) =>
    user?.role === 'guardian' &&
    db.connections.some(
      (c) => c.guardian_user_id === user.id && c.senior_id === id && c.status === 'approved',
    )

  /** 요청을 관리할 수 있는 사람(승인된 보호자, 관리 토큰)만 */
  function managed(who, id) {
    const row = requestOf(id)
    if (!row) throw notFound()
    const visitor = who.visit && db.manage.get(who.visit) === id
    if (!visitor && !linked(who.user, row.senior_id)) throw forbidden()
    return row
  }
  /** 지정된 온달만 */
  function assigned(who, id) {
    const row = requestOf(id)
    if (!row) throw notFound()
    if (who.user?.role !== 'ondal' || row.ondal_id !== who.user.profile_id) throw forbidden()
    return row
  }
  function mustBe(row, version, ...statuses) {
    if (!Number.isInteger(version)) throw invalid('expected_version이 필요해요.')
    if (row.version !== version || !statuses.includes(row.status)) throw conflict()
  }
  function self(who, id) {
    if (who.user.profile_id !== id) throw forbidden()
    return id
  }
  function move(row, status) {
    row.status = status
    row.times = { ...row.times, [status]: isoIn(0) }
  }
  /** version을 올리고 상태 응답을 만든다. */
  function saved(row) {
    row.version += 1
    return toStatus(row)
  }
  function futureEta(text) {
    if (!/(Z|[+-]\d\d:\d\d)$/.test(text ?? '') || !(Date.parse(text) > Date.now())) {
      throw new MockError(400, 'INVALID_TRANSITION_OR_ETA', '도착 예정 시각을 다시 골라 주세요.')
    }
    return iso(Date.parse(text))
  }
  function startSession(user) {
    const token = randomUUID()
    db.sessions.set(token, user)
    return {
      result: 'authenticated',
      access_token: token,
      token_type: 'bearer',
      expires_at: isoIn(12 * 60),
      user,
    }
  }
  function verifyPhone({ challenge_id, phone, code }) {
    if (db.challenges.get(challenge_id) !== phone) {
      throw new MockError(400, 'CHALLENGE_EXPIRED', '인증번호를 다시 받아 주세요.')
    }
    if (code !== '0000') throw new MockError(401, 'INVALID_CODE', '인증번호가 달라요.')
  }
  function needConsent(consent, location) {
    check(consent, ['privacy', 'matching_share', 'location_activity', 'notify', 'version'])
    if (!consent.privacy || !consent.matching_share || (location && !consent.location_activity)) {
      throw new MockError(400, 'CONSENT_REQUIRED', '필수 항목에 동의해 주세요.')
    }
  }
  function joinedSenior(phone) {
    const senior = db.seniors.find((s) => s.contact_phone === phone)
    if (!senior) throw new MockError(404, 'SENIOR_NOT_FOUND', '아직 가입하지 않은 어르신이에요.')
    return senior
  }
  function addRequest(senior, input) {
    if (db.requests.some((r) => r.senior_id === senior.id && ACTIVE.includes(r.status))) {
      throw new MockError(409, 'ACTIVE_REQUEST_EXISTS', '이미 진행 중인 요청이 있어요.')
    }
    const row = buildRequest(randomUUID(), senior, 0, {
      ondal_id: null,
      selected_at: null,
      ...input,
    })
    db.requests.unshift(row)
    return row
  }
  const newUser = (role, name, phone, profile_id = randomUUID()) => {
    const user = { id: randomUUID(), role, profile_id, name, phone, consent_required: false }
    db.users.push(user)
    return user
  }

  /** REQUEST-ADVANCE */
  function advance(row, body) {
    if (body?.status === 'accepted') {
      check(body, ['status', 'eta_at', 'expected_version'], ['place', 'override_far'])
      mustBe(row, body.expected_version, 'waiting')
      const eta = futureEta(body.eta_at)
      const start = (r) => Date.parse(r.scheduled_at)
      const end = (r) => start(r) + r.duration_minutes * MINUTE
      const busy = db.requests.some(
        (r) =>
          r.ondal_id === row.ondal_id &&
          ['accepted', 'moving', 'arrived'].includes(r.status) &&
          start(r) < end(row) &&
          start(row) < end(r),
      )
      if (busy) {
        throw new MockError(409, 'VERSION_OR_TIME_CONFLICT', '같은 시간에 이미 맡은 요청이 있어요.')
      }
      row.eta_at = eta
    } else if (body?.status === 'moving') {
      check(body, ['status', 'expected_version'])
      mustBe(row, body.expected_version, 'accepted')
    } else if (body?.status === 'arrived') {
      check(body, ['status', 'place', 'override_far', 'expected_version'])
      mustBe(row, body.expected_version, 'moving')
      const { place } = body
      const { lat, lng } = row.meeting
      // 시연용 어림: 위도·경도 0.005도를 500m로 본다.
      const far = place && lat !== null && Math.hypot(place.lat - lat, place.lng - lng) > 0.005
      if (far && !body.override_far) {
        throw new MockError(409, 'FAR_FROM_MEETING', '만나는 곳에서 멀리 있어요.')
      }
      row.arrived_place = place
    } else {
      throw invalid('status를 확인해 주세요.')
    }
    move(row, body.status)
    return saved(row)
  }

  function register(body) {
    check(body, ['signup_ticket', 'role', 'consent', 'profile'])
    const ticket = db.tickets.get(body.signup_ticket)
    if (!ticket || ticket.role !== body.role) {
      throw new MockError(401, 'INVALID_SIGNUP_TICKET', '처음부터 다시 해 주세요.')
    }
    needConsent(body.consent, body.role === 'ondal')
    const { profile } = body
    let user
    if (body.role === 'ondal') {
      check(profile, [
        ...['name', 'birth_year', 'ondal_type', 'dong_codes', 'location', 'availability_slots'],
        ...['has_car', 'wheelchair_capable', 'photo_url', 'intro', 'skills', 'guardian_consent'],
      ])
      const { dong_codes, availability_slots, guardian_consent, ...rest } = profile
      if (profile.ondal_type === 'teenager' && !guardian_consent) {
        throw invalid('보호자 동의가 필요해요.')
      }
      user = newUser('ondal', profile.name, ticket.phone)
      const empty = { help_count: 0, rating_count: 0, rating_avg: 0, category_experience: {} }
      db.ondals.push(buildOndal({ ...rest, ...empty, id: user.profile_id, user_id: user.id }))
    } else if (body.role === 'guardian') {
      check(profile, ['name', 'senior_phone', 'relation'])
      const senior = joinedSenior(profile.senior_phone)
      user = newUser('guardian', profile.name, ticket.phone)
      const { relation } = profile
      db.connections.push(connection(senior.id, 'pending', { guardian_user_id: user.id, relation }))
    } else {
      throw new MockError(403, 'CENTER_SIGNUP_FORBIDDEN', 'Mock에 없는 가입이에요.')
    }
    db.tickets.delete(body.signup_ticket)
    return startSession(user)
  }

  // ── 로그인 없이 부르는 API: 처리(body, 경로 값) ───────────
  const open = {
    'GET /meta/demo': () => ({
      accounts: db.users.map(({ name, phone, role }) => ({ name, phone, role })),
      categories: [],
      poll_ms: 2000,
      dongs: DONGS,
    }),
    'POST /auth/code': (body) => {
      check(body, ['phone'])
      const challenge_id = randomUUID()
      db.challenges.set(challenge_id, body.phone)
      return { challenge_id, expires_in: 180, retry_after: 30, demo_code: '0000' }
    },
    'POST /auth/login': (body) => {
      check(body, ['role', 'phone', 'code', 'challenge_id'])
      verifyPhone(body)
      const user = db.users.find((u) => u.phone === body.phone)
      if (user && user.role !== body.role) {
        throw new MockError(409, 'ROLE_MISMATCH', '다른 역할로 가입한 번호예요.')
      }
      if (user) return startSession(user)
      const signup_ticket = randomUUID()
      db.tickets.set(signup_ticket, body)
      return { result: 'signup_required', signup_ticket, role: body.role, expires_in: 600 }
    },
    'POST /auth/register': register,
    'GET /share/:id': (body, token) => {
      const row = requestOf(db.share.get(token))
      if (!row) throw notFound()
      const ondal = ondalOf(row.ondal_id)
      const { category, scheduled_at, status, eta_at, times, condition } = row
      const ondal_display_name = ondal ? maskName(ondal.name) : null
      const badges = ondal ? ['시연 검증'] : []
      return { category, scheduled_at, status, eta_at, times, ondal_display_name, badges, condition }
    },
    'POST /visits': (body) => {
      const { applicant, senior: target, ...visit } = body ?? {}
      check(visit, ['scheduled_at', 'duration_minutes', 'extra_category', 'notes'])
      check(applicant, ['name', 'phone', 'relation'])
      check(target, ['name', 'phone', 'location'])
      if (target.phone && db.seniors.some((s) => s.contact_phone === target.phone)) {
        const text = '이미 신청했거나 가입한 번호예요.'
        throw new MockError(409, 'EXISTING_ACCOUNT_OR_DUPLICATE_VISIT', text)
      }
      const senior = buildSenior(randomUUID(), target.name, {
        contact_phone: target.phone,
        birth_year: null,
        location: target.location,
        signup_path: 'visit',
        consented_at: null,
      })
      db.seniors.push(senior)
      const row = addRequest(senior, {
        ...visit,
        requested_by: 'applicant',
        category: 'first_visit',
        meeting: target.location,
      })
      const manage_token = randomUUID()
      db.manage.set(manage_token, row.id)
      const expires_at = isoIn(7 * 24 * 60)
      return { request_id: row.id, manage_url: `/visit/${manage_token}`, manage_token, expires_at }
    },
    'GET /visits/:id': (body, token) => {
      const row = requestOf(db.manage.get(token))
      if (!row) throw notFound()
      return { request: toDetail(row, false), joined: seniorOf(row.senior_id).user_id !== null }
    },
    'GET /join/:id': (body, token) => {
      const row = requestOf(db.join.get(token))
      if (!row) throw notFound()
      const { name, user_id, contact_phone } = seniorOf(row.senior_id)
      return {
        senior_display_name: maskName(name),
        phone_hint: contact_phone ? `010-****-${contact_phone.slice(-4)}` : '',
        state: user_id ? 'joined' : row.status === 'arrived' ? 'ready' : 'closed',
      }
    },
    'POST /join/:id': (body, token) => {
      check(body, ['challenge_id', 'phone', 'code', 'name', 'birth_year', 'location', 'consent'])
      const row = requestOf(db.join.get(token))
      if (!row) throw new MockError(404, 'JOIN_TOKEN_INVALID', '쓸 수 없는 가입 링크예요.')
      const senior = seniorOf(row.senior_id)
      verifyPhone(body)
      needConsent(body.consent, false)
      const otherPhone = senior.contact_phone && senior.contact_phone !== body.phone
      if (senior.user_id || row.status !== 'arrived' || otherPhone) {
        throw new MockError(409, 'PHONE_OR_STATE_CONFLICT', '신청할 때 적은 번호와 달라요.')
      }
      const user = newUser('elder', body.name, body.phone, senior.id)
      Object.assign(senior, {
        user_id: user.id,
        name: body.name,
        birth_year: body.birth_year,
        contact_phone: body.phone,
        location: body.location,
        join_helper_id: row.ondal_id,
        consented_at: isoIn(0),
      })
      return startSession(user)
    },
  }

  // ── 로그인(또는 관리 토큰)이 필요한 API: 처리(who, body, 경로 값) ──
  const secured = {
    'GET /auth/me': (who) => who.user,
    'POST /auth/logout': (who) => ({ deleted: db.sessions.delete(who.token) }),

    // 어르신·가족
    'GET /seniors/:id': (who, body, id) => {
      if (!linked(who.user, id)) throw forbidden()
      return seniorOf(id)
    },
    'GET /seniors/:id/requests': (who, body, id) => {
      if (!linked(who.user, id)) throw forbidden()
      return db.requests.filter((r) => r.senior_id === id).map((r) => toDetail(r, false))
    },
    'GET /family/connections': (who) =>
      db.connections
        .filter((c) => c.guardian_user_id === who.user.id)
        .map((c) => {
          const senior = seniorOf(c.senior_id)
          return { ...c, senior: c.status === 'approved' ? senior : summary(senior) }
        }),
    'POST /family/connections': (who, body) => {
      check(body, ['senior_phone', 'relation'])
      if (who.user.role !== 'guardian') throw forbidden()
      const senior = joinedSenior(body.senior_phone)
      const exists = db.connections.some(
        (c) =>
          c.guardian_user_id === who.user.id &&
          c.senior_id === senior.id &&
          ['pending', 'approved'].includes(c.status),
      )
      if (exists) throw new MockError(409, 'CONNECTION_EXISTS', '이미 연결을 요청한 어르신이에요.')
      const change = { guardian_user_id: who.user.id, relation: body.relation }
      const made = connection(senior.id, 'pending', change)
      db.connections.push(made)
      return made
    },
    'PATCH /family/connections/:id': (who, body, id) => {
      check(body, ['action'])
      const found = db.connections.find((c) => c.id === id)
      if (!found) throw notFound()
      if (found.guardian_user_id !== who.user.id || body.action !== 'revoke') throw forbidden()
      found.status = 'revoked'
      return found
    },

    // 신청하는 쪽
    'POST /requests': (who, body) => {
      const { client_request_id, ...input } = body ?? {}
      check(input, [
        ...['senior_id', 'requested_by', 'draft_id', 'category', 'scheduled_at', 'meeting'],
        ...['duration_minutes', 'need_car', 'need_wheelchair', 'notes', 'extra_category'],
      ])
      if (!client_request_id) throw invalid('빠진 값: client_request_id')
      if (!linked(who.user, input.senior_id) || input.requested_by !== 'guardian') throw forbidden()
      const senior = seniorOf(input.senior_id)
      const row = addRequest(senior, { ...input, created_by_user_id: who.user.id })
      const token = randomUUID()
      db.share.set(token, row.id)
      return { request: toDetail(row, false), share_url: `/share/${token}` }
    },
    'GET /requests/:id/recommendations': (who, body, id) => {
      managed(who, id)
      return db.excluded.has(id) ? [] : [recommend(db.ondals[0])]
    },
    'POST /requests/:id/select': (who, body, id) => {
      check(body, ['ondal_id', 'source', 'expected_version'])
      const row = managed(who, id)
      mustBe(row, body.expected_version, 'waiting')
      if (row.ondal_id) throw conflict()
      const post = db.posts.find((p) => p.request_id === id && p.status === 'open')
      const applied = db.applications[post?.id]?.[body.ondal_id] === 'applied'
      if (body.source === 'recruitment' && !applied) {
        throw new MockError(400, 'CANDIDATE_INELIGIBLE', '지금은 고를 수 없는 온달이에요.')
      }
      if (post) post.status = 'closed'
      row.ondal_id = body.ondal_id
      row.selected_at = isoIn(0)
      return saved(row)
    },
    'POST /requests/:id/retry-matching': (who, body, id) => {
      check(body, ['expected_version'])
      const row = managed(who, id)
      mustBe(row, body.expected_version, 'waiting')
      return { status: saved(row), recommendations: [] }
    },
    'PATCH /requests/:id/cancel': (who, body, id) => {
      check(body, ['reason', 'expected_version'])
      const row = managed(who, id)
      mustBe(row, body.expected_version, 'waiting')
      move(row, 'canceled')
      row.cancel_reason = body.reason
      return saved(row)
    },
    'POST /requests/:id/no-show': (who, body, id) => {
      check(body, ['confirm', 'expected_version'])
      const row = managed(who, id)
      mustBe(row, body.expected_version, 'accepted', 'moving')
      if (Date.now() < Date.parse(row.eta_at) + 30 * MINUTE) {
        const text = '아직 30분이 지나지 않았어요.'
        throw new MockError(409, 'GRACE_NOT_ELAPSED_OR_STATE_CONFLICT', text)
      }
      move(row, 'canceled')
      row.cancel_reason = 'no_show'
      return { ...saved(row), can_create_new_request: true }
    },
    'POST /requests/:id/share-token': (who, body, id) => {
      // 관리 토큰으로는 만들 수 없다.
      if (!linked(who.user, requestOf(id)?.senior_id)) throw forbidden()
      const token = randomUUID()
      db.share.set(token, id)
      return { share_url: `/share/${token}`, expires_in: 604800 }
    },

    // 온달
    'GET /ondals/:id/requests': (who, body, id) => {
      self(who, id)
      return db.requests.filter((r) => r.ondal_id === id).map((r) => toDetail(r, true))
    },
    'GET /ondals/:id/profile': (who, body, id) => ondalOf(self(who, id)),
    'PATCH /ondals/:id/availability': (who, body, id) => {
      check(body, ['active', 'dong_codes', 'slots', 'has_car', 'wheelchair_capable'])
      const ondal = ondalOf(self(who, id))
      const { active, has_car, wheelchair_capable, slots } = body
      Object.assign(ondal, { active, has_car, wheelchair_capable })
      return { ondal, slots, conflicts: [] }
    },
    'PATCH /requests/:id/status': (who, body, id) => advance(assigned(who, id), body),
    'POST /requests/:id/reject': (who, body, id) => {
      check(body, ['reason', 'expected_version'])
      const timeout = body.reason === 'timeout'
      const row = timeout ? managed(who, id) : assigned(who, id)
      mustBe(row, body.expected_version, 'waiting')
      if (timeout && Date.now() < Date.parse(row.selected_at) + 10 * MINUTE) {
        throw conflict('아직 10분이 지나지 않았어요.')
      }
      const excluded_ondal_ids = [row.ondal_id]
      db.excluded.add(id)
      row.ondal_id = null
      row.selected_at = null
      return { ...saved(row), excluded_ondal_ids }
    },
    'PATCH /requests/:id/eta': (who, body, id) => {
      check(body, ['eta_at', 'expected_version'])
      const row = assigned(who, id)
      mustBe(row, body.expected_version, 'accepted', 'moving')
      row.eta_at = futureEta(body.eta_at)
      return saved(row)
    },
    'PATCH /requests/:id/checkout': (who, body, id) => {
      check(body, ['condition', 'expected_version'], ['memo'])
      const row = assigned(who, id)
      mustBe(row, body.expected_version, 'arrived')
      if (!['normal', 'caution', 'danger'].includes(body.condition)) {
        throw new MockError(400, 'CONDITION_REQUIRED', '어르신 상태를 골라 주세요.')
      }
      move(row, 'done')
      row.condition = body.condition
      row.memo = body.memo ?? ''
      row.version += 1
      return { request: toDetail(row, true), activity_minutes: 1 }
    },

    // 평가·차단
    'POST /requests/:id/reviews': (who, body, id) => {
      check(body, ['direction', 'stars', 'skipped', 'tags', 'never_again'])
      const { direction, stars, skipped, never_again } = body
      const row = assigned(who, id)
      if (row.status !== 'done' || direction !== 'ondal_to_elder') throw conflict()
      if ((stars === null) !== skipped) throw invalid('별점을 확인해 주세요.')
      if (db.reviews.some((r) => r.request_id === id)) throw conflict('이미 평가했어요.')
      db.reviews.push({ request_id: id, ...body })
      if (never_again) {
        db.blocks.push({
          id: randomUUID(),
          owner: who.user.id,
          target_type: 'elder',
          target_id: row.senior_id,
          display_name: maskName(seniorOf(row.senior_id).name),
        })
      }
      return { review: { direction, stars, skipped }, ondal_index: 80 }
    },
    'GET /blocks': (who) =>
      db.blocks.filter((b) => b.owner === who.user.id).map(({ owner, ...block }) => block),
    'DELETE /blocks/:id': (who, body, id) => {
      const index = db.blocks.findIndex((b) => b.id === id && b.owner === who.user.id)
      if (index < 0) throw notFound()
      db.blocks.splice(index, 1)
      return { deleted: true }
    },

    // 역공고
    'POST /requests/:id/recruitment': (who, body, id) => {
      check(body, ['expected_version'])
      const row = managed(who, id)
      mustBe(row, body.expected_version, 'waiting')
      if (row.ondal_id || db.posts.some((p) => p.request_id === id && p.status === 'open')) {
        throw conflict('이미 모집하고 있어요.')
      }
      const { category, scheduled_at, duration_minutes, need_car, need_wheelchair } = row
      const post = {
        id: randomUUID(),
        request_id: id,
        status: 'open',
        category,
        scheduled_at,
        duration_minutes,
        dong_code: row.meeting.dong_code,
        distance_km: 0.5,
        need_car,
        need_wheelchair,
        application_count: 0,
      }
      db.posts.push(post)
      db.applications[post.id] = {}
      return post
    },
    'GET /ondals/:id/recruitments': (who, body, id) => {
      self(who, id)
      return db.posts.filter((p) => p.status === 'open')
    },
    'POST /recruitments/:id/applications': (who, body, id) => {
      check(body, ['action'])
      if (who.user?.role !== 'ondal') throw forbidden()
      const post = db.posts.find((p) => p.id === id)
      if (!post) throw notFound()
      if (post.status !== 'open') throw conflict('모집이 끝났어요.')
      const ondal_id = who.user.profile_id
      const status = body.action === 'apply' ? 'applied' : 'withdrawn'
      db.applications[id][ondal_id] = status
      const all = Object.values(db.applications[id])
      post.application_count = all.filter((a) => a === 'applied').length
      return { recruitment_id: id, ondal_id, status }
    },
    'GET /recruitments/:id/applications': (who, body, id) => {
      const post = db.posts.find((p) => p.id === id)
      if (!post) throw notFound()
      managed(who, post.request_id)
      return Object.entries(db.applications[id])
        .filter(([, status]) => status === 'applied')
        .map(([ondalId, application_status]) => ({
          ...recommend(ondalOf(ondalId)),
          application_status,
        }))
    },

    // 현장 가입
    'POST /visits/:id/join-token': (who, body, id) => {
      const row = assigned(who, id)
      if (row.status !== 'arrived') throw conflict('도착한 뒤에 만들 수 있어요.')
      for (const [token, target] of db.join) if (target === id) db.join.delete(token)
      const token = randomUUID()
      db.join.set(token, id)
      return { join_url: `/join/${token}`, expires_in: 1800 }
    },
  }

  // ── HTTP ──────────────────────────────────────────────────
  const compile = (table) =>
    Object.entries(table).map(([route, run]) => {
      const [method, path] = route.split(' ')
      return { method, run, pattern: new RegExp(`^/api${path.replace(':id', '([^/]+)')}$`) }
    })
  const openRoutes = compile(open)
  const securedRoutes = compile(secured)

  function handle(req, pathname, body) {
    const find = (routes) =>
      routes.find((r) => r.method === req.method && r.pattern.test(pathname))
    const idOf = (route) => decodeURIComponent(pathname.match(route.pattern)[1] ?? '')

    const free = find(openRoutes)
    if (free) return free.run(body, idOf(free))

    const token = req.headers.authorization?.replace(/^Bearer /, '')
    const visit = req.headers['x-visit-token']
    if (token && visit) throw invalid('토큰은 하나만 보내야 해요.')
    const who = { token, visit, user: db.sessions.get(token) }
    const route = find(securedRoutes)
    if (!route) throw new MockError(404, 'NOT_FOUND', 'Mock에 없는 API예요.')
    if (!who.user && !db.manage.has(visit)) {
      throw new MockError(401, 'UNAUTHENTICATED', '다시 로그인해 주세요.')
    }
    return route.run(who, body, idOf(route))
  }

  const server = createServer(async (req, res) => {
    let status = 200
    let payload
    try {
      let text = ''
      for await (const chunk of req) text += chunk
      const { pathname } = new URL(req.url, 'http://mock')
      payload = { data: handle(req, pathname, text ? JSON.parse(text) : null) }
    } catch (cause) {
      const known = cause instanceof MockError
      if (!known) console.error('[MOCK]', cause)
      status = known ? cause.status : 500
      const code = known ? cause.code : 'INTERNAL_ERROR'
      const message = known ? cause.message : 'Mock 서버 오류예요.'
      payload = { error: { code, message, details: null } }
    }
    payload.meta = { request_id: randomUUID(), server_time: isoIn(0) }
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(payload))
  })
  return { server, db }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createMockServer().server.listen(8000, '127.0.0.1', () => {
    console.log('[MOCK] 온달 Mock 서버: http://127.0.0.1:8000 (실제 백엔드 아님)')
  })
}
