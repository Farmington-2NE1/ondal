import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { resolveAddress } from '../../api/address'
import { getJoinInfo, joinByVisit } from '../../api/visit'
import { useSession } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { ConsentFields, EMPTY_CONSENT, hasRequiredConsent } from '../../components/care/ConsentFields'
import { LinkProblem } from '../../components/care/LinkProblem'
import {
  AddressFields,
  BirthYearField,
  parseBirthYear,
  TextField,
  type AddressValue,
} from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { Notice } from '../../components/Notice'
import { PhoneAuth } from '../../components/phoneAuth/PhoneAuth'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { useLive } from '../../hooks/useLive'
import { ROLE_HOME, type JoinInfo, type JoinInput } from '../../types'

const NOT_READY: Record<Exclude<JoinInfo['state'], 'ready'>, string> = {
  early: '온달이 도착하면 함께 가입할 수 있어요.',
  joined: '이미 가입을 마치셨어요. 처음 화면에서 로그인해 주세요.',
  closed: '이미 끝난 방문이에요. 가입은 주민센터에서 도와드려요.',
}

/**
 * 첫 방문에서 온달이 건넨 링크로 어르신이 직접 가입한다.
 * 정보와 동의를 먼저 받고, 마지막에 번호를 인증하면서 한 번에 보낸다.
 */
export function JoinPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { startSession } = useSession()
  const { data: info, error, refresh } = useLive(token, (signal) => getJoinInfo(token, { signal }))
  const [step, setStep] = useState<'hello' | 'form' | 'phone'>('hello')
  const [name, setName] = useState('')
  const [birthYear, setBirthYear] = useState('')
  const [address, setAddress] = useState<AddressValue>({ dong: null, detail: '' })
  const [consent, setConsent] = useState(EMPTY_CONSENT)
  const form = useAction()

  /** 빠진 것이 있으면 안내 문구가 담긴 오류를 던진다. */
  function readForm(): Omit<JoinInput, 'challenge_id' | 'phone' | 'code'> {
    if (!name.trim()) throw new Error('이름을 알려 주세요.')
    const birth_year = parseBirthYear(birthYear)
    if (!address.dong || !address.detail.trim()) throw new Error('사는 곳을 알려 주세요.')
    if (!hasRequiredConsent(consent)) throw new Error('필수 항목에 동의해 주세요.')
    return {
      name: name.trim(),
      birth_year,
      location: resolveAddress(address.dong, address.detail),
      consent,
    }
  }

  // 가입이 끝나는 순간 state가 joined로 바뀌어도 이 화면에서 홈으로 넘어가게 먼저 확인한다.
  if (step === 'phone') {
    return (
      <PhoneAuth
        onBack={() => setStep('form')}
        step={{ now: 3, total: 3 }}
        onVerify={async (verified) => {
          startSession(await joinByVisit(token, { ...verified, ...readForm() }))
          await navigate(ROLE_HOME.elder, { replace: true })
        }}
      />
    )
  }
  if (!info) {
    return (
      <LinkProblem
        error={error}
        text="볼 수 없는 링크예요. 온달에게 다시 받아 주세요."
        onRetry={refresh}
      />
    )
  }
  if (info.state !== 'ready') {
    return (
      <Screen title={`${info.senior_display_name}님, 안녕하세요`} center>
        <Notice>{NOT_READY[info.state]}</Notice>
        <BigButton tone="plain" onClick={() => navigate('/')}>
          처음 화면으로
        </BigButton>
      </Screen>
    )
  }
  if (step === 'hello') {
    return (
      <Screen title={`${info.senior_display_name}님, 안녕하세요`} center>
        <Notice>온달과 함께 천천히 가입해요. 세 가지만 하면 끝나요.</Notice>
        <ol className="t-body grid list-decimal gap-3 rounded-card border border-line shadow-card bg-card py-5 pr-5 pl-12">
          <li>이름과 주소 쓰기</li>
          <li>동의하기</li>
          <li>휴대폰 번호 확인 {info.phone_hint && `(${info.phone_hint})`}</li>
        </ol>
        <BigButton className="min-h-[96px]" onClick={() => setStep('form')}>
          시작하기
        </BigButton>
      </Screen>
    )
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void form.run(async () => {
      readForm()
      setStep('phone')
    })
  }

  return (
    <Screen title="내 정보 쓰기" onBack={() => setStep('hello')} step={{ now: 2, total: 3 }}>
      <form className="grid gap-6 break-keep" onSubmit={submit}>
        <TextField label="이름" maxLength={50} value={name} onChange={setName} />
        <BirthYearField value={birthYear} onChange={setBirthYear} />
        <AddressFields value={address} onChange={setAddress} />
        <ConsentFields value={consent} onChange={setConsent} />
        <ErrorText text={form.error} />
        <BigButton type="submit" disabled={form.pending}>
          다음
        </BigButton>
      </form>
    </Screen>
  )
}
