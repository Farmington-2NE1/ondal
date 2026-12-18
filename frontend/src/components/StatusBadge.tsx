import { STATUS_LABEL, type Status } from '../types'

const COLOR: Record<Status, string> = {
  waiting: 'border-line bg-card text-ink',
  accepted: 'border-primary bg-primary-tint text-ink',
  moving: 'border-primary-pressed bg-primary text-ink',
  arrived: 'border-primary-pressed bg-primary-strong text-white',
  done: 'border-ink bg-ink text-white',
  canceled: 'border-sub bg-white text-sub',
}

const UNKNOWN = 'border-sub bg-white text-sub'

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`t-small shrink-0 rounded-full border-4 px-3 py-0.5 font-bold ${COLOR[status] ?? UNKNOWN}`}
    >
      {STATUS_LABEL[status] ?? '확인 중'}
    </span>
  )
}
