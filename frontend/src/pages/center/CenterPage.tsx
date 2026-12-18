import { useState } from 'react'
import { listRegisteredElders } from '../../api/center'
import { useUser } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { LogoutButton } from '../../components/LogoutButton'
import { Loading, RetryMessage } from '../../components/messages'
import { SeniorCare } from '../../components/request/SeniorCare'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'
import { formatPhone } from '../../lib/phone'
import type { Senior, SeniorCreated } from '../../types'
import { DongStats } from './DongStats'
import { MetricsCard } from './MetricsCard'
import { Registered } from './Registered'
import { RegisterForm } from './RegisterForm'
import { ResetDemo } from './ResetDemo'

type View =
  | { name: 'list' }
  | { name: 'register' }
  | { name: 'registered'; result: SeniorCreated }
  | { name: 'senior'; senior: Senior }
  | { name: 'stats' }

function joinState({ contact_phone, consented_at }: Senior): string {
  if (!contact_phone) return '휴대폰 없음'
  return consented_at ? '이용 중' : '첫 로그인 전'
}

export function CenterPage() {
  const user = useUser()
  const [view, setView] = useState<View>({ name: 'list' })
  const openList = () => setView({ name: 'list' })
  const openSenior = (senior: Senior) => setView({ name: 'senior', senior })

  switch (view.name) {
    case 'register':
      return (
        <RegisterForm
          onBack={openList}
          onDone={(result) => setView({ name: 'registered', result })}
        />
      )
    case 'registered':
      return (
        <Registered
          result={view.result}
          onRequest={() => openSenior(view.result.senior)}
          onClose={openList}
        />
      )
    case 'senior':
      return (
        <SeniorCare
          senior={view.senior}
          requested_by="center"
          onBack={openList}
          intro={<SeniorInfo senior={view.senior} />}
        />
      )
    case 'stats':
      return <DongStats onBack={openList} />
    case 'list':
      return (
        <Screen title={user.name}>
          <BigButton className="min-h-20" onClick={() => setView({ name: 'register' })}>
            어르신 대리 등록
          </BigButton>
          <BigButton tone="plain" className="min-h-20" onClick={() => setView({ name: 'stats' })}>
            사각지대 동네 보기
          </BigButton>
          <MetricsCard />
          <SeniorList center_id={user.profile_id} onOpen={openSenior} />
          <ResetDemo />
          <LogoutButton />
        </Screen>
      )
  }
}

interface SeniorListProps {
  center_id: string
  onOpen: (senior: Senior) => void
}

function SeniorList({ center_id, onOpen }: SeniorListProps) {
  const { data, error, refresh } = useLive(`center:${center_id}`, (signal) =>
    listRegisteredElders(center_id, { signal, limit: 100 }),
  )
  return (
    <section className="grid gap-3">
      <h2 className="font-bold">등록한 어르신 {data && `${data.length}명`}</h2>
      {!data &&
        (error ? (
          <RetryMessage text="목록을 불러오지 못했어요." onRetry={refresh} />
        ) : (
          <Loading />
        ))}
      {data?.length === 0 && <p>아직 등록한 어르신이 없어요.</p>}
      {data?.map((senior) => (
        <button
          key={senior.id}
          type="button"
          className="grid gap-1 rounded-2xl border-2 border-gray-400 p-5 text-left"
          onClick={() => onOpen(senior)}
        >
          <span className="flex flex-wrap justify-between gap-x-3">
            <b>{senior.name}</b>
            <span className="text-xl">{joinState(senior)}</span>
          </span>
          <span className="text-xl text-gray-700">{senior.location.address}</span>
        </button>
      ))}
    </section>
  )
}

function SeniorInfo({ senior }: { senior: Senior }) {
  const { birth_year, location, contact_phone, emergency_contact } = senior
  return (
    <section className="grid gap-1 text-xl">
      <p>{[birth_year && `${birth_year}년생`, joinState(senior)].filter(Boolean).join(' · ')}</p>
      <p>{location.address}</p>
      {contact_phone && <p>휴대폰 {formatPhone(contact_phone)}</p>}
      {emergency_contact && (
        <p>
          {emergency_contact.relation} {emergency_contact.name}{' '}
          {formatPhone(emergency_contact.phone)}
        </p>
      )}
    </section>
  )
}
