import { cancelText, formatDateTime } from '../../lib/format'
import { CATEGORY_LABEL, type RequestDetail } from '../../types'
import { StatusBadge } from '../StatusBadge'

export function PastRequests({ requests }: { requests: RequestDetail[] }) {
  return (
    <section className="grid gap-3">
      <h2 className="font-bold">지난 도움</h2>
      {requests.map((request) => (
        <article key={request.id} className="grid gap-1 rounded-2xl border-2 border-gray-200 p-4">
          <div className="flex items-center justify-between gap-3">
            <b>{CATEGORY_LABEL[request.category]}</b>
            <StatusBadge status={request.status} />
          </div>
          <p className="text-gray-600">
            {formatDateTime(request.times.done ?? request.times.canceled ?? request.createdAt)}
            {request.ondal && ` · ${request.ondal.name}`}
          </p>
          {request.cancel && <p>{cancelText(request)}</p>}
          {request.memo && <p>메모: {request.memo}</p>}
        </article>
      ))}
    </section>
  )
}
