import { useState } from 'react'
import { useAction } from '../hooks/useAction'
import { useSpeak } from '../hooks/useSpeak'
import type { Consent, Role } from '../types'
import { BigButton } from './BigButton'
import { CheckField } from './fields'
import { ErrorText } from './messages'
import { Screen } from './Screen'

const CONSENT_VERSION = 'demo-v1'
const MESSAGE = '도움을 이어 드리려면 동의가 필요해요. 읽어 보고 눌러 주세요.'

type Item = Exclude<keyof Consent, 'version'>

// 임시 문구다. 실제 서비스 전에 정식 약관으로 바꾼다.
const TEXT: Record<Item, string> = {
  privacy: '이름, 주소, 연락처를 도움을 잇는 데 써요',
  matching_share: '도움을 주고받을 분에게 필요한 정보를 알려요',
  location_activity: '위치와 활동 기록을 남겨요',
  notify: '진행 상황을 알림으로 받아요',
}

interface Props {
  role: Role
  onBack?: () => void
  /** 가입(register, joinByVisit)이나 동의 저장(saveConsent) */
  onSubmit: (consent: Consent) => Promise<unknown>
}

/** 개인정보 동의. 온달은 위치·활동 기록도 필수다. */
export function ConsentForm({ role, onBack, onSubmit }: Props) {
  const items: { key: Item; required: boolean }[] = [
    { key: 'privacy', required: true },
    { key: 'matching_share', required: true },
    ...(role === 'ondal' ? [{ key: 'location_activity' as const, required: true }] : []),
    { key: 'notify', required: false },
  ]
  const [agreed, setAgreed] = useState<Item[]>([])
  const { run, pending, error } = useAction()
  useSpeak(MESSAGE)

  const all = agreed.length === items.length
  const ready = items.every(({ key, required }) => !required || agreed.includes(key))

  function submit() {
    void run(() =>
      onSubmit({
        privacy: agreed.includes('privacy'),
        matching_share: agreed.includes('matching_share'),
        location_activity: agreed.includes('location_activity'),
        notify: agreed.includes('notify'),
        version: CONSENT_VERSION,
      }),
    )
  }

  return (
    <Screen title="동의해 주세요" onBack={onBack}>
      <p>{MESSAGE}</p>
      {items.map(({ key, required }) => (
        <CheckField
          key={key}
          checked={agreed.includes(key)}
          onChange={(checked) =>
            setAgreed(checked ? [...agreed, key] : agreed.filter((other) => other !== key))
          }
        >
          <b>{required ? '[필수]' : '[선택]'}</b> {TEXT[key]}
        </CheckField>
      ))}
      <BigButton
        tone="plain"
        aria-pressed={all}
        onClick={() => setAgreed(all ? [] : items.map(({ key }) => key))}
      >
        {all ? '모두 동의함 ✓' : '모두 동의'}
      </BigButton>
      <ErrorText text={error} />
      <BigButton className="min-h-24 text-3xl" disabled={pending || !ready} onClick={submit}>
        시작하기
      </BigButton>
    </Screen>
  )
}
