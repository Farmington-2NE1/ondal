import { listBlocked, unblock } from '../api/people'
import { useAction } from '../hooks/useAction'
import { useLive } from '../hooks/useLive'
import type { Side } from '../types'
import { ErrorText } from './messages'

/** 내가 '다시 만나지 않기'로 정한 사람들. 없으면 아무것도 그리지 않는다. */
export function BlockedList({ side, userId }: { side: Side; userId: string }) {
  const { data: people } = useLive(() => listBlocked(side, userId))
  const { run, pending, error } = useAction()

  if (!people?.length) return null
  return (
    <section className="grid gap-3 border-t-2 border-gray-200 pt-5">
      <h2 className="font-bold">다시 만나지 않기로 한 분</h2>
      {people.map(({ id, name }) => (
        <div key={id} className="flex items-center justify-between">
          <span>{name}</span>
          <button
            type="button"
            disabled={pending}
            className="min-h-12 rounded-xl border-2 border-gray-400 px-4 disabled:opacity-40"
            onClick={() => run(() => unblock(side, userId, id))}
          >
            다시 만나기
          </button>
        </div>
      ))}
      <ErrorText text={error} />
    </section>
  )
}
