// 어느 기기에서 열어도 한국 시각으로 보여 준다.
const timeZone = 'Asia/Seoul'

/** 오전 10:00 */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone })
}

/** 12월 19일 토요일 오전 10:00 */
export function formatDateTime(iso: string): string {
  const date = new Date(iso).toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
    timeZone,
  })
  return `${date} ${formatTime(iso)}`
}

/** 어림한 거리. 100m 안쪽, 약 360m, 약 1.2km */
export function formatDistance(km: number): string {
  if (km < 0.1) return '100m 안쪽'
  return km < 0.995 ? `약 ${Math.round(km * 100) * 10}m` : `약 ${km.toFixed(1)}km`
}

/** 한국 시각의 날짜와 시각. { date: '2026-12-19', time: '10:00' } */
export function toKoreanParts(iso: string | number): { date: string; time: string } {
  const [date, time] = new Date(iso)
    .toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone })
    .split(' ')
  return { date, time }
}

export const fromKoreanParts = (date: string, time: string) => `${date}T${time}:00+09:00`

/** 1시간 30분 */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours && `${hours}시간`, rest && `${rest}분`].filter(Boolean).join(' ')
}

/** 3.2초, 2분 5초 */
export function formatDuration(ms: number): string {
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}초`
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`
}
