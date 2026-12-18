import { isPhone } from '../lib/phone'
import { buildRequest, randomId } from '../mocks/buildRequest'
import { readDb, updateDb, type Db } from '../mocks/db'
import type { Category, Contact, Elder, HelpRequest, RequestDetail, User } from '../types'
import { resolveAddress } from './address'
import { AccountError, checkCode } from './auth'
import { mockResponse } from './mockResponse'
import { emptyDraft, toDetail } from './requests'

// 첫 방문 도움. 모두 로그인 없이 부르고, 링크의 토큰으로 확인한다.

export interface VisitInput {
  applicant: Contact
  elderName: string
  /** 휴대폰이 없으면 빈 글 */
  elderPhone: string
  dong: string
  addressDetail: string
  /** 비어 있으면 되도록 빨리 */
  when: string
  extraCategory: Category | null
  note: string
}

/** 온달이 늦어 다시 만든 요청은 manageToken이 같다. 최근 요청이 앞에 있어 새 요청을 찾는다. */
function findVisit(db: Db, key: 'manageToken' | 'joinToken', token: string): HelpRequest {
  const request = db.requests.find((r) => r.visit?.[key] === token)
  if (!request) throw new Error('볼 수 없는 링크예요.')
  return request
}

/** 전에 첫 방문을 신청했다가 취소한 어르신이면 그 정보를 다시 쓴다. */
function findReusable(db: Db, phone: string): Elder | undefined {
  const elder = db.elders.find((e) => phone && e.phone === phone)
  if (!elder || elder.consent || elder.registeredBy) return undefined
  const open = db.requests.some(
    (r) => r.elderId === elder.id && r.status !== 'done' && r.status !== 'canceled',
  )
  return open ? undefined : elder
}

// POST /visits : 신청하고, 진행 상황을 볼 토큰을 받는다
export async function applyVisit(input: VisitInput): Promise<string> {
  const { applicant, elderPhone: phone } = input
  if (!isPhone(applicant.phone)) throw new Error('신청하는 분 휴대폰 번호 11자리를 확인해 주세요.')
  if (phone && !isPhone(phone)) throw new Error('어르신 휴대폰 번호 11자리를 확인해 주세요.')
  if (phone === applicant.phone) {
    throw new Error('어르신 번호와 신청하는 분 번호가 같아요. 어르신 휴대폰이 없으면 비워 두세요.')
  }
  const place = resolveAddress(input.dong, input.addressDetail)
  const manageToken = randomId()

  updateDb((db) => {
    const info = { ...place, name: input.elderName, phone, emergency: applicant }
    let elder = findReusable(db, phone)
    if (elder) {
      Object.assign(elder, info)
    } else {
      const users = [...db.elders, ...db.ondals, ...db.guardians, ...db.centers]
      // 누구의 번호인지는 로그인하지 않은 사람에게 알리지 않는다.
      if (phone && users.some((user) => user.phone === phone)) {
        throw new Error(
          '이 어르신 번호로는 첫 방문을 신청할 수 없어요. 이미 온달을 쓰고 계시면 로그인해서 요청해 주세요.',
        )
      }
      elder = {
        ...info,
        id: `e-${randomId()}`,
        role: 'elder',
        birthYear: null,
        registeredBy: null,
        joinHelperId: null,
        consent: null,
      }
      db.elders.push(elder)
    }
    const draft = emptyDraft(elder, 'firstVisit')
    draft.extraCategory = input.extraCategory
    draft.needsCar = input.extraCategory === 'ride'
    draft.note = input.note
    if (input.when) draft.when = input.when
    db.requests.unshift(
      buildRequest(elder.id, 'applicant', draft, {
        visit: { applicant, manageToken, joinToken: randomId() },
      }),
    )
  })
  return mockResponse(manageToken)
}

export interface VisitStatus {
  request: RequestDetail
  joined: boolean
}

// GET /visits/:manageToken
export async function getVisit(manageToken: string): Promise<VisitStatus> {
  const db = readDb()
  const request = toDetail(db, findVisit(db, 'manageToken', manageToken))
  return mockResponse({ request, joined: request.elder.consent !== null })
}

export interface JoinInfo {
  elderName: string
  phone: string
  /** 온달이 도착해 있어야 가입할 수 있다 */
  state: 'early' | 'ready' | 'joined' | 'closed'
}

function joinState(request: HelpRequest, elder: Elder): JoinInfo['state'] {
  if (elder.consent) return 'joined'
  if (request.status === 'arrived') return 'ready'
  return request.status === 'done' || request.status === 'canceled' ? 'closed' : 'early'
}

// GET /joins/:joinToken
export async function getJoinInfo(joinToken: string): Promise<JoinInfo> {
  const db = readDb()
  const { elder, ...request } = toDetail(db, findVisit(db, 'joinToken', joinToken))
  return mockResponse({
    elderName: elder.name,
    phone: elder.phone,
    state: joinState(request, elder),
  })
}

// POST /joins/:joinToken : 어르신이 직접 번호를 인증한다. 정보 확인과 동의는 그다음 화면에서 받는다.
export async function joinByVisit(joinToken: string, phone: string, code: string): Promise<User> {
  checkCode(code)
  let user: User | undefined
  updateDb((db) => {
    const request = findVisit(db, 'joinToken', joinToken)
    const elder = db.elders.find((e) => e.id === request.elderId)!
    if (joinState(request, elder) !== 'ready') throw new AccountError('지금은 쓸 수 없는 링크예요.')
    const others = [...db.elders, ...db.ondals, ...db.guardians, ...db.centers]
    if (others.some((other) => other.id !== elder.id && other.phone === phone)) {
      throw new AccountError('이미 가입된 번호예요. 처음 화면에서 로그인해 주세요.')
    }
    elder.phone = phone
    elder.joinHelperId = request.ondalId
    user = { id: elder.id, name: elder.name, role: 'elder', phone }
  })
  return mockResponse(user!)
}
