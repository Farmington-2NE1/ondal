import type { Condition, RequestDetail, Senior, SeniorSummary } from '../../types'

/** care 화면들이 함께 쓰는 문구와 작은 함수 */

export const RELATIONS = ['자녀', '배우자', '친척', '이웃', '복지관', '주민센터', '기타'].map(
  (relation) => ({ value: relation, label: relation }),
)

/** 30~180분 */
export const DURATIONS = [30, 60, 90, 120, 150, 180].map((minutes) => ({
  value: String(minutes),
  label: `${minutes}분`,
}))

export const CONDITION_LABEL: Record<Condition, string> = {
  normal: '평소와 같아요',
  caution: '조금 걱정돼요',
  danger: '많이 걱정돼요',
}

/** 수락·승인 전에는 서버가 가린 이름(display_name)만 준다. */
export function elderName(senior: Senior | SeniorSummary): string {
  return 'display_name' in senior ? senior.display_name : `${senior.name} 어르신`
}

export function cancelText({ cancel_reason }: RequestDetail): string {
  if (cancel_reason === 'no_show') return '온달이 오지 않아 취소했어요.'
  return '신청하신 분이 취소했어요.'
}

/** datetime-local 값을 한국 시각 ISO로 바꾼다. 지난 시각이면 오류를 낸다. */
export function toScheduledAt(local: string): string {
  const iso = `${local}:00+09:00`
  if (!local || !(Date.parse(iso) > Date.now())) {
    throw new Error('언제 필요한지 지금 이후의 시각으로 골라 주세요.')
  }
  return iso
}

/** crypto.randomUUID는 https나 localhost에서만 되어 직접 만든다. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}
