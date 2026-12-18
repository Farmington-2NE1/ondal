import { formatDistance } from '../../lib/format'
import type { OndalCard, Recommendation } from '../../types'

interface Props {
  ondal: OndalCard
  /** 추천받은 온달이면 거리와 추천 이유도 보여 준다 */
  recommendation?: Recommendation
}

/** 온달 소개 */
export function OndalInfo({ ondal, recommendation }: Props) {
  const rating = ondal.rating_count > 0 ? `별점 ${ondal.rating_avg.toFixed(1)}` : '아직 평가 없음'
  const facts = [
    recommendation && formatDistance(recommendation.distance_km),
    rating,
    `온달 지수 ${Math.round(ondal.ondal_index)}`,
  ]
  return (
    <div className="flex items-center gap-4 text-left">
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
        <p className="t-body">{facts.filter(Boolean).join(' · ')}</p>
        {recommendation ? (
          <>
            <p className="t-body">{recommendation.reasons.join(', ')}</p>
            <p className="t-body text-sub">{recommendation.badges.join(', ')}</p>
          </>
        ) : (
          <p className="t-body text-sub">{ondal.intro}</p>
        )}
      </div>
    </div>
  )
}
