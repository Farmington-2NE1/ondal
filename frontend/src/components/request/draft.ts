import { formatDateTime } from '../../lib/format'
import { CATEGORY_LABEL, type AIResult, type Location, type RequestInput } from '../../types'

/** 신청자가 확인하기 전의 요청서. 누가 보내는지는 createRequest를 부를 때 붙인다. */
export type RequestDraft = Omit<RequestInput, 'client_request_id' | 'senior_id' | 'requested_by'>

export const DEFAULT_MINUTES = 60

const HOME = /^(등록된|우리|저희|내|제|어르신)?\s*(집|댁|자택)(에서|으로|에)?$/

/** AI가 채운 것만 옮긴다. 비어 있는 칸은 사람이 채운다. */
export function draftFromAI(ai: AIResult, draftId: string, home: Location): Partial<RequestDraft> {
  return {
    draft_id: draftId,
    category: ai.category ?? undefined,
    scheduled_at: ai.datetime ?? undefined,
    meeting: ai.place === null ? undefined : placeToLocation(ai.place, home),
    need_car: ai.need_car ?? undefined,
    need_wheelchair: ai.need_wheelchair ?? undefined,
    notes: ai.notes,
  }
}

/** 집이 아닌 곳은 좌표를 모른다. 동은 어르신 댁의 동으로 둔다. */
function placeToLocation(place: string, home: Location): Location {
  if (HOME.test(place.trim())) return home
  return { ...home, address: place.trim(), lat: null, lng: null, coordinate_source: 'unknown' }
}

/** 꼭 있어야 하는 칸이 모두 찼으면 완성된 요청서, 아니면 null */
export function completeDraft(draft: Partial<RequestDraft>): RequestDraft | null {
  const { category, scheduled_at, meeting, need_car, need_wheelchair } = draft
  if (!category || !scheduled_at || !meeting) return null
  if (need_car === undefined || need_wheelchair === undefined) return null
  return {
    category,
    scheduled_at,
    meeting,
    need_car,
    need_wheelchair,
    draft_id: draft.draft_id ?? null,
    duration_minutes: draft.duration_minutes ?? DEFAULT_MINUTES,
    notes: draft.notes ?? '',
    extra_category: draft.extra_category ?? null,
  }
}

/** 소리 내어 읽을 요청서. 카드에 보이는 내용을 빠짐없이 읽는다. */
export function draftToSpeech(draft: RequestDraft): string {
  const needs = [
    draft.need_car ? '차량이 필요하고' : '차량은 필요 없고',
    draft.need_wheelchair ? '휠체어가 필요해요.' : '휠체어도 필요 없어요.',
  ]
  return [
    `${formatDateTime(draft.scheduled_at)}, ${draft.meeting.address}, ${CATEGORY_LABEL[draft.category]}.`,
    draft.extra_category && `${CATEGORY_LABEL[draft.extra_category]}도 부탁해요.`,
    needs.join(' '),
    draft.notes && `전할 말은 ${draft.notes}.`,
    '이렇게 부탁드릴까요?',
  ]
    .filter(Boolean)
    .join(' ')
}
