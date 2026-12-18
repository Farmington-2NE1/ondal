import type { HelpRequest, RequestDraft, Requester } from '../types'

export const randomId = () => Math.random().toString(36).slice(2) + Date.now().toString(36)

/** 막 저장한 요청의 처음 모습 */
export function buildRequest(
  elderId: string,
  requestedBy: Requester,
  draft: RequestDraft,
  {
    visit = null,
    draftTimes = null,
    declinedOndalIds = [],
  }: Partial<Pick<HelpRequest, 'visit' | 'draftTimes' | 'declinedOndalIds'>> = {},
): HelpRequest {
  const createdAt = new Date().toISOString()
  return {
    ...draft,
    id: randomId(),
    elderId,
    ondalId: null,
    requestedBy,
    status: 'waiting',
    version: 1,
    scheduledAt: draft.scheduledAt ?? null,
    condition: null,
    createdAt,
    assignedAt: null,
    etaAt: null,
    times: { waiting: createdAt },
    arrivedPlace: null,
    memo: '',
    declinedOndalIds,
    reviews: {},
    cancel: null,
    visit,
    draftTimes,
  }
}
