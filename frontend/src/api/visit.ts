import type {
  Authenticated,
  JoinInfo,
  JoinInput,
  JoinToken,
  VisitCreated,
  VisitDetail,
  VisitInput,
} from '../types'
import { callApi, type CallOptions } from './client'

/** 첫 방문 신청과 현장 가입 API(B 소유). manage_token과 join_token은 서로 다르다. */

type Signal = Pick<CallOptions, 'signal'>

/** VISIT-CREATE. 로그인 없이 신청한다. */
export function applyVisit(input: VisitInput): Promise<VisitCreated> {
  return callApi('/visits', { method: 'POST', body: input, is_public: true })
}

/** VISIT-MANAGE. 온달 고르기·취소는 requests 함수에 { visit_token: manageToken }을 넘긴다. */
export function getVisit(manageToken: string, { signal }: Signal = {}): Promise<VisitDetail> {
  return callApi(`/visits/${encodeURIComponent(manageToken)}`, { signal, is_public: true })
}

/** JOIN-TOKEN. 도착한 지정 온달만. 30분 동안 한 번 쓸 수 있고, 새로 만들면 앞의 것은 못 쓴다. */
export function createJoinToken(requestId: string): Promise<JoinToken> {
  return callApi(`/visits/${encodeURIComponent(requestId)}/join-token`, { method: 'POST', body: {} })
}

/** JOIN-INFO */
export function getJoinInfo(joinToken: string, { signal }: Signal = {}): Promise<JoinInfo> {
  return callApi(`/join/${encodeURIComponent(joinToken)}`, { signal, is_public: true })
}

/** JOIN-SUBMIT. 끝나면 useSession().startSession(결과)를 부른다. 방문 완료는 온달이 따로 한다. */
export function joinByVisit(joinToken: string, input: JoinInput): Promise<Authenticated> {
  return callApi(`/join/${encodeURIComponent(joinToken)}`, {
    method: 'POST',
    body: input,
    is_public: true,
  })
}
