import { useState } from 'react'
import { useNavigate } from 'react-router'
import { listDongStats } from '../../api/center'
import { BigButton } from '../../components/BigButton'
import { Loading, RetryMessage } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'
import { CATEGORY_LABEL, type DongStat } from '../../types'

/** 동별 고령 1인가구와 요청 수를 견주어 도움이 덜 닿은 동네를 찾는다. */
export function DongStats({ onBack }: { onBack: () => void }) {
  const { data, failed, refresh } = useLive(listDongStats)
  const [openDong, setOpenDong] = useState<string | null>(null)

  if (!data) {
    return (
      <Screen title="사각지대 동네" onBack={onBack}>
        {failed ? (
          <RetryMessage text="통계를 불러오지 못했어요." onRetry={refresh} />
        ) : (
          <Loading />
        )}
      </Screen>
    )
  }

  const longest = Math.max(1, ...data.stats.map((stat) => stat.householdsPerRequest ?? 0))
  return (
    <Screen title="사각지대 동네" onBack={onBack}>
      <div className="grid gap-1">
        <h2 className="font-bold">요청 1건당 고령 1인가구 수</h2>
        <p className="text-gray-600">막대가 길수록 혼자 사는 어르신에 비해 요청이 적은 동네예요.</p>
      </div>
      <ul className="grid gap-3">
        {data.stats.map((stat) => (
          <DongRow
            key={stat.dong}
            stat={stat}
            longest={longest}
            open={stat.dong === openDong}
            onToggle={() => setOpenDong(stat.dong === openDong ? null : stat.dong)}
          />
        ))}
      </ul>
      <p className="text-gray-600">{data.year}년 기준. 실제 통계가 들어오기 전의 임시 숫자예요.</p>
    </Screen>
  )
}

interface DongRowProps {
  stat: DongStat
  longest: number
  open: boolean
  onToggle: () => void
}

function DongRow({ stat, longest, open, onToggle }: DongRowProps) {
  const navigate = useNavigate()
  const { dong, households, requests, householdsPerRequest, underserved, categories } = stat
  return (
    <li className="rounded-2xl border-2 border-gray-300">
      <button
        type="button"
        aria-expanded={open}
        className="grid w-full gap-2 rounded-2xl p-5 text-left hover:bg-gray-50"
        onClick={onToggle}
      >
        <span className="flex items-baseline justify-between gap-3">
          <b className="text-2xl">{dong}</b>
          <b>
            {householdsPerRequest === null
              ? '요청 없음'
              : `${Math.round(householdsPerRequest).toLocaleString()}가구`}
          </b>
        </span>
        {householdsPerRequest !== null && (
          <span
            aria-hidden
            className={`block h-3 rounded-r ${underserved ? 'bg-orange-600' : 'bg-gray-400'}`}
            style={{ width: `${(householdsPerRequest / longest) * 100}%` }}
          />
        )}
        {underserved && <span className="font-bold">⚠ 먼저 살필 동네</span>}
        <span className="text-gray-600">
          고령 1인가구 {households.toLocaleString()} · 요청 {requests.toLocaleString()}건
        </span>
      </button>
      {open && (
        <div className="grid gap-4 p-5 pt-0">
          {categories.length > 0 && (
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t-2 border-gray-200 pt-4">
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
          <BigButton onClick={() => navigate(`/visit?dong=${encodeURIComponent(dong)}`)}>
            {dong}에 첫 방문 도움 신청
          </BigButton>
        </div>
      )}
    </li>
  )
}
