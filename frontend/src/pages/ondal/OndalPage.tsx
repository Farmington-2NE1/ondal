import { useState } from 'react'
import { listOndalRequests } from '../../api/requests'
import { useUser } from '../../auth/SessionProvider'
import { CancelNotice, needsCancelNotice } from '../../components/CancelNotice'
import { Loading, RetryMessage, Toast } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { StatusBadge } from '../../components/StatusBadge'
import { useLive } from '../../hooks/useLive'
import { useStatusToast } from '../../hooks/useStatusToast'
import { distanceKm } from '../../lib/distance'
import { cancelText, formatDistance } from '../../lib/format'
import { CATEGORY_LABEL, type RequestDetail } from '../../types'
import { Profile } from './Profile'
import { RequestView } from './RequestView'

const TABS = { requests: '요청', profile: '내 정보' }

export function OndalPage() {
  const user = useUser()
  const { data: requests, failed, refresh } = useLive(() => listOndalRequests(user.id))
  const [tab, setTab] = useState<keyof typeof TABS>('requests')
  const [openId, setOpenId] = useState<string | null>(null)
  const toast = useStatusToast(requests, (request) =>
    request.status === 'waiting' ? '새 요청이 왔어요.' : cancelText(request) || null,
  )

  if (!requests) {
    return failed ? (
      <RetryMessage text="요청을 불러오지 못했어요." onRetry={refresh} />
    ) : (
      <Loading />
    )
  }

  const open = requests.find(
    (r) => r.id === openId && r.status !== 'canceled' && !(r.status === 'done' && r.reviews.ondal),
  )
  if (open) {
    return (
      <>
        <Toast text={toast} />
        <RequestView
          key={open.id}
          request={open}
          ondalId={user.id}
          sameTime={requests.some(
            (r) =>
              r.id !== open.id &&
              isOngoing(r) &&
              r.scheduledAt !== null &&
              r.scheduledAt === open.scheduledAt,
          )}
          onBack={() => setOpenId(null)}
        />
      </>
    )
  }

  const ongoing = requests.filter((r) => isOngoing(r) || (r.status === 'done' && !r.reviews.ondal))
  const waiting = requests.filter((r) => r.status === 'waiting')

  return (
    <>
      <Toast text={toast} />
      {tab === 'profile' ? (
        <Profile user={user} />
      ) : (
        <Screen title={`${user.name}님, 반가워요`}>
          {requests
            .filter((r) => needsCancelNotice(r, 'ondal'))
            .map((request) => (
              <CancelNotice key={request.id} request={request} side="ondal" />
            ))}
          {ongoing.length > 0 && (
            <RequestList title="진행 중" requests={ongoing} onOpen={setOpenId} />
          )}
          {waiting.length > 0 ? (
            <RequestList title="나를 부른 요청" requests={waiting} onOpen={setOpenId} />
          ) : (
            <p className="py-10 text-center text-gray-600">
              새 요청이 아직 없어요. 어르신이 부르면 여기에 나타나요.
            </p>
          )}
        </Screen>
      )}
      <nav className="sticky bottom-0 grid grid-cols-2 border-t-2 border-gray-200 bg-white">
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-current={tab === key ? 'page' : undefined}
            className={`min-h-16 ${tab === key ? 'font-bold' : 'text-gray-500'}`}
            onClick={() => setTab(key)}
          >
            {TABS[key]}
          </button>
        ))}
      </nav>
    </>
  )
}

function isOngoing({ status }: RequestDetail): boolean {
  return status === 'accepted' || status === 'moving' || status === 'arrived'
}

interface ListProps {
  title: string
  requests: RequestDetail[]
  onOpen: (id: string) => void
}

function RequestList({ title, requests, onOpen }: ListProps) {
  const user = useUser()
  return (
    <section className="grid gap-3">
      <h2 className="font-bold">{title}</h2>
      {requests.map((request) => (
        <button
          key={request.id}
          type="button"
          className="grid gap-1 rounded-2xl border-2 border-gray-300 p-5 text-left"
          onClick={() => onOpen(request.id)}
        >
          <span className="flex items-center justify-between gap-3 text-2xl font-bold">
            {CATEGORY_LABEL[request.category]}
            <StatusBadge status={request.status} />
          </span>
          <span>{request.when}</span>
          <span className="text-gray-600">
            {request.ondal?.id === user.id &&
              `어르신 댁까지 ${formatDistance(distanceKm(request.ondal, request.elder))}`}
            {request.needsCar && ' · 차량 필요'}
          </span>
        </button>
      ))}
    </section>
  )
}
