import { useState } from 'react'
import { checkCode, sendCode } from '../../api/auth'
import { ApiRequestError } from '../../api/client'
import { useAction } from '../../hooks/useAction'
import { formatPhone, isPhone } from '../../lib/phone'
import type { CodeChallenge, DemoAccount, Role } from '../../types'
import { BigButton } from '../BigButton'
import { ErrorText } from '../messages'
import { Notice } from '../Notice'
import { Screen, type ScreenStep } from '../Screen'
import { NumberPad } from './NumberPad'

const CODE_LENGTH = 4

export interface VerifiedPhone {
  phone: string
  code: string
  challenge_id: string
}

interface Props {
  initialPhone?: string
  /** 화면 역할. elder면 글자가 커진다. 안 주면 기본 크기다. */
  role?: Role
  /** 누르면 번호를 채워 주는 시연용 계정 */
  demoAccounts?: DemoAccount[]
  /** 다단계 흐름(가입) 안에서 쓰면 화면에 진행바를 보여 준다. */
  step?: ScreenStep
  onBack: () => void
  /** 번호를 서버에서 확인하는 일(login, joinByVisit). 틀리면 서버 오류를 그대로 던진다. */
  onVerify: (input: VerifiedPhone) => Promise<unknown>
}

/** 휴대폰 번호 → 인증번호. 로그인과 현장 가입이 함께 쓴다. */
export function PhoneAuth({ initialPhone = '', role, demoAccounts = [], step, onBack, onVerify }: Props) {
  const [phone, setPhone] = useState(initialPhone)
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null)
  /** 이 인증번호로는 더 할 수 없어 다시 받아야 하는지 */
  const [locked, setLocked] = useState(false)
  const { run, pending, error } = useAction()

  function send() {
    void run(async () => {
      const next = await sendCode(phone).catch((cause: unknown) => {
        throw retryLater(cause)
      })
      setCode('')
      setLocked(false)
      setChallenge(next)
    })
  }

  function enterCode(challengeId: string, next: string) {
    setCode(next)
    if (!checkCode(next)) return
    void run(async () => {
      try {
        await onVerify({ phone, code: next, challenge_id: challengeId })
      } catch (cause) {
        setCode('')
        setLocked(needsNewCode(cause))
        throw cause
      }
    })
  }

  if (!challenge) {
    return (
      <Screen title="휴대폰 번호를 눌러 주세요" role={role} onBack={onBack} step={step}>
        <output
          aria-label="휴대폰 번호"
          className="t-title min-h-12 rounded-card border-2 border-line bg-card p-3 text-center font-bold"
        >
          {formatPhone(phone)}
        </output>
        <ErrorText text={error} />
        <NumberPad value={phone} maxLength={11} disabled={pending} onChange={setPhone} />
        <BigButton disabled={pending || !isPhone(phone)} onClick={send}>
          인증번호 받기
        </BigButton>
        {demoAccounts.length > 0 && (
          <section className="t-body grid gap-2 border-t-2 border-line pt-4">
            <h2 className="text-sub">시연용 계정</h2>
            <div className="flex flex-wrap gap-2">
              {demoAccounts.map((account) => (
                <button
                  key={account.phone}
                  type="button"
                  disabled={pending}
                  className="t-btn min-h-[56px] rounded-btn border-2 border-primary bg-white px-4 font-bold text-primary-pressed disabled:opacity-40"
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

  return (
    <Screen title="인증번호 4자리를 눌러 주세요" role={role} onBack={() => setChallenge(null)} step={step}>
      <p>
        {challenge.demo_code
          ? `시연용 인증번호는 ${challenge.demo_code}이에요. 문자는 가지 않아요.`
          : `${formatPhone(phone)}로 보냈어요.`}
      </p>
      <output
        aria-label="인증번호"
        className="t-title min-h-12 rounded-card border-2 border-line bg-card p-3 text-center font-bold tracking-[0.5em]"
      >
        {code.padEnd(CODE_LENGTH, '·')}
      </output>
      <ErrorText text={error} />
      {locked && <Notice warn>인증번호를 다시 받아 주세요.</Notice>}
      <NumberPad
        value={code}
        maxLength={CODE_LENGTH}
        disabled={pending || locked}
        onChange={(next) => enterCode(challenge.challenge_id, next)}
      />
      <BigButton tone="plain" disabled={pending} onClick={send}>
        인증번호 다시 받기
      </BigButton>
    </Screen>
  )
}

/** 너무 빨리 다시 받으려고 했으면 몇 초 남았는지 알려 준다. */
function retryLater(cause: unknown): unknown {
  if (!(cause instanceof ApiRequestError) || cause.code !== 'RATE_LIMITED') return cause
  const seconds = cause.details?.retry_after
  return typeof seconds === 'number'
    ? new Error(`${seconds}초 뒤에 인증번호를 다시 받을 수 있어요.`)
    : cause
}

function needsNewCode(cause: unknown): boolean {
  if (!(cause instanceof ApiRequestError)) return false
  return (
    cause.code === 'CHALLENGE_EXPIRED' ||
    cause.code === 'CODE_ATTEMPTS_EXCEEDED' ||
    cause.details?.remaining_attempts === 0
  )
}
