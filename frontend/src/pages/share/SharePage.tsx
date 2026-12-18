import { useParams } from 'react-router'
import { getSharedRequest } from '../../api/requests'
import { Loading } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { StatusBadge } from '../../components/StatusBadge'
import { StatusTimeline } from '../../components/StatusTimeline'
import { useLive } from '../../hooks/useLive'
import { etaText } from '../../lib/format'
import { CATEGORY_LABEL } from '../../types'

/** 공유 링크로 들어온 사람이 로그인 없이 보는 읽기 전용 화면 */
export function SharePage() {
  const { token = '' } = useParams()
  const { data: request, failed } = useLive(() => getSharedRequest(token))

  if (!request) {
    return failed ? (
      <p className="p-10 text-center">볼 수 없는 링크예요. 보내 주신 분께 다시 확인해 주세요.</p>
    ) : (
      <Loading />
    )
  }
  return (
    <Screen title="도움 진행 상황">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">{CATEGORY_LABEL[request.category]}</h2>
        <StatusBadge status={request.status} />
      </div>
      <p>{request.when}</p>
      {request.ondalName && <p>{request.ondalName} 온달이 함께해요.</p>}
      {request.status === 'moving' && request.etaAt && (
        <p className="text-2xl font-bold">{etaText(request.etaAt)}</p>
      )}
      <StatusTimeline times={request.times} />
    </Screen>
  )
}
