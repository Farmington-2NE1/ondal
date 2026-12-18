import { useNavigate, useParams } from 'react-router'
import { getSharedRequest } from '../../api/requests'
import { LinkProblem } from '../../components/care/LinkProblem'
import { CONDITION_LABEL } from '../../components/care/shared'
import { Notice } from '../../components/Notice'
import { Screen } from '../../components/Screen'
import { StatusBadge } from '../../components/StatusBadge'
import { StatusTimeline } from '../../components/StatusTimeline'
import { useLive } from '../../hooks/useLive'
import { formatDateTime } from '../../lib/format'
import { CATEGORY_LABEL } from '../../types'

/** 공유 링크로 들어온 사람이 로그인 없이 보는 읽기 전용 화면 */
export function SharePage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const {
    data: request,
    error,
    refresh,
  } = useLive(token, (signal) => getSharedRequest(token, { signal }))

  if (!request) {
    return (
      <LinkProblem
        error={error}
        text="볼 수 없는 링크예요. 보내 주신 분께 다시 확인해 주세요."
        onRetry={refresh}
      />
    )
  }
  const { status, eta_at } = request
  return (
    <Screen title="도움 진행 상황" onBack={() => (window.history.length <= 1 ? navigate('/') : navigate(-1))}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="t-title font-bold">{CATEGORY_LABEL[request.category]}</h2>
        <StatusBadge status={status} />
      </div>
      <p className="t-body">{formatDateTime(request.scheduled_at)}</p>
      {request.ondal_display_name && (
        <p className="t-body">
          {request.ondal_display_name} 온달이 함께해요.
          {request.badges.length > 0 && ` (${request.badges.join(', ')})`}
        </p>
      )}
      {(status === 'accepted' || status === 'moving') && eta_at && (
        <Notice>{formatDateTime(eta_at)} 도착 예정이에요.</Notice>
      )}
      <StatusTimeline times={request.times} />
      {request.condition && (
        <p className="t-body">어르신 상태: {CONDITION_LABEL[request.condition]}</p>
      )}
      {error && <Notice warn>연결이 잠시 끊겼어요. 마지막으로 받은 내용이에요.</Notice>}
    </Screen>
  )
}
