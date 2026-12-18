import { formatTime } from '../lib/format'
import { PROGRESS, STATUS_LABEL, type StatusTimes } from '../types'
import { Icon } from './Icon'

/** 어디까지 진행됐는지 단계별 시각과 함께 보여 준다. */
export function StatusTimeline({ times }: { times: StatusTimes }) {
  // 시각이 찍힌 마지막 단계가 '현재'다. 완료(done)까지 찍혔으면 모두 완료로 보인다.
  const reached = PROGRESS.filter((status) => times[status])
  const current = reached.at(-1)
  const allDone = current === 'done'

  return (
    <ol className="grid">
      {PROGRESS.map((status, index) => {
        const time = times[status]
        const done = Boolean(time) && (allDone || status !== current)
        const now = Boolean(time) && !allDone && status === current
        return (
          <li key={status} className="flex gap-3.5">
            <div className="flex flex-col items-center">
              <span
                aria-hidden
                className={`grid size-8 shrink-0 place-items-center rounded-full border-2 ${
                  done
                    ? 'border-primary-strong bg-primary-strong text-white'
                    : now
                      ? 'border-moving bg-moving text-white'
                      : 'border-line bg-white'
                }`}
              >
                {done && <Icon name="check" className="size-4" />}
              </span>
              {index < PROGRESS.length - 1 && (
                <span
                  aria-hidden
                  className={`w-[3px] flex-1 ${done ? 'bg-primary' : 'bg-line'}`}
                />
              )}
            </div>
            <div className={`min-h-19 pb-4 ${time ? 'text-ink' : 'text-sub'}`}>
              <b className="t-title font-extrabold">{STATUS_LABEL[status]}</b>
              {time && (
                <p className="t-body m-0 text-sub">
                  <time dateTime={time}>{formatTime(time)}</time>
                </p>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
