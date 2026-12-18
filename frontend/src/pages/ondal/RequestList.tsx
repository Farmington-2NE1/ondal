import { elderName } from '../../components/care/shared'
import { StatusBadge } from '../../components/StatusBadge'
import { formatDateTime, formatTime } from '../../lib/format'
import { CATEGORY_LABEL, type RequestDetail } from '../../types'

interface Props {
  title: string
  requests: RequestDetail[]
  onOpen: (id: string) => void
}

export function RequestList({ title, requests, onOpen }: Props) {
  return (
    <section className="t-body grid gap-3">
      <h2 className="t-btn font-bold">{title}</h2>
      {requests.map((request) => (
        <button
          key={request.id}
          type="button"
          className="flex min-h-[56px] w-full flex-col justify-center gap-2 break-keep rounded-card border border-line shadow-card bg-card p-5 text-left hover:border-primary hover:bg-primary-soft"
          onClick={() => onOpen(request.id)}
        >
          <span className="flex w-full items-center justify-between gap-3 font-bold">
            {CATEGORY_LABEL[request.category]}
            <StatusBadge status={request.status} />
          </span>
          <span>{formatDateTime(request.scheduled_at)}</span>
          <span>{elderName(request.senior)}</span>
          {request.need_car && <span className="font-bold">차량 필요</span>}
          {request.need_wheelchair && <span className="font-bold">휠체어 도움 필요</span>}
          {(request.status === 'accepted' || request.status === 'moving') && request.eta_at && (
            <span className="font-bold">{formatTime(request.eta_at)} 도착 예정</span>
          )}
        </button>
      ))}
    </section>
  )
}
