import { useState } from 'react'
import { getElder, saveConsent } from '../../api/people'
import { useSession, useUser } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { ConsentForm } from '../../components/ConsentForm'
import { LogoutButton } from '../../components/LogoutButton'
import { Loading, RetryMessage } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'
import { useSpeak } from '../../hooks/useSpeak'
import type { Senior } from '../../types'
import { EditInfo } from './EditInfo'
import { FamilyRequests } from './FamilyRequests'
import { SeniorFacts } from './SeniorFacts'

/** 다른 사람이 등록해 준 어르신의 첫 로그인: 정보 확인 → 동의 → 홈. 동의하기 전에는 요청할 수 없다. */
export function FirstLogin() {
  const user = useUser()
  const { refreshUser } = useSession()
  const [step, setStep] = useState<'check' | 'wrong' | 'edit' | 'consent'>('check')
  const { data: senior, error, refresh } = useLive(`elder:${user.profile_id}`, (signal) =>
    getElder(user.profile_id, { signal }),
  )

  if (step === 'consent') {
    return (
      <ConsentForm
        role="elder"
        onBack={() => setStep('check')}
        onSubmit={async (consent) => {
          await saveConsent(user.id, consent)
          await refreshUser()
        }}
      />
    )
  }
  if (!senior) {
    return error ? (
      <Screen title="온달">
        <RetryMessage text={error.message} onRetry={refresh} />
        <LogoutButton />
      </Screen>
    ) : (
      <Loading />
    )
  }
  if (step === 'wrong') return <WrongInfo onBack={() => setStep('check')} />
  if (step === 'edit') {
    return (
      <EditInfo
        senior={senior}
        onBack={() => setStep('check')}
        onDone={() => {
          void refresh()
          setStep('check')
        }}
      />
    )
  }
  return (
    <CheckInfo
      senior={senior}
      onRight={() => setStep(senior.birth_year === null ? 'edit' : 'consent')}
      // 주민센터가 신분증을 보고 적은 정보는 주민센터에서 고친다.
      onWrong={() => setStep(senior.signup_path === 'proxy' ? 'wrong' : 'edit')}
    />
  )
}

interface CheckInfoProps {
  senior: Senior
  onRight: () => void
  onWrong: () => void
}

function CheckInfo({ senior, onRight, onWrong }: CheckInfoProps) {
  const source =
    senior.signup_path === 'proxy' ? '주민센터에서 등록해 드렸어요.' : '다른 분이 신청해 드렸어요.'
  const birth = senior.birth_year ? `${senior.birth_year}년생, ` : ''
  const speakAgain = useSpeak(
    `${senior.name}님, 안녕하세요. ${source} ${birth}사시는 곳은 ${senior.location.address}. 맞으세요?`,
  )
  return (
    <Screen title="이 정보가 맞으세요?">
      <FamilyRequests />
      <p>{source}</p>
      <SeniorFacts senior={senior} />
      <BigButton className="min-h-24 text-3xl" onClick={onRight}>
        맞아요
      </BigButton>
      <BigButton tone="plain" onClick={onWrong}>
        달라요
      </BigButton>
      <BigButton tone="quiet" onClick={speakAgain}>
        다시 듣기
      </BigButton>
      <LogoutButton />
    </Screen>
  )
}

function WrongInfo({ onBack }: { onBack: () => void }) {
  const message = '등록해 드린 주민센터에 말씀해 주세요.'
  useSpeak(message)
  return (
    <Screen title="정보가 다르시군요" onBack={onBack}>
      <p>{message}</p>
      <LogoutButton />
    </Screen>
  )
}
