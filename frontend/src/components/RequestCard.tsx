import type { ReactNode } from 'react'
import { CATEGORY_LABEL, type RequestDraft } from '../types'

/** 요청서 내용. 저장하기 전과 후에 모두 쓴다. */
export function RequestCard({ request, badge }: { request: RequestDraft; badge?: ReactNode }) {
  return (
    <section className="grid gap-3 rounded-2xl border-2 border-gray-300 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">{CATEGORY_LABEL[request.category]}</h2>
        {badge}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt className="text-gray-600">언제</dt>
        <dd>{request.when}</dd>
        <dt className="text-gray-600">어디</dt>
        <dd>{request.where}</dd>
        {request.extraCategory && (
          <>
            <dt className="text-gray-600">함께</dt>
            <dd>{CATEGORY_LABEL[request.extraCategory]}</dd>
          </>
        )}
        {request.needsCar && (
          <>
            <dt className="text-gray-600">차량</dt>
            <dd>필요해요</dd>
          </>
        )}
        {request.note && (
          <>
            <dt className="text-gray-600">내용</dt>
            <dd>{request.note}</dd>
          </>
        )}
      </dl>
    </section>
  )
}
