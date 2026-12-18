import { useState } from 'react'
import { BigButton } from '../../components/BigButton'
import { Notice } from '../../components/Notice'
import { formatDateTime, formatTime } from '../../lib/format'

const MINUTE = 60_000
const STEP = 5 * MINUTE
/** 약속이 이보다 가까우면 약속 시각 대신 지금을 기준으로 보기를 준다. */
const NEAR = 60 * MINUTE
const MAX_FROM_NOW = 180 * MINUTE

interface Props {
  scheduledAt: string
  /** 이미 출발했으면 약속 시각이 아니라 지금을 기준으로 고른다. */
  fromNow?: boolean
  submitLabel: string
  pending: boolean
  onSubmit: (etaAt: string) => void
}

/** 도착 예정 시각(필수)을 고른다. 고르기 전이거나 이미 지난 시각이면 보낼 수 없다. */
export function EtaPicker({
  scheduledAt,
  fromNow = false,
  submitLabel,
  pending,
  onSubmit,
}: Props) {
  // 몇 분 전/뒤가 아니라 고른 시각 자체를 둔다. 화면을 오래 켜 두어도 고른 시각이 바뀌지 않는다.
  const [eta, setEta] = useState<number | null>(null)

  const now = Date.now()
  const scheduled = Date.parse(scheduledAt)
  const nextMinute = Math.ceil(now / MINUTE) * MINUTE
  const presets =
    !fromNow && scheduled - now > NEAR
      ? [
          { label: '20분 전', at: scheduled - 20 * MINUTE },
          { label: '10분 전', at: scheduled - 10 * MINUTE },
          { label: '약속 시각', at: scheduled },
        ]
      : [10, 20, 30].map((m) => ({ label: `${m}분 뒤`, at: nextMinute + m * MINUTE }))
  const latest = Math.max(scheduled, now + MAX_FROM_NOW)
  const past = eta !== null && eta <= now
  const stepClass =
    't-title grid size-16 place-items-center rounded-btn border-2 border-primary bg-white font-bold text-primary-pressed disabled:opacity-40'

  return (
    <section className="t-body grid gap-4 break-keep rounded-card border border-line shadow-card bg-card p-5">
      <h2 className="t-btn font-bold">언제쯤 도착하세요?</h2>
      <p>약속은 {formatDateTime(scheduledAt)}이에요.</p>
      <div className="grid grid-cols-3 gap-2">
        {presets.map(({ label, at }) => (
          <button
            key={label}
            type="button"
            aria-pressed={eta === at}
            disabled={pending}
            className={`t-btn min-h-[56px] rounded-btn border-2 px-1 font-bold ${eta === at ? 'border-primary bg-primary-soft text-ink ring-2 ring-primary-pressed' : 'border-line bg-white text-primary-pressed'}`}
            onClick={() => setEta(at)}
          >
            {label}
          </button>
        ))}
      </div>
      {eta !== null && (
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="5분 빨리"
            className={stepClass}
            disabled={pending || eta - STEP <= now}
            onClick={() => setEta(eta - STEP)}
          >
            −
          </button>
          <p aria-live="polite" className="text-center font-bold">
            {formatTime(new Date(eta).toISOString())} 도착
          </p>
          <button
            type="button"
            aria-label="5분 늦게"
            className={stepClass}
            disabled={pending || eta + STEP > latest}
            onClick={() => setEta(eta + STEP)}
          >
            +
          </button>
        </div>
      )}
      {past && (
        <Notice role="alert" warn>
          이미 지난 시각이에요. 다시 골라 주세요.
        </Notice>
      )}
      {eta !== null && !past && eta > scheduled && <Notice warn>약속 시각보다 늦어요.</Notice>}
      <BigButton
        disabled={pending || eta === null || past}
        onClick={() => {
          // 누르는 순간에 다시 확인한다. 최종 검증은 서버가 한다.
          if (eta !== null && eta > Date.now()) onSubmit(new Date(eta).toISOString())
        }}
      >
        {eta === null ? '도착 시각을 먼저 골라 주세요' : submitLabel}
      </BigButton>
    </section>
  )
}
