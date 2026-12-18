import { useState } from 'react'
import { BigButton } from '../../components/BigButton'
import { formatDateTime, formatTime } from '../../lib/format'

const STEP = 5
const MIN_MS = 60_000
/** 약속이 이보다 가까우면 지금 기준으로 고른다. */
const NEAR_MS = 60 * MIN_MS
/** 지금 기준일 때 고를 수 있는 가장 먼 시간 */
const MAX_FROM_NOW = 180

/** 약속 시각 기준 보기: 몇 분 전에 도착할지 */
const BEFORE_PRESETS = [
  { minutes: 20, label: '20분 전' },
  { minutes: 10, label: '10분 전' },
  { minutes: 0, label: '약속 시각' },
]
/** 지금 기준 보기: 몇 분 뒤에 도착할지 */
const NOW_PRESETS = [10, 20, 30, 60]

interface Props {
  /** 요청의 약속 시각. 없으면 지금 기준으로만 고른다. */
  scheduledAt: string | null
  /** 이미 출발했으면 지금 기준 */
  moving: boolean
  submitLabel: string
  pending: boolean
  onSubmit: (etaAt: string) => void
}

/**
 * 도착 예정 시각을 고른다.
 * 수락할 때는 약속 시각 기준이다. 내일 요청을 오늘 수락할 수 있어야 하기 때문이다.
 * 이동 중이거나 약속이 1시간 안이면 지금 기준이다. 지난 시각은 고를 수 없다.
 */
export function EtaPicker({ scheduledAt, moving, submitLabel, pending, onSubmit }: Props) {
  const scheduledMs = scheduledAt ? Date.parse(scheduledAt) : NaN
  const byAppointment = !moving && Number.isFinite(scheduledMs) && scheduledMs - Date.now() > NEAR_MS
  // 약속 기준이면 '약속 몇 분 전', 지금 기준이면 '지금부터 몇 분 뒤'
  const [minutes, setMinutes] = useState(byAppointment ? 10 : 20)

  const etaMs = byAppointment ? scheduledMs - minutes * MIN_MS : Date.now() + minutes * MIN_MS
  const earlier = byAppointment ? minutes + STEP : minutes - STEP
  const later = byAppointment ? minutes - STEP : minutes + STEP
  const canEarlier = byAppointment
    ? scheduledMs - earlier * MIN_MS > Date.now()
    : earlier >= STEP
  const canLater = byAppointment ? later >= 0 : later <= MAX_FROM_NOW
  const stepClass = 'size-16 rounded-2xl border-2 border-gray-400 text-3xl disabled:opacity-40'
  const presets = byAppointment
    ? BEFORE_PRESETS
    : NOW_PRESETS.map((preset) => ({ minutes: preset, label: `${preset}분` }))

  return (
    <section className="grid gap-4 rounded-2xl border-2 border-gray-300 p-5">
      <h2 className="font-bold">언제쯤 도착하세요?</h2>
      <div className={`grid gap-2 ${byAppointment ? 'grid-cols-3' : 'grid-cols-4'}`}>
        {presets.map((preset) => (
          <button
            key={preset.minutes}
            type="button"
            aria-pressed={minutes === preset.minutes}
            className={`min-h-14 rounded-xl border-2 ${minutes === preset.minutes ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-400'}`}
            onClick={() => setMinutes(preset.minutes)}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="5분 빨리"
          className={stepClass}
          disabled={!canEarlier}
          onClick={() => setMinutes(earlier)}
        >
          −
        </button>
        <p aria-live="polite" className="text-center">
          {byAppointment
            ? `${formatDateTime(new Date(scheduledMs).toISOString())} 약속`
            : `${minutes}분 뒤`}
          <br />
          <b className="text-2xl">{formatTime(etaMs)}</b>
        </p>
        <button
          type="button"
          aria-label="5분 늦게"
          className={stepClass}
          disabled={!canLater}
          onClick={() => setMinutes(later)}
        >
          +
        </button>
      </div>
      <BigButton
        disabled={pending || etaMs <= Date.now()}
        onClick={() => onSubmit(new Date(etaMs).toISOString())}
      >
        {submitLabel}
      </BigButton>
    </section>
  )
}
