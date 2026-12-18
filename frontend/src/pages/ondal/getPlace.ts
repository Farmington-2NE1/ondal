import type { ArriveInput } from '../../api/requests'

const TIMEOUT_MS = 5000

/** 지금 위치. 권한이 없거나 늦어지면 null을 돌려줘서 도착 확인을 막지 않는다. */
export function getPlace(): Promise<ArriveInput['place']> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    // 권한 창에 답하지 않으면 브라우저의 timeout이 시작되지 않아 따로 잰다.
    setTimeout(() => resolve(null), TIMEOUT_MS)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      () => resolve(null),
      { timeout: TIMEOUT_MS },
    )
  })
}
