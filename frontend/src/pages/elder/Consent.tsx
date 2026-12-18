import { useState } from 'react'
import { saveConsent } from '../../api/people'
import { BigButton } from '../../components/BigButton'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { useSpeak } from '../../hooks/useSpeak'

// 임시 문구다. 실제 서비스 전에 정식 약관으로 바꾼다.
const ITEMS = [
  { key: 'privacy', required: true, text: '이름, 주소, 연락처를 도움을 연결하는 데 써요' },
  { key: 'share', required: true, text: '내가 고른 온달에게 이름, 주소, 연락처를 알려요' },
  { key: 'notify', required: false, text: '도움 진행 상황을 알림으로 받아요' },
]

export function Consent({ elderId }: { elderId: string }) {
  const [agreed, setAgreed] = useState<string[]>([])
  const { run, pending, error } = useAction()
  useSpeak('도움을 드리려면 동의가 필요해요. 읽어 보시고 동의하시면 눌러 주세요.')

  const all = agreed.length === ITEMS.length
  const ready = ITEMS.every(({ key, required }) => !required || agreed.includes(key))

  return (
    <Screen title="동의해 주세요">
      {ITEMS.map(({ key, required, text }) => (
        <label key={key} className="flex items-center gap-4 rounded-2xl border-2 border-gray-300 p-5">
          <input
            type="checkbox"
            className="size-8 shrink-0"
            checked={agreed.includes(key)}
            onChange={(event) =>
              setAgreed(
                event.target.checked ? [...agreed, key] : agreed.filter((other) => other !== key),
              )
            }
          />
          <span>
            <b>{required ? '[필수]' : '[선택]'}</b> {text}
          </span>
        </label>
      ))}
      <BigButton
        tone="plain"
        aria-pressed={all}
        onClick={() => setAgreed(all ? [] : ITEMS.map(({ key }) => key))}
      >
        {all ? '모두 동의함 ✓' : '모두 동의'}
      </BigButton>
      <ErrorText text={error} />
      <BigButton
        className="min-h-24 text-3xl"
        disabled={pending || !ready}
        onClick={() => run(() => saveConsent(elderId, agreed.includes('notify')))}
      >
        시작하기
      </BigButton>
    </Screen>
  )
}
