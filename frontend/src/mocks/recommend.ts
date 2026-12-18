import { distanceKm } from '../lib/distance'
import { CATEGORY_LABEL, type HelpRequest, type Ondal, type Place, type Recommendation } from '../types'

const RADIUS_KM = 3

/** 추천 AI를 흉내 낸다. 특기, 온달 지수, 거리로 점수를 매겨 최대 세 명을 고른다. */
export function recommend(home: Place, request: HelpRequest, ondals: Ondal[]): Recommendation[] {
  const needsCar = request.needsCar || request.category === 'ride'
  return ondals
    .map((ondal) => {
      const distance = distanceKm(home, ondal)
      const skilled = ondal.skills.includes(request.category)
      const extraSkilled =
        request.extraCategory !== null && ondal.skills.includes(request.extraCategory)
      const score =
        (skilled ? 50 : 0) +
        (extraSkilled ? 10 : 0) +
        ondal.ondalIndex * 0.5 - distance * 20
      return { ondal, distance, skilled, score }
    })
    .filter((c) => c.ondal.available && c.distance <= RADIUS_KM && (!needsCar || c.ondal.hasCar))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ ondal, distance, skilled }) => {
      const reasons = [
        skilled && `${CATEGORY_LABEL[request.category]} 경험이 있어요`,
        needsCar && '차로 모실 수 있어요',
        `지금까지 ${ondal.helpCount}번 도왔어요`,
      ]
      return { ondal, distanceKm: distance, reason: reasons.filter(Boolean).slice(0, 2).join(', ') }
    })
}
