import type { Recruitment, RecruitmentApplicant, RecruitmentApplication } from '../types'
import { callApi, type CallOptions } from './client'

/** 역공고 API(B 소유). 지원은 수락이 아니고, 신청자가 assignOndal(source: 'recruitment')로 고른다. */

/** RECRUIT-CREATE. waiting이고 온달을 고르지 않은 요청만. 요청마다 하나만 열 수 있다. */
export function createRecruitment(
  requestId: string,
  version: number,
  options?: CallOptions,
): Promise<Recruitment> {
  return callApi(`/requests/${encodeURIComponent(requestId)}/recruitment`, {
    ...options,
    method: 'POST',
    body: { expected_version: version },
  })
}

/** RECRUIT-LIST. 조건이 맞는 주변 공고만 온다. */
export function listRecruitments(ondalId: string, options?: CallOptions): Promise<Recruitment[]> {
  return callApi(`/ondals/${encodeURIComponent(ondalId)}/recruitments`, options)
}

/** RECRUIT-APPLY */
export function applyRecruitment(
  recruitmentId: string,
  action: 'apply' | 'withdraw',
): Promise<RecruitmentApplication> {
  return callApi(`/recruitments/${encodeURIComponent(recruitmentId)}/applications`, {
    method: 'POST',
    body: { action },
  })
}

/** RECRUIT-APPLICANTS */
export function listApplicants(
  recruitmentId: string,
  options?: CallOptions,
): Promise<RecruitmentApplicant[]> {
  return callApi(`/recruitments/${encodeURIComponent(recruitmentId)}/applications`, options)
}
