import { formatDateTime } from '../../lib/format'
import { CATEGORY_LABEL, type RequestDetail } from '../../types'
import { StatusBadge } from '../StatusBadge'
import { cancelText, CONDITION_LABEL } from './shared'

export function PastRequests({ requests }: { requests: RequestDetail[] }) {
  return (
    <section className="grid gap-3">
      <h2 className="font-bold">지난 도움</h2>
      {requests.map((request) => (
        <article
          key={request.id}
          className="grid gap-1 break-keep rounded-2xl border-2 border-gray-300 p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-bold">{CATEGORY_LABEL[request.category]}</h3>
            <StatusBadge status={request.status} />
          </div>
          <p>{formatDateTime(request.scheduled_at)}</p>
          {request.status === 'canceled' && <p>{cancelText(request)}</p>}
          {request.condition && <p>어르신 상태: {CONDITION_LABEL[request.condition]}</p>}
          {request.memo && <p>메모: {request.memo}</p>}
        </article>
      ))}
    </section>
  )
}
