import { useState } from 'react'
import { listRegisteredElders, type RegisterResult } from '../../api/center'
import { useUser } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { ElderCare } from '../../components/care/ElderCare'
import { LogoutButton } from '../../components/LogoutButton'
import { Loading, RetryMessage } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'
import { formatPhone } from '../../lib/phone'
import type { Elder } from '../../types'
import { DongStats } from './DongStats'
import { MetricsCard } from './MetricsCard'
import { Registered } from './Registered'
import { RegisterForm } from './RegisterForm'

function joinState({ phone, consent }: Elder): string {
  if (!phone) return '휴대폰 없음'
  return consent ? '이용 중' : '첫 로그인 전'
}

export function CenterPage() {
  const user = useUser()
  const { data: elders, failed, refresh } = useLive(() => listRegisteredElders(user.id))
  const [registering, setRegistering] = useState(false)
  const [result, setResult] = useState<RegisterResult | null>(null)
  const [showingStats, setShowingStats] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)

  if (result) {
    return (
      <Registered
        result={result}
        onRequest={() => {
          setOpenId(result.elder.id)
          setResult(null)
        }}
        onClose={() => setResult(null)}
      />
    )
  }
  if (registering) {
    return (
      <RegisterForm
        centerId={user.id}
        onBack={() => setRegistering(false)}
        onDone={(done) => {
          setRegistering(false)
          setResult(done)
        }}
      />
    )
  }

  if (showingStats) return <DongStats onBack={() => setShowingStats(false)} />

  const open = elders?.find((e) => e.id === openId)
  if (open) {
    return (
      <ElderCare
        elder={open}
        requestedBy="center"
        onBack={() => setOpenId(null)}
        intro={<ElderInfo elder={open} />}
      />
    )
  }

  return (
    <Screen title={user.name}>
      <BigButton className="min-h-24 text-2xl" onClick={() => setRegistering(true)}>
        어르신 대리 등록
      </BigButton>
      <BigButton tone="plain" className="min-h-24 text-2xl" onClick={() => setShowingStats(true)}>
        사각지대 동네 보기
      </BigButton>
      <MetricsCard />
      <h2 className="font-bold">등록한 어르신 {elders && `${elders.length}명`}</h2>
      {!elders &&
        (failed ? (
          <RetryMessage text="목록을 불러오지 못했어요." onRetry={refresh} />
        ) : (
          <Loading />
        ))}
      {elders?.length === 0 && <p className="text-gray-600">아직 등록한 어르신이 없어요.</p>}
      {elders?.map((elder) => (
        <button
          key={elder.id}
          type="button"
          className="grid gap-1 rounded-2xl border-2 border-gray-300 p-5 text-left"
          onClick={() => setOpenId(elder.id)}
        >
          <span className="flex justify-between gap-3">
            <b>{elder.name}</b>
            <span>{joinState(elder)}</span>
          </span>
          <span className="text-gray-600">{elder.address}</span>
        </button>
      ))}
      <LogoutButton />
    </Screen>
  )
}

function ElderInfo({ elder }: { elder: Elder }) {
  const { emergency } = elder
  return (
    <section className="grid gap-1">
      <p>
        {elder.birthYear}년생 · {joinState(elder)}
      </p>
      <p>{elder.address}</p>
      {elder.phone && <p>휴대폰 {formatPhone(elder.phone)}</p>}
      {emergency && (
        <p>
          {emergency.relation} {emergency.name} {formatPhone(emergency.phone)}
        </p>
      )}
    </section>
  )
}
