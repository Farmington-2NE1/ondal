/**
 * [MOCK] 실제 백엔드가 아니다. 앱 코드에서 import하지 않는다. 데이터는 메모리에만 있다.
 *
 * 어르신 화면(A)을 확인하기 위한 서버다. B의 온달 Mock(pages/ondal/mock)을 그대로 불러다 쓰고
 * (그 파일은 고치지 않는다), 그 Mock에 없는 것만 덧붙인다.
 *   - 어르신 계정 1개와 막 도착한 요청 1건
 *   - 어르신이 읽는 API: 정보, 진행 중 요청, 요청 상세·상태
 *   - REQUEST-REVIEW elder_to_ondal (명세 형식. 온달 지수는 계산하지 않고 그대로 돌려준다)
 *   - POST /api/_mock/finish: 명세에 없는, 시연용으로 요청을 바로 끝내는 경로
 *
 *   node src/pages/elder/mock/server.mjs   (frontend 폴더, 127.0.0.1:8000. 실제 백엔드는 꺼 둔다)
 *   npm run dev                            (다른 터미널. 어르신 01000000301, 인증번호 0000)
 */
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { createMockServer } from '../../ondal/mock/server.mjs'
import {
  buildRequest,
  buildSenior,
  isoIn,
  ONDAL_ID,
  requestId,
  seniorId,
  toCard,
} from '../../ondal/mock/data.mjs'

const ELDER_PHONE = '01000000301'
const ACTIVE = ['waiting', 'accepted', 'moving', 'arrived']

class MockError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}
const forbidden = () => new MockError(403, 'FORBIDDEN', '볼 수 있는 권한이 없어요.')
const notFound = () => new MockError(404, 'NOT_FOUND', '찾을 수 없어요.')
const invalid = (message) => new MockError(400, 'VALIDATION_ERROR', message)

export function createElderMockServer() {
  const inner = createMockServer()
  const { db } = inner
  const innerHandler = inner.server.listeners('request')[0]

  // ── 어르신 시연 데이터 ────────────────────────────────────
  const userId = randomUUID()
  const senior = buildSenior(seniorId(9), '샘플어르신09(MOCK)', { user_id: userId })
  db.seniors.push(senior)
  db.users.push({
    id: userId,
    role: 'elder',
    profile_id: senior.id,
    name: senior.name,
    phone: ELDER_PHONE,
    consent_required: false,
  })
  db.requests.unshift(
    buildRequest(requestId(9), senior, -30, {
      status: 'arrived',
      ondal_id: ONDAL_ID,
      version: 4,
      selected_at: isoIn(-50),
      eta_at: isoIn(-25),
      times: { waiting: isoIn(-60), accepted: isoIn(-45), moving: isoIn(-30), arrived: isoIn(-20) },
    }),
  )
  /** 어르신이 한 평가. B Mock의 db.reviews는 방향을 가리지 않아 따로 둔다. */
  const elderReviews = []

  const seniorOf = (id) => db.seniors.find((s) => s.id === id)
  const ondalOf = (id) => db.ondals.find((o) => o.id === id)
  const toDetail = (row) => ({
    ...row,
    senior: seniorOf(row.senior_id),
    ondal: row.ondal_id ? toCard(ondalOf(row.ondal_id)) : null,
  })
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

  /** 내 요청만 */
  function mine(user, id) {
    const row = db.requests.find((r) => r.id === id)
    if (!row) throw notFound()
    if (row.senior_id !== user.profile_id) throw forbidden()
    return row
  }

  /** 어르신 로그인으로 온 요청만 처리한다. 처리했으면 { data }, 아니면 null(= B Mock에 맡긴다). */
  function elderRoute(method, pathname, user, body) {
    if (user?.role !== 'elder') return null
    const ownSenior = (raw) => {
      if (decodeURIComponent(raw) !== user.profile_id) throw forbidden()
    }

    let m = pathname.match(/^\/api\/seniors\/([^/]+)$/)
    if (m && method === 'GET') {
      ownSenior(m[1])
      return { data: senior }
    }
    m = pathname.match(/^\/api\/seniors\/([^/]+)\/active-request$/)
    if (m && method === 'GET') {
      ownSenior(m[1])
      const row = db.requests.find((r) => r.senior_id === user.profile_id && ACTIVE.includes(r.status))
      return { data: row ? toDetail(row) : null }
    }
    m = pathname.match(/^\/api\/seniors\/([^/]+)\/requests$/)
    if (m && method === 'GET') {
      ownSenior(m[1])
      return { data: db.requests.filter((r) => r.senior_id === user.profile_id).map(toDetail) }
    }
    m = pathname.match(/^\/api\/requests\/([^/]+)$/)
    if (m && method === 'GET') return { data: toDetail(mine(user, decodeURIComponent(m[1]))) }
    m = pathname.match(/^\/api\/requests\/([^/]+)\/status$/)
    if (m && method === 'GET') return { data: toStatus(mine(user, decodeURIComponent(m[1]))) }
    m = pathname.match(/^\/api\/requests\/([^/]+)\/reviews$/)
    if (m && method === 'POST') return review(user, decodeURIComponent(m[1]), body)
    return null
  }

  /** REQUEST-REVIEW. 어르신은 elder_to_ondal만, 끝난 요청에 한 번만 보낼 수 있다. */
  function review(user, id, body) {
    const row = mine(user, id)
    const keys = ['direction', 'stars', 'skipped', 'tags', 'never_again']
    const sent = Object.keys(body ?? {})
    if (sent.some((key) => !keys.includes(key)) || keys.some((key) => !sent.includes(key))) {
      throw invalid('요청 값을 확인해 주세요.')
    }
    const { direction, stars, skipped, tags } = body
    if (direction !== 'elder_to_ondal') throw forbidden()
    if (row.status !== 'done') throw new MockError(409, 'STATE_CONFLICT', '아직 끝나지 않은 도움이에요.')
    const starsOk = skipped ? stars === null : Number.isInteger(stars) && stars >= 1 && stars <= 5
    if (!starsOk || !Array.isArray(tags)) throw invalid('별점을 확인해 주세요.')
    if (elderReviews.some((r) => r.request_id === id)) {
      throw new MockError(409, 'STATE_CONFLICT', '이미 평가했어요.')
    }
    elderReviews.push({ request_id: id, ...body })
    return { data: { review: { direction, stars, skipped }, ondal_index: ondalOf(row.ondal_id).ondal_index } }
  }

  /** 시연용: 진행 중인 요청을 바로 끝낸다. 명세에 없는 Mock 전용 경로다. */
  function finish(body) {
    const row = db.requests.find((r) => r.id === body?.request_id)
    if (!row || !ACTIVE.includes(row.status)) throw notFound()
    row.status = 'done'
    row.times = { ...row.times, done: isoIn(0) }
    row.condition = 'normal'
    row.version += 1
    return { data: toStatus(row) }
  }

  function reply(res, status, payload) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ...payload, meta: { request_id: randomUUID(), server_time: isoIn(0) } }))
  }

  const server = createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const raw = Buffer.concat(chunks)
    const { pathname } = new URL(req.url, 'http://mock')
    let result = null
    try {
      const body = raw.length ? JSON.parse(raw.toString('utf8')) : null
      if (req.method === 'POST' && pathname === '/api/_mock/finish') result = finish(body)
      else {
        const token = req.headers.authorization?.replace(/^Bearer /, '')
        result = elderRoute(req.method, pathname, db.sessions.get(token), body)
      }
    } catch (cause) {
      const known = cause instanceof MockError
      if (!known && !(cause instanceof SyntaxError)) console.error('[MOCK]', cause)
      const error = known
        ? { code: cause.code, message: cause.message, details: null }
        : { code: 'VALIDATION_ERROR', message: '요청 값을 확인해 주세요.', details: null }
      return reply(res, known ? cause.status : 400, { error })
    }
    if (result) return reply(res, 200, { data: result.data })
    // 어르신 전용이 아니면 B의 Mock이 답한다. 이미 읽은 본문을 다시 흘려 준다.
    const replay = Object.assign(Readable.from(raw.length ? [raw] : []), {
      method: req.method,
      url: req.url,
      headers: req.headers,
    })
    innerHandler(replay, res)
  })
  return { server, db }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createElderMockServer().server.listen(8000, '127.0.0.1', () => {
    console.log('[MOCK] 어르신 Mock 서버: http://127.0.0.1:8000 (실제 백엔드 아님)')
    console.log(`[MOCK] 어르신 ${ELDER_PHONE}, 온달 01000000101, 인증번호 0000`)
  })
}
