import { STATUS_LABEL, type Status } from '../types'

const COLOR: Record<Status, string> = {
  waiting: 'bg-amber-100 text-amber-900',
  accepted: 'bg-sky-100 text-sky-900',
  moving: 'bg-indigo-100 text-indigo-900',
  arrived: 'bg-violet-100 text-violet-900',
  done: 'bg-green-100 text-green-900',
  canceled: 'bg-gray-200 text-gray-800',
}

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`shrink-0 rounded-full px-4 py-1 text-xl font-bold ${COLOR[status] ?? COLOR.canceled}`}>
      {STATUS_LABEL[status] ?? '확인 중'}
    </span>
  )
}
