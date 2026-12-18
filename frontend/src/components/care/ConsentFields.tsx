import type { Consent } from '../../types'
import { CheckField } from './CheckField'

export const EMPTY_CONSENT: Consent = {
  privacy: false,
  matching_share: false,
  location_activity: false,
  notify: false,
  version: 'demo-v1',
}

/** 온달은 활동 위치 동의도 꼭 필요하다. */
export const hasRequiredConsent = (consent: Consent, needsLocation = false) =>
  consent.privacy && consent.matching_share && (!needsLocation || consent.location_activity)

interface Props {
  value: Consent
  needsLocation?: boolean
  onChange: (value: Consent) => void
}

export function ConsentFields({ value, needsLocation = false, onChange }: Props) {
  const field = (key: Exclude<keyof Consent, 'version'>, text: string) => (
    <CheckField checked={value[key]} onChange={(checked) => onChange({ ...value, [key]: checked })}>
      {text}
    </CheckField>
  )
  return (
    <fieldset className="t-body grid gap-3">
      <legend className="t-btn mb-2 font-bold">동의하기</legend>
      {field('privacy', '(필수) 개인정보를 모으고 쓰는 것에 동의해요.')}
      {field('matching_share', '(필수) 도움을 연결할 때 필요한 정보를 상대에게 보여 줘요.')}
      {needsLocation && field('location_activity', '(필수) 도착 확인에 내 위치를 써요.')}
      {field('notify', '(선택) 소식을 알려 주세요.')}
    </fieldset>
  )
}
