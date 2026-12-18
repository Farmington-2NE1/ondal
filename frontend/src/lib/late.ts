import type { HelpRequest } from '../types'

const LATE_MS = 10 * 60_000

/** 도착 예정 시각이 10분 넘게 지났는데 아직 이동 중인지 */
export function isLate({ status, etaAt }: HelpRequest): boolean {
  return status === 'moving' && etaAt !== null && Date.now() - Date.parse(etaAt) > LATE_MS
}
