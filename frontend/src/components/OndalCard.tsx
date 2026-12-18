import { formatDistance } from '../lib/format'
import type { Ondal } from '../types'

interface Props {
  ondal: Ondal
  distanceKm?: number
  reason?: string
}

/** 온달 소개. 사진은 데이터셋이 들어오기 전까지 이름 첫 글자로 대신한다. */
export function OndalCard({ ondal, distanceKm, reason }: Props) {
  return (
    <div className="flex items-start gap-4 text-left">
      <span
        aria-hidden
        className="grid size-16 shrink-0 place-items-center rounded-full bg-gray-200 text-2xl font-bold"
      >
        {ondal.name[0]}
      </span>
      <div className="grid gap-1">
        <p className="text-2xl font-bold">{ondal.name}</p>
        <p>
          {distanceKm !== undefined && `${formatDistance(distanceKm)} · `}
          별점 {ondal.ratingAvg.toFixed(1)} · 온달 지수 {ondal.ondalIndex}
        </p>
        <p className="text-gray-600">{reason ?? ondal.intro}</p>
      </div>
    </div>
  )
}
