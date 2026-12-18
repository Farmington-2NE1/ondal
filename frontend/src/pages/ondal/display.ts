import type { RequestDetail } from '../../types'

const MINUTE = 60_000

export function isOngoing({ status }: RequestDetail): boolean {
  return status === 'accepted' || status === 'moving' || status === 'arrived'
}

/** 두 요청의 [시작, 종료) 시간이 겹치는지. 안내용이며 최종 판정은 서버가 한다. */
export function overlaps(a: RequestDetail, b: RequestDetail): boolean {
  const start = (r: RequestDetail) => Date.parse(r.scheduled_at)
  const end = (r: RequestDetail) => start(r) + r.duration_minutes * MINUTE
  return start(a) < end(b) && start(b) < end(a)
}
