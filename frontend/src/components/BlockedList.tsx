import { listBlocked, unblock } from '../api/people'
import { useAction } from '../hooks/useAction'
import { useLive } from '../hooks/useLive'
import { ErrorText } from './messages'

/** 내가 '다시 만나지 않기'로 정한 사람들. 없으면 아무것도 그리지 않는다. */
export function BlockedList() {
  const { data: blocks, refresh } = useLive('blocks', (signal) => listBlocked({ signal }))
  const { run, pending, error } = useAction(refresh)

  if (!blocks?.length) return null
  return (
    <section className="t-body grid gap-3 border-t-4 border-line pt-5">
      <h2 className="font-bold">다시 만나지 않기로 한 분</h2>
      {blocks.map(({ id, display_name }) => (
        <div key={id} className="flex items-center justify-between gap-3">
          <span>{display_name ?? '이름 없음'}</span>
          <button
            type="button"
            disabled={pending}
            className="t-btn min-h-[56px] shrink-0 rounded-btn border-4 border-primary bg-white px-4 font-bold text-primary-pressed disabled:opacity-40"
            onClick={() =>
              run(async () => {
                await unblock(id)
                await refresh()
              })
            }
          >
            다시 만나기
          </button>
        </div>
      ))}
      <ErrorText text={error} />
    </section>
  )
}
