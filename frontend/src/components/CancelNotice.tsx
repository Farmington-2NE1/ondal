import { confirmCancel } from '../api/requests'
import { useAction } from '../hooks/useAction'
import { cancelText } from '../lib/format'
import { CATEGORY_LABEL, type RequestDetail, type Side } from '../types'
import { BigButton } from './BigButton'
import { ErrorText } from './messages'

/** 수락된 뒤 상대가 취소했고 아직 확인하지 않았는지 */
export function needsCancelNotice({ cancel, times }: RequestDetail, side: Side): boolean {
  return cancel !== null && times.accepted !== undefined && !cancel.seenBy.includes(side)
}

/** 확인할 때까지 남아 있는 취소 안내. 어르신과 온달이 함께 쓴다. */
export function CancelNotice({ request, side }: { request: RequestDetail; side: Side }) {
  const { run, pending, error } = useAction()
  return (
    <section className="grid gap-3 rounded-2xl border-4 border-gray-900 p-5">
      <h2 className="text-2xl font-bold">{CATEGORY_LABEL[request.category]} 요청이 취소됐어요</h2>
      <p>{request.when}</p>
      <p>{cancelText(request)}</p>
      <BigButton disabled={pending} onClick={() => run(() => confirmCancel(request.id, side))}>
        확인했어요
      </BigButton>
      <ErrorText text={error} />
    </section>
  )
}
