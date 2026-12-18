import { formatDistance } from '../lib/format'
import type { OndalCard as OndalCardData } from '../types'

interface Props {
  ondal: OndalCardData
  distanceKm?: number
  /** 추천 이유. 없으면 소개를 보여 준다. */
  reasons?: string[]
  badges?: string[]
}

export function OndalCard({ ondal, distanceKm, reasons, badges = [] }: Props) {
  const rating = ondal.rating_count > 0 ? `별점 ${ondal.rating_avg.toFixed(1)}` : '아직 평가 없음'
  return (
    <div className="flex items-center gap-4 break-keep text-left">
      {ondal.photo_url ? (
        <img
          src={ondal.photo_url}
          alt=""
          className="size-16 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="grid size-16 shrink-0 place-items-center rounded-full bg-primary-soft text-xl font-extrabold text-primary-pressed"
        >
          {ondal.name[0]}
        </span>
      )}
      <div className="grid gap-1">
        <p className="text-2xl font-bold text-ink">{ondal.name}</p>
        <p className="t-body">
          {distanceKm !== undefined && `${formatDistance(distanceKm)} · `}
          {rating} · 온달 지수 {ondal.ondal_index}
        </p>
        <p className="t-body text-sub">{reasons?.length ? reasons.join(', ') : ondal.intro}</p>
        {badges.length > 0 && <p className="t-body text-sub">{badges.join(' · ')}</p>}
      </div>
    </div>
  )
}
