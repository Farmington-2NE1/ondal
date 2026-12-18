import { getMetrics } from '../../api/center'
import { useLive } from '../../hooks/useLive'
import { formatDuration } from '../../lib/format'
import type { Metric } from '../../types'

const UNMEASURED = '미측정'

const average = ({ average_ms }: Metric) =>
  average_ms === null ? UNMEASURED : formatDuration(average_ms)

/** 서버가 시연 중에 실제로 잰 성과지표. 미리 넣어 둔 예시 요청은 빠져 있다. */
export function MetricsCard() {
  const { data, error } = useLive('kpi', (signal) => getMetrics({ signal }))
  const rows = data && [
    {
      label: '평균 요청서 생성',
      value: average(data.draft),
      detail: `말하기 시작부터 · ${data.draft.count}건`,
    },
    {
      label: '평균 추천까지',
      value: average(data.recommend),
      detail: `요청 확정부터 · ${data.recommend.count}건`,
    },
    {
      label: '평균 수락까지',
      value: average(data.accept),
      detail: `요청 확정부터 · ${data.accept.count}건`,
    },
    {
      label: '완료율',
      value:
        data.completion_rate === null ? UNMEASURED : `${Math.round(data.completion_rate * 100)}%`,
      detail: `완료 ${data.done} · 취소 ${data.canceled} · 진행 중 ${data.ongoing}`,
    },
  ]

  return (
    <section className="grid gap-4 rounded-2xl border-2 border-gray-400 p-5">
      <h2 className="font-bold">성과지표</h2>
      {!rows && <p className="text-xl">{error ? '성과지표를 불러오지 못했어요.' : '불러오고 있어요…'}</p>}
      {rows && (
        <dl className="grid gap-4">
          {rows.map(({ label, value, detail }) => (
            <div key={label} className="grid grid-cols-[1fr_auto] items-center gap-x-3">
              <dt className="text-xl">{label}</dt>
              <dd className="row-span-2 font-bold">{value}</dd>
              <dd className="text-lg text-gray-700">{detail}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
