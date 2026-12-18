import dongs from '../mocks/dongs.json'
import type { Place } from '../types'
import { mockResponse } from './mockResponse'

// GET /dongs : 주소를 고를 동 목록
export async function listDongs(): Promise<string[]> {
  return mockResponse(dongs.map((dong) => dong.name))
}

/** 실제로는 서버가 주소로 좌표를 찾는다. 모의에서는 동의 대표 위치를 쓴다. */
export function resolveAddress(dong: string, detail: string): Place & { address: string } {
  const place = dongs.find((candidate) => candidate.name === dong)
  if (!place) throw new Error('사는 동을 골라 주세요.')
  return { address: `${dong} ${detail}`, lat: place.lat, lng: place.lng }
}
