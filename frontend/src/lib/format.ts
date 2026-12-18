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

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 100) * 10}m` : `${km.toFixed(1)}km`
}
