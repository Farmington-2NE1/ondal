import { useState } from 'react'
import { BigButton } from '../../components/BigButton'
import { LogoutButton } from '../../components/LogoutButton'
import { Screen } from '../../components/Screen'
import { useSpeak } from '../../hooks/useSpeak'
import type { Elder } from '../../types'
import { Consent } from './Consent'
import { EditInfo } from './EditInfo'

/**
 * 다른 사람이 등록하거나 신청해 준 어르신의 첫 로그인: 정보 확인 → 동의 → 홈
 * 첫 방문으로 왔으면 온달이 옆에 있으니 틀리거나 빠진 정보를 바로 고친다.
 */
export function FirstLogin({ elder }: { elder: Elder }) {
  const [step, setStep] = useState<'check' | 'wrong' | 'edit' | 'consent'>('check')
  const byCenter = elder.registeredBy !== null

  if (step === 'consent') return <Consent elderId={elder.id} />
  if (step === 'wrong') return <WrongInfo onBack={() => setStep('check')} />
  if (step === 'edit') {
    return (
      <EditInfo elder={elder} onBack={() => setStep('check')} onDone={() => setStep('consent')} />
    )
  }
  return (
    <CheckInfo
      elder={elder}
      source={byCenter ? '주민센터에서 등록해 드렸어요.' : `${elder.emergency?.name}님이 신청해 드렸어요.`}
      onRight={() => setStep(elder.birthYear === null ? 'edit' : 'consent')}
      onWrong={() => setStep(byCenter ? 'wrong' : 'edit')}
    />
  )
}

interface CheckInfoProps {
  elder: Elder
  /** 누가 등록해 주었는지 */
  source: string
  onRight: () => void
  onWrong: () => void
}

function CheckInfo({ elder, source, onRight, onWrong }: CheckInfoProps) {
  const speakAgain = useSpeak(
    `${elder.name}님, 안녕하세요. ${source} ` +
      (elder.birthYear ? `${elder.birthYear}년생, ` : '') +
      `사시는 곳은 ${elder.address}. 맞으세요?`,
  )
  const rows = [
    ['이름', elder.name],
    ['사시는 곳', elder.address],
  ]
  if (elder.birthYear) rows.splice(1, 0, ['태어난 해', `${elder.birthYear}년`])
  if (elder.emergency) {
    rows.push(['가족·비상연락처', `${elder.emergency.name} (${elder.emergency.relation})`])
  }

  return (
    <Screen title="이 정보가 맞으세요?">
      <p>{source}</p>
      <dl className="grid gap-4 rounded-2xl border-2 border-gray-300 p-5">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-gray-600">{label}</dt>
            <dd className="text-2xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <BigButton className="min-h-24 text-3xl" onClick={onRight}>
        맞아요
      </BigButton>
      <BigButton tone="plain" onClick={onWrong}>
        달라요
      </BigButton>
      <BigButton tone="quiet" onClick={speakAgain}>
        다시 듣기
      </BigButton>
    </Screen>
  )
}

function WrongInfo({ onBack }: { onBack: () => void }) {
  const message = '등록해 드린 주민센터에 말씀해 주세요.'
  useSpeak(message)
  return (
    <Screen title="정보가 다르시군요" onBack={onBack}>
      <p className="text-2xl">{message}</p>
      <LogoutButton />
    </Screen>
  )
}
