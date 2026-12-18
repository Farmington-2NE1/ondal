import type { Dong, Location } from '../types'
import { getDemoMeta } from './auth'

/** 고를 수 있는 동 (META-DEMO) */
export async function listDongs(): Promise<Dong[]> {
  return (await getDemoMeta()).dongs
}

/**
 * 고른 동과 나머지 주소를 Location으로 만든다. 좌표는 동의 대표점이라 정밀하지 않다.
 * 집이 아닌 곳처럼 위치를 모르면 known을 false로 해서 좌표를 비운다.
 */
export function resolveAddress(
  dong: Dong,
  detail: string,
  { mode = 'in_person', known = true }: { mode?: Location['mode']; known?: boolean } = {},
): Location {
  return {
    dong_code: dong.code,
    address: `${dong.name} ${detail.trim()}`.trim(),
    lat: known ? dong.lat : null,
    lng: known ? dong.lng : null,
    coordinate_source: known ? dong.coordinate_source : 'unknown',
    mode,
  }
}
