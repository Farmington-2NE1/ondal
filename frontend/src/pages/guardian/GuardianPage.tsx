import { useState } from 'react'
import { listFamilyConnections, updateFamilyConnection } from '../../api/people'
import { useUser } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { ElderCare } from '../../components/care/ElderCare'
import { elderName } from '../../components/care/shared'
import { LogoutButton } from '../../components/LogoutButton'
import { ErrorText, Loading, RetryMessage } from '../../components/messages'
import { Notice } from '../../components/Notice'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { useLive } from '../../hooks/useLive'
import type { ConnectionStatus, FamilyConnection } from '../../types'
import { ConnectForm } from './ConnectForm'

const STATUS_TEXT: Record<ConnectionStatus, string> = {
  pending: '어르신의 승인을 기다리고 있어요',
  approved: '연결됐어요',
  rejected: '어르신이 거절하셨어요',
  expired: '24시간이 지나 요청이 끝났어요',
  revoked: '연결을 끊었어요',
}

const nameOf = ({ senior }: FamilyConnection) => (senior ? elderName(senior) : '어르신')

export function GuardianPage() {
  const user = useUser()
  const {
    data: connections,
    error,
    refresh,
  } = useLive(user.id, (signal) => listFamilyConnections({ signal }))
  const [openId, setOpenId] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)

  // 승인된 연결만 열 수 있다. 보던 중에 끊기면 목록으로 돌아온다.
  const open = connections?.find((c) => c.id === openId && c.status === 'approved')
  if (open) {
    return (
      <ElderCare
        key={open.id}
        seniorId={open.senior_id}
        name={nameOf(open)}
        requestedBy="guardian"
        onBack={() => setOpenId(null)}
        footer={<Disconnect connection={open} refresh={refresh} />}
      />
    )
  }
  if (connecting) return <ConnectForm refresh={refresh} onBack={() => setConnecting(false)} />

  return (
    <Screen title={`${user.name}님, 안녕하세요`}>
      {!connections &&
        (error ? <RetryMessage text={error.message} onRetry={refresh} /> : <Loading />)}
      {connections && error && (
        <Notice warn>연결이 잠시 끊겼어요. 마지막으로 받은 내용이에요.</Notice>
      )}
      {connections?.length === 0 && <p className="t-body text-sub">연결된 어르신이 없어요.</p>}
      {connections?.map((connection) =>
        connection.status === 'approved' ? (
          <button
            key={connection.id}
            type="button"
            className="t-body flex min-h-[56px] w-full flex-col items-center justify-center gap-1 break-keep rounded-card border border-primary bg-primary-soft p-5 text-left hover:border-primary-strong"
            onClick={() => setOpenId(connection.id)}
          >
            <span className="t-btn font-bold">{nameOf(connection)}</span>
            <span>{connection.relation} · 진행 상황 보기</span>
          </button>
        ) : (
          <section
            key={connection.id}
            className="t-body grid gap-1 break-keep rounded-card border border-line shadow-card bg-card p-5"
          >
            <h2 className="t-btn font-bold">{nameOf(connection)}</h2>
            <p>{STATUS_TEXT[connection.status]}</p>
          </section>
        ),
      )}
      {connections && (
        <BigButton tone="plain" onClick={() => setConnecting(true)}>
          어르신 연결하기
        </BigButton>
      )}
      <LogoutButton />
    </Screen>
  )
}

interface DisconnectProps {
  connection: FamilyConnection
  refresh: () => Promise<unknown>
}

function Disconnect({ connection, refresh }: DisconnectProps) {
  const [asking, setAsking] = useState(false)
  const { run, pending, error } = useAction(refresh)

  if (!asking) {
    return (
      <BigButton tone="quiet" onClick={() => setAsking(true)}>
        어르신과 연결 끊기
      </BigButton>
    )
  }
  return (
    <section className="t-body grid gap-3 break-keep rounded-card border border-line shadow-card bg-card p-5">
      <p className="text-center font-bold">연결을 끊을까요? 다시 보려면 어르신이 또 승인하셔야 해요.</p>
      <ErrorText text={error} />
      <BigButton
        disabled={pending}
        onClick={() =>
          run(async () => {
            await updateFamilyConnection(connection.id, 'revoke')
            await refresh()
          })
        }
      >
        네, 끊을게요
      </BigButton>
      <BigButton tone="plain" disabled={pending} onClick={() => setAsking(false)}>
        아니요
      </BigButton>
    </section>
  )
}
