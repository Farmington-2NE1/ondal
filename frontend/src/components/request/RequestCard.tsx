import type { ReactNode } from 'react'
import { formatDateTime, formatMinutes } from '../../lib/format'
import { CATEGORY_LABEL } from '../../types'
import type { RequestDraft } from './draft'

/** 요청 내용. 확인 전의 요청서와 저장된 요청을 똑같이 보여 준다. */
export function RequestCard({ request, badge }: { request: RequestDraft; badge?: ReactNode }) {
  const { meeting, need_car, need_wheelchair, notes, extra_category } = request
  const needs = [need_car && '차량', need_wheelchair && '휠체어'].filter(Boolean).join(', ')
  return (
    <section className="t-body grid gap-2 rounded-card border-2 border-line bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <b className="t-title">{CATEGORY_LABEL[request.category]}</b>
        {badge}
      </div>
      {extra_category && <p>함께 부탁할 일: {CATEGORY_LABEL[extra_category]}</p>}
      <p className="font-bold">{formatDateTime(request.scheduled_at)}</p>
      <p>{formatMinutes(request.duration_minutes)} 동안</p>
      <p>{meeting.address}</p>
      {meeting.coordinate_source === 'unknown' && (
        <p className="t-small text-sub">이곳까지의 거리는 확인할 수 없어요.</p>
      )}
      <p>{needs ? `${needs} 필요` : '차량과 휠체어는 필요 없어요'}</p>
      {notes && <p>전할 말: {notes}</p>}
    </section>
  )
}
