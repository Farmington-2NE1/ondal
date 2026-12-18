import { listElderRequests } from '../../api/requests'
import { useLive } from '../../hooks/useLive'
import { formatDateTime } from '../../lib/format'
import { CATEGORY_LABEL } from '../../types'
import { Loading, RetryMessage } from '../messages'
import { StatusBadge } from '../StatusBadge'

/** 지난 도움. 온달이 남긴 메모도 보이니 보호자와 주민센터 화면에만 쓴다. */
export function PastRequests({ senior_id }: { senior_id: string }) {
  const { data, error, refresh } = useLive(`past:${senior_id}`, (signal) =>
    listElderRequests(senior_id, { signal }),
  )
  const past = data?.filter(({ status }) => status === 'done' || status === 'canceled')
  return (
    <section className="grid gap-3">
      <h2 className="font-bold">지난 도움</h2>
      {!past &&
        (error ? (
          <RetryMessage text="지난 도움을 불러오지 못했어요." onRetry={refresh} />
        ) : (
          <Loading />
        ))}
      {past?.length === 0 && <p>아직 없어요.</p>}
      {past?.map((request) => (
        <article key={request.id} className="grid gap-1 rounded-2xl border-2 border-gray-300 p-4">
          <div className="flex items-center justify-between gap-3">
            <b>{CATEGORY_LABEL[request.category]}</b>
            <StatusBadge status={request.status} />
          </div>
          <p className="text-xl">
            {formatDateTime(request.scheduled_at)}
            {request.ondal && ` · ${request.ondal.name}`}
          </p>
          {request.memo && <p className="text-xl">메모: {request.memo}</p>}
        </article>
      ))}
    </section>
  )
}
