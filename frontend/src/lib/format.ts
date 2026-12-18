import { CANCEL_REASON_LABEL, type Elder, type RequestDetail } from '../types'

export function formatTime(value: string | number): string {
  return new Date(value).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })
}

export function formatDateTime(value: string): string {
  const date = new Date(value).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })
  return `${date} ${formatTime(value)}`
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 100) * 10}m` : `${km.toFixed(1)}km`
}

/** 3.2초, 2분 5초 */
export function formatDuration(ms: number): string {
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}초`
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`
}

/** 박순자 → 박○자 */
export function maskName(name: string): string {
  return name.length < 2 ? name : name[0] + '○' + name.slice(2)
}

export function homeLabel(elder: Elder): string {
  return `어르신 댁 (${elder.address})`
}

/** 누가 대신 신청했는지. 어르신이 직접 했으면 null */
export function proxyText({ requestedBy, visit }: RequestDetail): string | null {
  switch (requestedBy) {
    case 'guardian':
      return '보호자가 대신 신청했어요.'
    case 'center':
      return '주민센터에서 대신 신청했어요.'
    case 'applicant':
      return `${visit?.applicant.name}님(${visit?.applicant.relation})이 신청했어요.`
    default:
      return null
  }
}

/** 누가 왜 취소했는지. 취소되지 않았으면 빈 글 */
export function cancelText({ cancel, times, ondal, visit }: RequestDetail): string {
  if (!cancel) return ''
  if (cancel.reason === 'late') return '온달이 늦어서 다른 온달을 골랐어요.'
  const reason = cancel.reason ? ` (사유: ${CANCEL_REASON_LABEL[cancel.reason]})` : ''
  if (times.arrived) return `${ondal?.name}님이 찾아갔지만 만나지 못했어요.${reason}`
  const who = {
    elder: '어르신이',
    guardian: '보호자가',
    center: '주민센터가',
    applicant: `${visit?.applicant.name}님이`,
    ondal: `${ondal?.name}님이`,
  }[cancel.by]
  return `${who} 요청을 취소했어요.${reason}`
}

/** 도착 예정 안내. 시각이 지났으면 늦어진다고 알린다. */
export function etaText(etaAt: string): string {
  return Date.now() > Date.parse(etaAt)
    ? `${formatTime(etaAt)} 도착 예정이었는데 조금 늦어지고 있어요`
    : `${formatTime(etaAt)}쯤 도착해요`
}
