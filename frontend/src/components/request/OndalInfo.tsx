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
    <div className="t-body flex items-start gap-4 text-left">
      {ondal.photo_url ? (
        <img
          src={ondal.photo_url}
          alt=""
          className="size-16 shrink-0 rounded-full border-4 border-primary object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="grid size-16 shrink-0 place-items-center rounded-full border-4 border-primary bg-primary-tint font-bold text-ink"
        >
          {ondal.name[0]}
        </span>
      )}
      <div className="grid gap-1">
        <p className="font-bold">{ondal.name}</p>
        <p>{facts.filter(Boolean).join(' · ')}</p>
        {recommendation ? (
          <>
            <p>{recommendation.reasons.join(', ')}</p>
            <p className="text-sub">{recommendation.badges.join(', ')}</p>
          </>
        ) : (
          <p className="text-sub">{ondal.intro}</p>
        )}
      </div>
    </div>
  )
}
