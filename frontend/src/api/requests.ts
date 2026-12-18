import { distanceKm } from '../lib/distance'
import { homeLabel, maskName } from '../lib/format'
import { isLate } from '../lib/late'
import { buildRequest, randomId } from '../mocks/buildRequest'
import { readDb, updateDb, type Db } from '../mocks/db'
import { parseTranscript } from '../mocks/parseTranscript'
import { recommend } from '../mocks/recommend'
import type {
  CancelInfo,
  CancelReason,
  Category,
  Condition,
  DraftTimes,
  Elder,
  HelpRequest,
  Place,
  Recommendation,
  RequestDetail,
  RequestDraft,
  Requester,
  SharedRequest,
  Side,
  Status,
} from '../types'
import { ApiError, VERSION_CONFLICT_MESSAGE } from './errors'
import { mockResponse } from './mockResponse'

// 실제 API가 생기면 함수 이름과 반환 타입은 두고 본문만 fetch로 바꾼다.
// 이 파일의 상태 검사(version, 미래 ETA, 500m)는 서버가 할 일을 mock이 흉내 낸 것이다.

/** 도착 확인 거리. 이보다 멀면 서버가 409 FAR_FROM_MEETING으로 되묻는다. */
const NEAR_KM = 0.5

const now = () => new Date().toISOString()

function findById<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find((candidate) => candidate.id === id)
  if (!item) throw new Error('정보를 찾을 수 없어요.')
  return item
}

export function toDetail(db: Db, request: HelpRequest): RequestDetail {
  return {
    ...request,
    elder: findById(db.elders, request.elderId),
    ondal: db.ondals.find((o) => o.id === request.ondalId) ?? null,
  }
}

const isBlocked = (db: Db, elderId: string, ondalId: string) =>
  db.blocks.some((b) => b.elderId === elderId && b.ondalId === ondalId)

function setStatus(request: HelpRequest, from: Status, to: Status) {
  if (request.status !== from) throw new Error('이미 상태가 바뀐 요청이에요.')
  request.status = to
  request.times[to] = now()
  request.version += 1
}

/** 화면이 본 version과 다르면 그 사이 요청이 바뀐 것이다. */
function checkVersion(request: HelpRequest, version: number) {
  if (request.version !== version) {
    throw new ApiError(409, 'VERSION_CONFLICT', VERSION_CONFLICT_MESSAGE)
  }
}

function checkFutureEta(etaAt: string) {
  if (!(Date.parse(etaAt) > Date.now())) {
    throw new ApiError(400, 'INVALID_ETA', '도착 예정 시간은 지금보다 뒤여야 해요.')
  }
}

/** 온달 쪽 노쇼 한 번에 온달 지수를 얼마나 내릴지. 추천 순위는 지수를 따라 내려간다. */
const NO_SHOW_PENALTY = 3

/** 수락한 온달 때문에 만나지 못했는지. 연락 안 됨은 연락이 안 된 쪽의 노쇼로 본다. */
function isOndalNoShow({ times, cancel }: HelpRequest): boolean {
  if (!cancel || !times.accepted || times.arrived) return false
  return cancel.by === 'ondal'
    ? cancel.reason !== 'noContact'
    : cancel.reason === 'late' || cancel.reason === 'noContact'
}

function cancel(
  db: Db,
  request: HelpRequest,
  by: CancelInfo['by'],
  reason: CancelReason | null,
) {
  setStatus(request, request.status, 'canceled')
  request.cancel = { by, reason, seenBy: by === 'elder' || by === 'ondal' ? [by] : [] }
  if (request.ondalId && isOndalNoShow(request)) {
    const ondal = findById(db.ondals, request.ondalId)
    ondal.ondalIndex = Math.max(0, ondal.ondalIndex - NO_SHOW_PENALTY)
  }
}

const isBeforeArrival = ({ status }: HelpRequest) => status === 'accepted' || status === 'moving'

function checkAssigned(request: HelpRequest, ondalId: string) {
  if (request.ondalId !== ondalId) throw new Error('다른 온달에게 넘어간 요청이에요.')
}

/** 지정된 온달이 요청의 상태를 한 단계 앞으로 옮긴다. */
async function advance(
  id: string,
  ondalId: string,
  from: Status,
  to: Status,
  version: number,
  change?: (request: HelpRequest, db: Db) => void,
): Promise<void> {
  updateDb((db) => {
    const request = findById(db.requests, id)
    checkAssigned(request, ondalId)
    checkVersion(request, version)
    setStatus(request, from, to)
    change?.(request, db)
  })
  return mockResponse(undefined)
}

/** 온달 지정을 풀고 다음 추천에서 뺀다. */
function release(request: HelpRequest) {
  if (request.status !== 'waiting') throw new Error('이미 수락된 요청이에요.')
  if (request.ondalId) request.declinedOndalIds.push(request.ondalId)
  request.ondalId = null
  request.assignedAt = null
  request.version += 1
}

// ---------- 요청서 만들기 ----------

export interface DraftResult {
  /** 종류를 알아듣지 못했으면 null */
  draft: RequestDraft | null
  /** 말씀에 시간이 없어서 되물어야 하는지 */
  askWhen: boolean
  draftTimes: DraftTimes
}

export function emptyDraft(elder: Elder, category: Category): RequestDraft {
  return {
    category,
    when: '되도록 빨리',
    where: homeLabel(elder),
    atHome: true,
    needsCar: category === 'ride',
    note: '',
    extraCategory: null,
  }
}

/** 응답이 화면에 닿는 때를 요청서 생성 시각으로 남긴다. */
async function finishDraft(
  draft: RequestDraft | null,
  askWhen: boolean,
  recordingStartedAt: string | null,
): Promise<DraftResult> {
  const result = await mockResponse({ draft, askWhen })
  return { ...result, draftTimes: { recordingStartedAt, draftedAt: now() } }
}

// POST /request-drafts : 말씀을 AI 요청서로 정리한다
export async function draftFromSpeech(
  elderId: string,
  transcript: string,
  recordingStartedAt: string,
): Promise<DraftResult> {
  const { category, when, place, needsCar } = parseTranscript(transcript)
  await mockResponse(undefined)
  if (!category) return finishDraft(null, false, recordingStartedAt)
  const draft = emptyDraft(findById(readDb().elders, elderId), category)
  draft.note = transcript
  draft.needsCar ||= needsCar
  if (when) draft.when = when
  if (place) {
    draft.where = place
    draft.atHome = false
  }
  return finishDraft(draft, !when, recordingStartedAt)
}

// POST /request-drafts : 고른 카테고리로 요청서를 만든다
export async function draftFromCategory(elderId: string, category: Category): Promise<DraftResult> {
  const draft = emptyDraft(findById(readDb().elders, elderId), category)
  return finishDraft({ ...draft, when: '오늘' }, true, null)
}

// ---------- 어르신과 보호자 ----------

// GET /elders/:id/requests (최근 순)
export async function listElderRequests(elderId: string): Promise<RequestDetail[]> {
  const db = readDb()
  return mockResponse(db.requests.filter((r) => r.elderId === elderId).map((r) => toDetail(db, r)))
}

// POST /requests
export async function createRequest(
  elderId: string,
  requestedBy: Requester,
  draft: RequestDraft,
  draftTimes: DraftTimes | null = null,
): Promise<void> {
  updateDb((db) => {
    const active = db.requests.some(
      (r) => r.elderId === elderId && r.status !== 'done' && r.status !== 'canceled',
    )
    if (active) throw new Error('이미 진행 중인 요청이 있어요.')
    db.requests.unshift(buildRequest(elderId, requestedBy, draft, { draftTimes }))
  })
  return mockResponse(undefined)
}

// GET /requests/:id/recommendations : 최대 3명
export async function listRecommendations(id: string): Promise<Recommendation[]> {
  const db = readDb()
  const request = findById(db.requests, id)
  const elder = findById(db.elders, request.elderId)
  const candidates = db.ondals.filter(
    (o) => !request.declinedOndalIds.includes(o.id) && !isBlocked(db, elder.id, o.id),
  )
  return mockResponse(recommend(elder, request, candidates))
}

// PUT /requests/:id/ondal : 추천받은 온달 중 한 명을 지정한다
export async function assignOndal(id: string, ondalId: string): Promise<void> {
  updateDb((db) => {
    const request = findById(db.requests, id)
    if (request.status !== 'waiting' || request.ondalId) throw new Error('이미 온달을 골랐어요.')
    if (isBlocked(db, request.elderId, ondalId)) throw new Error('지금은 부를 수 없는 온달이에요.')
    request.ondalId = ondalId
    request.assignedAt = now()
    request.version += 1
  })
  return mockResponse(undefined)
}

// DELETE /requests/:id/ondal : 응답이 없는 온달 대신 다른 온달을 고른다
export async function releaseOndal(id: string): Promise<void> {
  updateDb((db) => release(findById(db.requests, id)))
  return mockResponse(undefined)
}

// POST /requests/:id/search-again : 빼 둔 온달까지 다시 넣어 찾는다
export async function searchAgain(id: string): Promise<void> {
  updateDb((db) => {
    findById(db.requests, id).declinedOndalIds = []
  })
  return mockResponse(undefined)
}

// POST /requests/:id/cancel : 어르신 쪽에서 취소한다. 도착 전까지 되고, 수락된 뒤에는 사유가 있어야 한다.
export async function cancelRequest(
  id: string,
  by: Requester,
  reason: CancelReason | null,
): Promise<void> {
  updateDb((db) => {
    const request = findById(db.requests, id)
    if (request.status !== 'waiting') {
      if (!isBeforeArrival(request)) throw new Error('지금은 취소할 수 없어요.')
      if (!reason) throw new Error('온달이 방금 수락했어요. 취소하려면 사유를 골라 주세요.')
    }
    cancel(db, request, by, reason)
  })
  return mockResponse(undefined)
}

// POST /requests/:id/replace : 늦는 온달의 요청을 취소하고, 같은 내용으로 새 요청을 만든다
export async function replaceLateRequest(id: string, by: Requester): Promise<void> {
  updateDb((db) => {
    const request = findById(db.requests, id)
    if (!isLate(request)) throw new Error('그 사이 상황이 바뀌었어요. 화면을 다시 확인해 주세요.')
    cancel(db, request, by, 'late')
    const { category, when, where, atHome, needsCar, note, extraCategory, visit } = request
    db.requests.unshift(
      buildRequest(
        request.elderId,
        request.requestedBy,
        { category, when, where, atHome, needsCar, note, extraCategory },
        {
          // 신청한 사람의 주소는 그대로 두고, 가입 링크는 앞선 온달이 알고 있으므로 새로 만든다.
          visit: visit && { ...visit, joinToken: randomId() },
          declinedOndalIds: [...request.declinedOndalIds, request.ondalId!],
        },
      ),
    )
  })
  return mockResponse(undefined)
}

// POST /requests/:id/cancel/seen : 상대가 취소한 것을 확인했다
export async function confirmCancel(id: string, side: Side): Promise<void> {
  updateDb((db) => {
    const seenBy = findById(db.requests, id).cancel?.seenBy
    if (seenBy && !seenBy.includes(side)) seenBy.push(side)
  })
  return mockResponse(undefined)
}

// GET /shared-requests/:token : 로그인 없이 본다. 모의에서는 요청 아이디를 토큰으로 쓴다.
export async function getSharedRequest(token: string): Promise<SharedRequest> {
  const db = readDb()
  const { category, when, status, etaAt, times, ondal } = toDetail(db, findById(db.requests, token))
  return mockResponse({ category, when, status, etaAt, times, ondalName: ondal?.name ?? null })
}

// ---------- 온달 ----------

// GET /ondals/:id/requests : 나를 지정한 요청만. 수락하기 전에는 가린 이름과 동 단위 위치만 준다.
export async function listOndalRequests(ondalId: string): Promise<RequestDetail[]> {
  const db = readDb()
  const details = db.requests
    .filter((r) => r.ondalId === ondalId)
    .map((r) => toDetail(db, r))
    .map((detail) =>
      detail.status === 'waiting'
        ? {
            ...detail,
            elder: {
              ...detail.elder,
              name: maskName(detail.elder.name),
              phone: '',
              birthYear: null,
              emergency: null,
            },
          }
        : detail,
    )
  return mockResponse(details)
}

// REQUEST-ADVANCE (accepted) : 수락할 때 미래 도착 예정 시각을 함께 저장한다
export function acceptRequest(
  id: string,
  ondalId: string,
  etaAt: string,
  version: number,
): Promise<void> {
  checkFutureEta(etaAt)
  return advance(id, ondalId, 'waiting', 'accepted', version, (request) => {
    request.etaAt = etaAt
  })
}

// REQUEST-REJECT (declined)
export async function declineRequest(
  id: string,
  ondalId: string,
  version: number,
): Promise<void> {
  updateDb((db) => {
    const request = findById(db.requests, id)
    checkAssigned(request, ondalId)
    checkVersion(request, version)
    release(request)
  })
  return mockResponse(undefined)
}

// REQUEST-ADVANCE (moving) : 수락할 때 저장한 도착 예정 시각을 그대로 쓴다
export function departRequest(id: string, ondalId: string, version: number): Promise<void> {
  return advance(id, ondalId, 'accepted', 'moving', version)
}

// REQUEST-ETA : accepted, moving일 때 미래 시각으로 고친다
export async function updateEta(
  id: string,
  ondalId: string,
  etaAt: string,
  version: number,
): Promise<void> {
  checkFutureEta(etaAt)
  updateDb((db) => {
    const request = findById(db.requests, id)
    checkAssigned(request, ondalId)
    checkVersion(request, version)
    if (!isBeforeArrival(request)) throw new Error('도착하기 전에만 바꿀 수 있어요.')
    request.etaAt = etaAt
    request.version += 1
  })
  return mockResponse(undefined)
}

// REQUEST-ADVANCE (arrived) : 만나는 곳에서 500m 넘게 멀면 409 FAR_FROM_MEETING. 확인하면 overrideFar로 다시 보낸다.
export function arriveRequest(
  id: string,
  ondalId: string,
  place: Place | null,
  overrideFar: boolean,
  version: number,
): Promise<void> {
  return advance(id, ondalId, 'moving', 'arrived', version, (request, db) => {
    const meeting = request.atHome ? findById(db.elders, request.elderId) : null
    if (place && meeting && !overrideFar && distanceKm(place, meeting) > NEAR_KM) {
      throw new ApiError(409, 'FAR_FROM_MEETING', '만나는 곳에서 500m 넘게 떨어져 있어요.')
    }
    request.arrivedPlace = place
  })
}

// REQUEST-CHECKOUT : condition은 꼭 보낸다. 활동 시간은 도착부터 완료까지다.
export async function completeRequest(
  id: string,
  ondalId: string,
  condition: Condition,
  memo: string,
  version: number,
): Promise<{ activityMinutes: number }> {
  let activityMinutes = 1
  await advance(id, ondalId, 'arrived', 'done', version, (request, db) => {
    request.condition = condition
    request.memo = memo
    findById(db.ondals, ondalId).helpCount += 1
    const { arrived = '', done = '' } = request.times
    activityMinutes = Math.max(1, Math.round((Date.parse(done) - Date.parse(arrived)) / 60_000))
  })
  return { activityMinutes }
}

// ---------- 평가 ----------

// POST /requests/:id/reviews : 별점과 '다시 만나지 않기'를 함께 저장한다
export async function reviewRequest(
  id: string,
  by: Side,
  stars: number | null,
  neverAgain: boolean,
): Promise<void> {
  updateDb((db) => {
    const request = findById(db.requests, id)
    const { elderId, ondalId } = request
    if (request.status !== 'done' || !ondalId) throw new Error('아직 끝나지 않은 요청이에요.')
    if (request.reviews[by]) throw new Error('이미 평가했어요.')
    request.reviews[by] = { stars }

    if (by === 'elder' && stars !== null) {
      const ondal = findById(db.ondals, ondalId)
      const total = ondal.ratingAvg * ondal.ratingCount + stars
      ondal.ratingCount += 1
      ondal.ratingAvg = total / ondal.ratingCount
      ondal.ondalIndex = Math.min(100, Math.max(0, ondal.ondalIndex + stars - 3))
    }
    if (neverAgain) {
      db.blocks = db.blocks.filter(
        (b) => !(b.by === by && b.elderId === elderId && b.ondalId === ondalId),
      )
      db.blocks.push({ elderId, ondalId, by })
      // 그 사이 같은 온달을 다시 지정한 요청이 있으면 다시 고르게 한다.
      db.requests
        .filter((r) => r.elderId === elderId && r.ondalId === ondalId && r.status === 'waiting')
        .forEach(release)
    }
  })
  return mockResponse(undefined)
}
