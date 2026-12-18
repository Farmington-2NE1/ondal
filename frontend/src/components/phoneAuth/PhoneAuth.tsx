import { useState } from 'react'
import { AccountError, sendCode } from '../../api/auth'
import { useAction } from '../../hooks/useAction'
import { formatPhone, isPhone } from '../../lib/phone'
import type { User } from '../../types'
import { BigButton } from '../BigButton'
import { ErrorText } from '../messages'
import { Screen } from '../Screen'
import { NumberPad } from './NumberPad'

const CODE_LENGTH = 4
const CODE_VALID_MS = 3 * 60_000
const MAX_FAILURES = 3

interface Props {
  initialPhone?: string
  /** 누르면 번호를 채워 주는 시연용 계정 */
  demoAccounts?: User[]
  onBack: () => void
  onVerify: (phone: string, code: string) => Promise<void>
}

/** 휴대폰 번호 → 인증번호. 로그인과 첫 방문 가입이 함께 쓴다. */
export function PhoneAuth({ initialPhone = '', demoAccounts = [], onBack, onVerify }: Props) {
  const [phone, setPhone] = useState(initialPhone)
  const [code, setCode] = useState('')
  /** 인증번호를 보낸 시각. 아직 보내지 않았으면 null */
  const [sentAt, setSentAt] = useState<number | null>(null)
  const [failures, setFailures] = useState(0)
  const { run, pending, error } = useAction()

  function send() {
    void run(async () => {
      if (!isPhone(phone)) throw new Error('휴대폰 번호 11자리를 확인해 주세요.')
      await sendCode(phone)
      setCode('')
      setFailures(0)
      setSentAt(Date.now())
    })
  }

  function enterCode(next: string) {
    setCode(next)
    if (next.length < CODE_LENGTH) return
    void run(async () => {
      try {
        if (Date.now() - sentAt! > CODE_VALID_MS) {
          throw new Error('시간이 지났어요. 인증번호를 다시 받아 주세요.')
        }
        await onVerify(phone, next)
      } catch (cause) {
        setCode('')
        if (!(cause instanceof AccountError)) setFailures((count) => count + 1)
        throw cause
      }
    })
  }

  if (sentAt === null) {
    return (
      <Screen title="휴대폰 번호를 눌러 주세요" onBack={onBack}>
        <output aria-label="휴대폰 번호" className="min-h-12 text-center text-3xl font-bold">
          {formatPhone(phone)}
        </output>
        <ErrorText text={error} />
        <NumberPad value={phone} maxLength={11} disabled={pending} onChange={setPhone} />
        <BigButton disabled={pending || phone.length < 11} onClick={send}>
          인증번호 받기
        </BigButton>
        {demoAccounts.length > 0 && (
          <section className="grid gap-2 border-t-2 border-gray-200 pt-4">
            <h2 className="text-gray-600">시연용 계정</h2>
            <div className="flex flex-wrap gap-2">
              {demoAccounts.map((account) => (
                <button
                  key={account.id}
                  type="button"
                  className="min-h-12 rounded-xl border-2 border-gray-300 px-4"
                  onClick={() => setPhone(account.phone)}
                >
                  {account.name}
                </button>
              ))}
            </div>
          </section>
        )}
      </Screen>
    )
  }

  const locked = failures >= MAX_FAILURES
  return (
    <Screen title="인증번호 4자리를 눌러 주세요" onBack={() => setSentAt(null)}>
      <p>{formatPhone(phone)}로 보냈어요. (시연용 0000)</p>
      <output
        aria-label="인증번호"
        className="min-h-12 text-center text-4xl font-bold tracking-[0.5em]"
      >
        {code.padEnd(CODE_LENGTH, '·')}
      </output>
      <ErrorText text={locked ? '3번 틀렸어요. 인증번호를 다시 받아 주세요.' : error} />
      <NumberPad
        value={code}
        maxLength={CODE_LENGTH}
        disabled={pending || locked}
        onChange={enterCode}
      />
      <BigButton tone="plain" disabled={pending} onClick={send}>
        인증번호 다시 받기
      </BigButton>
    </Screen>
  )
}
