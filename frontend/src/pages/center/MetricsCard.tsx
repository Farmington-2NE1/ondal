import { getMetrics } from '../../api/center'
import { useLive } from '../../hooks/useLive'
import { formatDuration } from '../../lib/format'

/** 시연 중에 실제로 잰 성과지표 */
export function MetricsCard() {
  const { data } = useLive(getMetrics)
  if (!data) return null

  const { draft, accept, done, canceled, ongoing } = data
  const finished = done + canceled
  const rows = [
    {
      label: '평균 요청서 생성',
      value: draft.averageMs === null ? '–' : formatDuration(draft.averageMs),
      detail: `말하기 시작부터 · ${draft.count}건`,
    },
    {
      label: '평균 수락까지',
      value: accept.averageMs === null ? '–' : formatDuration(accept.averageMs),
      detail: `요청 확정부터 · ${accept.count}건`,
    },
    {
      label: '완료율',
      value: finished ? `${Math.round((done / finished) * 100)}%` : '–',
      detail: `완료 ${done} · 취소 ${canceled} · 진행 중 ${ongoing}`,
    },
  ]

  return (
    <section className="grid gap-4 rounded-2xl border-2 border-gray-300 p-5">
      <h2 className="font-bold">성과지표</h2>
      <dl className="grid gap-4">
        {rows.map(({ label, value, detail }) => (
          <div key={label} className="grid grid-cols-[1fr_auto] items-center gap-x-3">
            <dt>{label}</dt>
            <dd className="row-span-2 text-3xl font-bold">{value}</dd>
            <dd className="text-base text-gray-600">{detail}</dd>
          </div>
        ))}
      </dl>
      <p className="text-base text-gray-600">
        이 기기에서 시연하며 잰 값이에요. 요청서는 실제 AI 대신 모의 규칙으로 만들어요.
      </p>
    </section>
  )
}
