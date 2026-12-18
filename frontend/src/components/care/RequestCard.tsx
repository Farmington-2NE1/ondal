import { formatDateTime } from '../../lib/format'
import { CATEGORY_LABEL, type Location, type RequestDetail, type Requester } from '../../types'
import { StatusBadge } from '../StatusBadge'

const PROXY_TEXT: Record<Requester, string | null> = {
  elder: null,
  guardian: '보호자가 대신 신청했어요.',
  center: '주민센터에서 대신 신청했어요.',
  applicant: '첫 방문 도움을 대신 신청했어요.',
}

const MODE_TEXT: Record<Location['mode'], string> = {
  in_person: '직접 만나요',
  remote: '원격으로 도와요',
  center_supervised: '주민센터에서 함께해요',
}

/** 요청서 내용 */
export function RequestCard({ request }: { request: RequestDetail }) {
  const { meeting, extra_category, requested_by } = request
  return (
    <section className="t-body grid gap-3 break-keep rounded-card border-4 border-line bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="t-title font-bold">{CATEGORY_LABEL[request.category]}</h2>
        <StatusBadge status={request.status} />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <Row label="언제" value={formatDateTime(request.scheduled_at)} />
        <Row label="시간" value={`${request.duration_minutes}분`} />
        <Row label="방법" value={MODE_TEXT[meeting.mode]} />
        {meeting.mode !== 'remote' && <Row label="어디" value={meeting.address} />}
        {extra_category && <Row label="함께" value={CATEGORY_LABEL[extra_category]} />}
        <Row label="차량" value={request.need_car ? '필요해요' : '필요 없어요'} />
        <Row label="휠체어" value={request.need_wheelchair ? '필요해요' : '필요 없어요'} />
        {request.notes && <Row label="내용" value={request.notes} />}
      </dl>
      {PROXY_TEXT[requested_by] && <p>{PROXY_TEXT[requested_by]}</p>}
    </section>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-sub">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </>
  )
}
