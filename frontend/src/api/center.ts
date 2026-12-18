import { splitAddress } from '../lib/address'
import { isPhone } from '../lib/phone'
import { readDb, updateDb } from '../mocks/db'
import kosis from '../mocks/kosisElderlySingle.json'
import sampleRequests from '../mocks/requests.json'
import requestStats from '../mocks/requestStats.json'
import {
  CATEGORIES,
  ROLE_LABEL,
  type Category,
  type Contact,
  type DongStat,
  type Elder,
  type Metrics,
} from '../types'
import { resolveAddress } from './address'
import { mockResponse } from './mockResponse'

// GET /centers/:id/elders : 이 주민센터가 대리 등록한 어르신 (최근 순)
export async function listRegisteredElders(centerId: string): Promise<Elder[]> {
  return mockResponse(readDb().elders.filter((e) => e.registeredBy === centerId))
}

export interface RegisterInput {
  name: string
  birthYear: number
  dong: string
  addressDetail: string
  /** 휴대폰이 없으면 빈 글 */
  phone: string
  emergency: Contact | null
}

export interface RegisterResult {
  elder: Elder
  /** 가족에게 연결 링크를 보냈는지. 온달처럼 다른 역할로 가입된 번호에는 보내지 않는다. */
  linkSent: boolean
}

/** 이미 등록된 어르신 */
export class DuplicateError extends Error {}

function checkPhones({ phone, emergency }: RegisterInput) {
  if (phone && !isPhone(phone)) throw new Error('어르신 휴대폰 번호 11자리를 확인해 주세요.')
  if (emergency && !isPhone(emergency.phone)) {
    throw new Error('가족 휴대폰 번호 11자리를 확인해 주세요.')
  }
  if (!phone && !emergency) {
    throw new Error('어르신 휴대폰이 없으면 가족·비상연락처가 꼭 필요해요.')
  }
  if (phone && phone === emergency?.phone) {
    throw new Error('어르신과 가족의 휴대폰 번호가 같아요.')
  }
}

// POST /centers/:id/elders : 대리 등록
// 모의에서는 가족이 연결 링크를 이미 누른 것으로 보고 보호자 계정까지 만들어 둔다.
export async function registerElder(
  centerId: string,
  input: RegisterInput,
): Promise<RegisterResult> {
  checkPhones(input)
  const { name, birthYear, dong, phone, emergency } = input
  const place = resolveAddress(dong, input.addressDetail)

  const key = Math.random().toString(36).slice(2)
  const elder: Elder = {
    id: `e-${key}`,
    name,
    role: 'elder',
    phone,
    birthYear,
    ...place,
    emergency,
    registeredBy: centerId,
    joinHelperId: null,
    consent: null,
  }
  let linkSent = false

  updateDb((db) => {
    const registered = db.elders.some(
      (e) =>
        (phone && e.phone === phone) ||
        (e.name === name && e.birthYear === birthYear && e.address.startsWith(`${dong} `)),
    )
    if (registered) {
      throw new DuplicateError('이미 등록된 어르신이에요. 기존 계정을 그대로 쓰시면 돼요.')
    }
    const owner = [...db.ondals, ...db.guardians, ...db.centers].find(
      (user) => phone && user.phone === phone,
    )
    if (owner) throw new Error(`${ROLE_LABEL[owner.role]} 계정으로 가입된 휴대폰 번호예요.`)

    db.elders.unshift(elder)
    if (!emergency) return

    const guardian = db.guardians.find((g) => g.phone === emergency.phone)
    if (guardian) {
      guardian.elderIds.push(elder.id)
    } else {
      const others = [...db.elders, ...db.ondals, ...db.centers]
      if (others.some((user) => user.phone === emergency.phone)) return
      db.guardians.push({
        id: `g-${key}`,
        name: emergency.name,
        role: 'guardian',
        phone: emergency.phone,
        elderIds: [elder.id],
      })
    }
    linkSent = true
  })
  return mockResponse({ elder, linkSent })
}

/** 전체 평균의 몇 배부터 먼저 살필 동네로 볼지 */
const UNDERSERVED_RATIO = 1.5

// GET /dong-stats : 고령 1인가구에 비해 요청이 적은 동네부터
// 가구 수는 KOSIS JSON(DT가 값)에서, 요청 수는 지난 집계에 지금 들어온 요청을 더해 구한다.
export async function listDongStats(): Promise<{ year: string; stats: DongStat[] }> {
  const { requests, elders } = readDb()
  const dongOf = new Map(elders.map((e) => [e.id, splitAddress(e.address).dong]))

  const rows = kosis.map(({ C1_NM: dong, DT }) => {
    const past: Partial<Record<Category, number>> =
      requestStats.find((stat) => stat.dong === dong)?.counts ?? {}
    const current = requests.filter(
      (r) => r.status !== 'canceled' && dongOf.get(r.elderId) === dong,
    )
    const categories = CATEGORIES.map((category) => ({
      category,
      count: (past[category] ?? 0) + current.filter((r) => r.category === category).length,
    }))
      .filter(({ count }) => count > 0)
      .sort((a, b) => b.count - a.count)
    return { dong, households: Number(DT), requests: sum(categories.map((c) => c.count)), categories }
  })

  const overall = sum(rows.map((r) => r.households)) / Math.max(1, sum(rows.map((r) => r.requests)))
  const stats = rows.map((row) => {
    const householdsPerRequest = row.requests ? row.households / row.requests : null
    return {
      ...row,
      householdsPerRequest,
      underserved: (householdsPerRequest ?? Infinity) >= overall * UNDERSERVED_RATIO,
    }
  })
  const rank = (stat: DongStat) => stat.householdsPerRequest ?? Number.MAX_VALUE
  return mockResponse({ year: kosis[0].PRD_DE, stats: stats.sort((a, b) => rank(b) - rank(a)) })
}

function average(durations: number[]): Metrics['draft'] {
  const count = durations.length
  return { averageMs: count ? sum(durations) / count : null, count }
}

const elapsed = (from: string, to: string) => Date.parse(to) - Date.parse(from)

// GET /metrics : 성과지표. 미리 넣어 둔 예시 요청은 실제로 잰 값이 아니라서 뺀다.
export async function getMetrics(): Promise<Metrics> {
  const requests = readDb().requests.filter((r) => !sampleRequests.some(({ id }) => id === r.id))
  const done = requests.filter((r) => r.status === 'done').length
  const canceled = requests.filter((r) => r.status === 'canceled').length
  return mockResponse({
    draft: average(
      requests.flatMap(({ draftTimes }) =>
        draftTimes?.recordingStartedAt
          ? [elapsed(draftTimes.recordingStartedAt, draftTimes.draftedAt)]
          : [],
      ),
    ),
    accept: average(
      requests.flatMap(({ times, createdAt }) =>
        times.accepted ? [elapsed(createdAt, times.accepted)] : [],
      ),
    ),
    done,
    canceled,
    ongoing: requests.length - done - canceled,
  })
}

function sum(numbers: number[]): number {
  return numbers.reduce((total, n) => total + n, 0)
}
