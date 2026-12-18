import type {
  AcceptRequestBody,
  AIResult,
  ApiResult,
  CheckoutResult,
  Condition,
  DepartRequestBody,
  NoShowResult,
  Recommendation,
  RejectResult,
  RequestCreated,
  RequestDetail,
  RequestInput,
  RequestStatus,
  RetryResult,
  ReviewInput,
  ReviewResult,
  SharedRequest,
  ShareToken,
  Status,
} from '../types'
import { callApi, callApiWithMeta, toQuery, type CallOptions } from './client'

/**
 * 도움 요청 API(A 소유). version은 화면이 마지막으로 읽은 요청의 version이고 expected_version으로 보낸다.
 * 409가 오면 다시 불러와 보여 준다. 같은 값으로 되풀이해 보내지 않는다.
 */

const at = (id: string, action = '') => `/requests/${encodeURIComponent(id)}${action}`

export interface PageOptions extends CallOptions {
  /** 1~100, 기본 20 */
  limit?: number
  cursor?: string
}

// ── AI 요청서 ───────────────────────────────────────────────

export interface ParseInput {
  raw_text: string
  senior_id: string
  client_draft_id: string
}

/** AI-PARSE. draft_id와 revision은 meta에 있다. */
export function draftFromSpeech(input: ParseInput): Promise<ApiResult<AIResult>> {
  return callApiWithMeta('/ai/parse-request', { method: 'POST', body: input })
}

export interface ClarifyInput {
  draft_id: string
  prev_request: AIResult
  reply_text: string
}

/** AI-CLARIFY. 세 번 안에 정해지지 않으면 meta.need_button_input이 온다. */
export function clarifyDraft(input: ClarifyInput): Promise<ApiResult<AIResult>> {
  return callApiWithMeta('/ai/clarify-request', { method: 'POST', body: input })
}

export interface RecordingEvent {
  event_type: 'recording_started'
  client_event_id: string
  draft_id: string
  observed_at: string
}

/** EVENT. 성과 측정용이라 실패해도 요청을 막지 않는다. */
export function sendEvent(
  event: RecordingEvent,
): Promise<{ event_id: string; accepted_for_metrics: boolean }> {
  return callApi('/events', { method: 'POST', body: event })
}

// ── 조회 ────────────────────────────────────────────────────

/** SENIOR-ACTIVE. 진행 중인 요청이 없으면 null */
export function getActiveRequest(
  seniorId: string,
  options?: CallOptions,
): Promise<RequestDetail | null> {
  return callApi(`/seniors/${encodeURIComponent(seniorId)}/active-request`, options)
}

/** SENIOR-REQUESTS. 최근 것부터 */
export function listElderRequests(
  seniorId: string,
  { limit, cursor, ...options }: PageOptions = {},
): Promise<RequestDetail[]> {
  const query = toQuery({ limit, cursor })
  return callApi(`/seniors/${encodeURIComponent(seniorId)}/requests${query}`, options)
}

/** ONDAL-REQUESTS. 수락 전에는 senior가 SeniorSummary다. */
export function listOndalRequests(
  ondalId: string,
  { status, limit, cursor, ...options }: PageOptions & { status?: Status } = {},
): Promise<RequestDetail[]> {
  const query = toQuery({ status, limit, cursor })
  return callApi(`/ondals/${encodeURIComponent(ondalId)}/requests${query}`, options)
}

/** REQUEST-DETAIL */
export function getRequest(id: string, options?: CallOptions): Promise<RequestDetail> {
  return callApi(at(id), options)
}

/** REQUEST-STATUS */
export function getRequestStatus(id: string, options?: CallOptions): Promise<RequestStatus> {
  return callApi(at(id, '/status'), options)
}

/** SHARE. 요청 id가 아니라 공유 링크의 share_token을 넣는다. */
export function getSharedRequest(
  shareToken: string,
  { signal }: Pick<CallOptions, 'signal'> = {},
): Promise<SharedRequest> {
  return callApi(`/share/${encodeURIComponent(shareToken)}`, { signal, is_public: true })
}

// ── 신청하는 쪽 ─────────────────────────────────────────────

/** REQUEST-CREATE */
export function createRequest(input: RequestInput): Promise<RequestCreated> {
  return callApi('/requests', { method: 'POST', body: input })
}

/** REQUEST-RECOMMEND. 최대 3명이고 없으면 [] */
export function listRecommendations(id: string, options?: CallOptions): Promise<Recommendation[]> {
  return callApi(at(id, '/recommendations'), options)
}

/** REQUEST-SELECT. 역공고 지원자를 고를 때는 source를 recruitment로 한다. */
export function assignOndal(
  id: string,
  ondalId: string,
  version: number,
  source: 'recommendation' | 'recruitment' = 'recommendation',
  options?: CallOptions,
): Promise<RequestStatus> {
  const body = { ondal_id: ondalId, source, expected_version: version }
  return callApi(at(id, '/select'), { ...options, method: 'POST', body })
}

/** REQUEST-REJECT timeout. 고른 온달이 10분 동안 답하지 않았을 때만 된다. */
export function releaseOndal(
  id: string,
  version: number,
  options?: CallOptions,
): Promise<RejectResult> {
  const body = { reason: 'timeout', expected_version: version }
  return callApi(at(id, '/reject'), { ...options, method: 'POST', body })
}

/** REQUEST-RETRY. 거절했거나 답이 없던 온달까지 넣어 다시 찾는다. */
export function searchAgain(
  id: string,
  version: number,
  options?: CallOptions,
): Promise<RetryResult> {
  const body = { expected_version: version }
  return callApi(at(id, '/retry-matching'), { ...options, method: 'POST', body })
}

/** REQUEST-CANCEL. 대기 중일 때만 된다. */
export function cancelRequest(
  id: string,
  version: number,
  options?: CallOptions,
): Promise<RequestStatus> {
  const body = { reason: 'requester_canceled', expected_version: version }
  return callApi(at(id, '/cancel'), { ...options, method: 'PATCH', body })
}

/** REQUEST-NOSHOW. 도착 예정에서 30분이 지났고 신청자가 확인했을 때만 부른다. */
export function confirmNoShow(
  id: string,
  version: number,
  options?: CallOptions,
): Promise<NoShowResult> {
  const body = { confirm: true, expected_version: version }
  return callApi(at(id, '/no-show'), { ...options, method: 'POST', body })
}

/** REQUEST-SHARE-TOKEN. 링크 복사를 누를 때마다 새로 받는다. */
export function createShareToken(id: string, options?: CallOptions): Promise<ShareToken> {
  return callApi(at(id, '/share-token'), { ...options, method: 'POST', body: {} })
}

// ── 온달 쪽 ─────────────────────────────────────────────────
// 서버는 로그인한 온달을 세션에서 확인한다. _ondalId는 명세의 인자 순서를 지키려고 받기만 한다.

/** REQUEST-ADVANCE accepted. 도착 예정 시각(미래, 시간대가 있는 ISO)이 꼭 있어야 한다. */
export function acceptRequest(
  id: string,
  _ondalId: string,
  etaAt: string,
  version: number,
): Promise<RequestStatus> {
  const body: AcceptRequestBody = { status: 'accepted', eta_at: etaAt, expected_version: version }
  return callApi(at(id, '/status'), { method: 'PATCH', body })
}

/** REQUEST-REJECT declined */
export function declineRequest(
  id: string,
  _ondalId: string,
  version: number,
): Promise<RejectResult> {
  const body = { reason: 'declined', expected_version: version }
  return callApi(at(id, '/reject'), { method: 'POST', body })
}

/** REQUEST-ADVANCE moving. 수락할 때 저장한 도착 예정 시각을 그대로 쓴다. */
export function departRequest(
  id: string,
  _ondalId: string,
  version: number,
): Promise<RequestStatus> {
  const body: DepartRequestBody = { status: 'moving', expected_version: version }
  return callApi(at(id, '/status'), { method: 'PATCH', body })
}

/** REQUEST-ETA. 수락했거나 이동 중일 때만 된다. */
export function updateEta(
  id: string,
  _ondalId: string,
  etaAt: string,
  version: number,
): Promise<RequestStatus> {
  const body = { eta_at: etaAt, expected_version: version }
  return callApi(at(id, '/eta'), { method: 'PATCH', body })
}

export interface ArriveInput {
  /** 위치를 알 수 없으면 null */
  place: { lat: number; lng: number } | null
  /** 409 FAR_FROM_MEETING을 받고 온달이 맞다고 확인했을 때만 true */
  override_far: boolean
}

/** REQUEST-ADVANCE arrived */
export function arriveRequest(
  id: string,
  _ondalId: string,
  input: ArriveInput,
  version: number,
): Promise<RequestStatus> {
  const body = { status: 'arrived', ...input, expected_version: version }
  return callApi(at(id, '/status'), { method: 'PATCH', body })
}

/** REQUEST-CHECKOUT. 어르신 상태(condition)를 꼭 고른다. */
export function completeRequest(
  id: string,
  _ondalId: string,
  input: { condition: Condition; memo: string },
  version: number,
): Promise<CheckoutResult> {
  const body = { ...input, expected_version: version }
  return callApi(at(id, '/checkout'), { method: 'PATCH', body })
}

// ── 평가 ────────────────────────────────────────────────────

/** REQUEST-REVIEW. 건너뛰면 skipped: true, stars: null */
export function reviewRequest(id: string, input: ReviewInput): Promise<ReviewResult> {
  return callApi(at(id, '/reviews'), { method: 'POST', body: input })
}
