import { STATUS_LABEL, type Status } from '../types'

const COLOR: Record<Status, string> = {
  waiting: 'bg-wait-bg text-wait-ink',
  accepted: 'bg-primary-soft text-primary-pressed',
  moving: 'bg-info-bg text-info-ink',
  arrived: 'bg-ok-bg text-ok-ink',
  done: 'bg-done text-white',
  canceled: 'bg-wait-bg text-wait-ink',
}

const UNKNOWN = 'bg-wait-bg text-wait-ink'

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`t-small inline-flex shrink-0 items-center justify-center rounded-full px-3 py-1 text-center font-extrabold ${COLOR[status] ?? UNKNOWN}`}
    >
      {STATUS_LABEL[status] ?? '확인 중'}
    </span>
  )
}
