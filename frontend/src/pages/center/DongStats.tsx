import { useEffect, useState } from 'react'
import { listDongs } from '../../api/address'
import { listDongStats } from '../../api/center'
import { Loading, RetryMessage } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'
import { CATEGORY_LABEL, type DashboardOverview, type Dong, type DongStat } from '../../types'
import { DongMap } from './DongMap'

const SOURCE_LABEL: Record<DashboardOverview['data_source'], string> = {
  public: '공공데이터',
  csv: '저장해 둔 공공데이터(CSV)',
  demo: '시연용 예시 숫자',
}

/** 동별 고령 1인가구와 요청 수를 견주어 도움이 덜 닿은 동네를 찾는다. */
export function DongStats({ onBack }: { onBack: () => void }) {
  const { data, error, refresh } = useLive('dong-stats', (signal) => listDongStats({ signal }))
  const [dongs, setDongs] = useState<Dong[]>([])
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    // 지도에 쓸 위치. 못 불러오면 지도 없이 목록만 보여 준다.
    listDongs().then(setDongs, () => {})
  }, [])

  if (!data) {
    return (
      <Screen title="사각지대 동네" onBack={onBack}>
        {error ? (
          <RetryMessage text="통계를 불러오지 못했어요." onRetry={refresh} />
        ) : (
          <Loading />
        )}
      </Screen>
    )
  }

  const toggle = (dong_code: string) => setSelected(dong_code === selected ? null : dong_code)
  const longest = Math.max(1, ...data.stats.map((stat) => stat.households_per_request ?? 0))
  return (
    <Screen title="사각지대 동네" onBack={onBack}>
      <DongMap
        stats={data.stats}
        dongs={dongs}
        facilities={data.facilities}
        selected={selected}
        onSelect={toggle}
      />
      <div className="grid gap-1">
        <h2 className="font-bold">요청 1건당 고령 1인가구 수</h2>
        <p className="text-xl">막대가 길수록 혼자 사는 어르신에 비해 요청이 적은 동네예요.</p>
      </div>
      <ul className="grid gap-3">
        {data.stats.map((stat) => (
          <DongRow
            key={stat.dong_code}
            stat={stat}
            longest={longest}
            facilities={data.facilities.filter(({ dong_code }) => dong_code === stat.dong_code)}
            open={stat.dong_code === selected}
            onToggle={() => toggle(stat.dong_code)}
          />
        ))}
      </ul>
      <p className="text-xl text-gray-700">
        출처: {SOURCE_LABEL[data.data_source]} · {data.year}년 기준 · {data.dataset_version}
      </p>
    </Screen>
  )
}

interface DongRowProps {
  stat: DongStat
  longest: number
  facilities: DashboardOverview['facilities']
  open: boolean
  onToggle: () => void
}

function DongRow({ stat, longest, facilities, open, onToggle }: DongRowProps) {
  const { name, households, requests, households_per_request, underserved, categories } = stat
  return (
    <li className={`rounded-2xl border-2 ${open ? 'border-gray-900' : 'border-gray-400'}`}>
      <button
        type="button"
        aria-expanded={open}
        className="grid w-full gap-2 rounded-2xl p-5 text-left"
        onClick={onToggle}
      >
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <b>{name}</b>
          <b>
            {households_per_request === null
              ? '요청 없음'
              : `${Math.round(households_per_request).toLocaleString()}가구`}
          </b>
        </span>
        {households_per_request !== null && (
          <span
            aria-hidden
            className={`block h-3 rounded-r ${underserved ? 'bg-orange-700' : 'bg-gray-500'}`}
            style={{ width: `${(households_per_request / longest) * 100}%` }}
          />
        )}
        {underserved && <span className="text-xl font-bold">⚠ 먼저 살필 동네</span>}
        <span className="text-xl text-gray-700">
          고령 1인가구 {households.toLocaleString()} · 요청 {requests.toLocaleString()}건
        </span>
      </button>
      {open && (
        <div className="grid gap-3 p-5 pt-0 text-xl">
          {requests > 0 && (
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t-2 border-gray-300 pt-4">
              {categories.map(({ category, count }) => (
                <div key={category} className="contents">
                  <dt>{CATEGORY_LABEL[category]}</dt>
                  <dd>
                    {count}건 ({Math.round((count / requests) * 100)}%)
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <p>
            복지시설:{' '}
            {facilities.length ? facilities.map((facility) => facility.name).join(', ') : '없음'}
          </p>
        </div>
      )}
    </li>
  )
}
