import { formatTime } from '../../lib/format'
import type { RequestDetail, RequestStatus } from '../../types'
import { StatusBadge } from '../StatusBadge'
import { StatusTimeline } from '../StatusTimeline'
import { CancelRequest, NoShowCard } from './CancelRequest'
import { OndalInfo } from './OndalInfo'
import { RequestCard } from './RequestCard'

/** 온달을 고른 뒤의 진행 상황을 한 문장으로 */
export function progressText({ status, eta_at, ondal }: RequestDetail): string {
  const name = ondal ? `${ondal.name}님` : '온달'
  const late = eta_at !== null && Date.parse(eta_at) < Date.now()
  const eta =
    eta_at === null
      ? ''
      : late
        ? ` ${formatTime(eta_at)} 도착 예정이었는데 조금 늦어지고 있어요.`
        : ` ${formatTime(eta_at)}쯤 도착해요.`
  switch (status) {
    case 'waiting':
      return `${name}의 대답을 기다리고 있어요.`
    case 'accepted':
      return `${name}이 도와드리기로 했어요.${eta}`
    case 'moving':
      return `${name}이 오고 있어요.${eta}`
    case 'arrived':
      return `${name}이 도착했어요.`
    case 'done':
      return '도움이 끝났어요.'
    default:
      return '요청이 취소됐어요.'
  }
}

interface Props {
  request: RequestDetail
  /** 늦음 경고에 쓴다. 아직 못 받았으면 null */
  status: RequestStatus | null
  onChanged: () => void
  visit_token?: string
}

/** 온달을 고른 뒤의 화면 내용 */
export function RequestProgress({ request, status, onChanged, visit_token }: Props) {
  return (
    <>
      <p
        role="status"
        className="t-title rounded-card border-4 border-primary bg-primary-tint p-4 text-center font-bold text-ink"
      >
        {progressText(request)}
      </p>
      {status?.no_show_warning && (
        <NoShowCard request={request} onChanged={onChanged} visit_token={visit_token} />
      )}
      {request.ondal && (
        <section className="rounded-card border-4 border-line bg-card p-5">
          <OndalInfo ondal={request.ondal} />
        </section>
      )}
      <StatusTimeline times={request.times} />
      <RequestCard request={request} badge={<StatusBadge status={request.status} />} />
      <CancelRequest request={request} onChanged={onChanged} visit_token={visit_token} />
    </>
  )
}
