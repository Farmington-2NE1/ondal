import { formatTime } from '../lib/format'
import { PROGRESS, STATUS_LABEL, type StatusTimes } from '../types'
import { Icon } from './Icon'

/** 어디까지 진행됐는지 단계별 시각과 함께 보여 준다. */
export function StatusTimeline({ times }: { times: StatusTimes }) {
  return (
    <ol className="t-body grid gap-2 rounded-card border-4 border-line bg-card p-4">
      {PROGRESS.map((status) => {
        const time = times[status]
        return (
          <li key={status} className={`flex items-center gap-3 ${time ? 'font-bold' : 'text-sub'}`}>
            <span className={time ? 'text-primary-pressed' : 'text-line'}>
              <Icon name="circle" className="size-5" filled={Boolean(time)} />
            </span>
            <span className="flex-1">{STATUS_LABEL[status]}</span>
            {time && <time dateTime={time}>{formatTime(time)}</time>}
          </li>
        )
      })}
    </ol>
  )
}
