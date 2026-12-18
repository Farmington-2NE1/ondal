import { formatTime } from '../lib/format'
import { PROGRESS, STATUS_LABEL, type HelpRequest } from '../types'

/** 어디까지 진행됐는지 단계별 시각과 함께 보여 준다. */
export function StatusTimeline({ times }: { times: HelpRequest['times'] }) {
  return (
    <ol className="grid gap-2">
      {PROGRESS.map((status) => {
        const time = times[status]
        return (
          <li key={status} className={`flex gap-3 ${time ? 'font-bold' : 'text-gray-500'}`}>
            <span aria-hidden>{time ? '●' : '○'}</span>
            <span className="flex-1">{STATUS_LABEL[status]}</span>
            {time && <time dateTime={time}>{formatTime(time)}</time>}
          </li>
        )
      })}
    </ol>
  )
}
