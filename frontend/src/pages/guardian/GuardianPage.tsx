import { useState } from 'react'
import { listLinkedElders } from '../../api/people'
import { useUser } from '../../auth/SessionProvider'
import { ElderCare } from '../../components/care/ElderCare'
import { LogoutButton } from '../../components/LogoutButton'
import { Loading, RetryMessage } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'

export function GuardianPage() {
  const user = useUser()
  const { data: elders, failed, refresh } = useLive(() => listLinkedElders(user.id))
  const [elderId, setElderId] = useState<string | null>(null)

  if (!elders) {
    return failed ? (
      <RetryMessage text="어르신 정보를 불러오지 못했어요." onRetry={refresh} />
    ) : (
      <Loading />
    )
  }

  const elder = elders.find((e) => e.id === elderId) ?? elders[0]
  if (!elder) {
    return (
      <Screen title={`${user.name}님, 안녕하세요`}>
        <p>연결된 어르신이 없어요.</p>
        <LogoutButton />
      </Screen>
    )
  }

  return (
    <>
      {elders.length > 1 && (
        <nav aria-label="어르신 고르기" className="flex gap-2 overflow-x-auto px-5 pt-5">
          {elders.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === elder.id}
              className={`min-h-12 shrink-0 rounded-xl border-2 px-4 ${id === elder.id ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-400'}`}
              onClick={() => setElderId(id)}
            >
              {name}
            </button>
          ))}
        </nav>
      )}
      <ElderCare key={elder.id} elder={elder} requestedBy="guardian" footer={<LogoutButton />} />
    </>
  )
}
