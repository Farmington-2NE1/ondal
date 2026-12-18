import { useState } from 'react'
import { listOndalRequests } from '../../api/requests'
import { useUser } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { cancelText } from '../../components/care/shared'
import { Toast } from '../../components/care/Toast'
import { LogoutButton } from '../../components/LogoutButton'
import { Loading, RetryMessage } from '../../components/messages'
import { Notice } from '../../components/Notice'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'
import { useStatusToast } from '../../hooks/useStatusToast'
import type { ApplicationStatus, RequestDetail } from '../../types'
import { isOngoing, overlaps } from './display'
import { DoneView } from './DoneView'
import { Profile } from './Profile'
import { Recruitments } from './Recruitments'
import { RequestList } from './RequestList'
import { RequestView } from './RequestView'

const TABS = { requests: '요청', recruitments: '모집', profile: '내 정보' }
const RECENT_DONE = 5

function toastFor(now: RequestDetail, before: RequestDetail | undefined): string | null {
  if (!before) return now.status === 'waiting' ? '새 요청이 왔어요.' : null
  return before.status !== now.status && now.status === 'canceled' ? cancelText(now) : null
}

export function OndalPage() {
  const user = useUser()
  // 온달 API에는 User.id가 아니라 profile_id를 쓴다.
  const ondalId = user.profile_id
  const {
    data: requests,
    error,
    refresh,
  } = useLive(ondalId, (signal) => listOndalRequests(ondalId, { signal }))
  const [tab, setTab] = useState<keyof typeof TABS>('requests')
  const [openId, setOpenId] = useState<string | null>(null)
  /** 지원한 공고. 공고 목록 응답에 내 지원 여부가 없어 이 화면에서 누른 것만 안다. */
  const [applied, setApplied] = useState<Record<string, ApplicationStatus>>({})
  const toast = useStatusToast(requests, toastFor)

  const waiting = requests?.filter((r) => r.status === 'waiting') ?? []
  const ongoing = requests?.filter(isOngoing) ?? []
  const done = requests?.filter((r) => r.status === 'done') ?? []
  const open = [...ongoing, ...waiting, ...done].find((r) => r.id === openId)

  const offline = requests && error && (
    <div className="mx-auto w-full max-w-[420px] px-5 pt-3">
      <Notice warn>연결이 잠시 끊겼어요. 마지막으로 받은 내용이에요.</Notice>
    </div>
  )

  if (open) {
    return (
      <>
        <Toast text={toast} />
        {offline}
        {open.status === 'done' ? (
          <DoneView key={open.id} request={open} onBack={() => setOpenId(null)} />
        ) : (
          <RequestView
            key={open.id}
            request={open}
            ondalId={ondalId}
            timeOverlap={ongoing.some((r) => r.id !== open.id && overlaps(r, open))}
            refresh={refresh}
            onBack={() => setOpenId(null)}
          />
        )}
      </>
    )
  }

  return (
    <>
      <Toast text={toast} />
      {offline}
      {tab === 'recruitments' && (
        <Recruitments
          ondalId={ondalId}
          applied={applied}
          onApplied={(id, status) => setApplied((previous) => ({ ...previous, [id]: status }))}
        />
      )}
      {tab === 'profile' && <Profile ondalId={ondalId} />}
      {tab === 'requests' && (
        <Screen title={`${user.name}님, 반가워요`}>
          {!requests &&
            (error ? <RetryMessage text={error.message} onRetry={refresh} /> : <Loading />)}
          {requests && openId && (
            <div
              role="alert"
              className="grid gap-3 rounded-card border-2 border-primary bg-primary-soft p-5 text-ink"
            >
              <p className="break-keep font-bold">보시던 요청이 취소되었거나 지정이 풀렸어요.</p>
              <BigButton tone="plain" onClick={() => setOpenId(null)}>
                확인했어요
              </BigButton>
            </div>
          )}
          {ongoing.length > 0 && (
            <RequestList title="진행 중" requests={ongoing} onOpen={setOpenId} />
          )}
          {waiting.length > 0 && (
            <RequestList title="나를 부른 요청" requests={waiting} onOpen={setOpenId} />
          )}
          {requests && waiting.length === 0 && (
            <p className="t-body break-keep py-10 text-center text-sub">
              새 요청이 아직 없어요. 어르신이 부르면 여기에 나타나요.
            </p>
          )}
          {done.length > 0 && (
            <RequestList
              title="끝난 활동"
              requests={done.slice(0, RECENT_DONE)}
              onOpen={setOpenId}
            />
          )}
          <LogoutButton />
        </Screen>
      )}
      <nav className="sticky bottom-0 mx-auto grid w-full max-w-[420px] grid-cols-3 gap-2 border-t-2 border-primary-pressed bg-primary p-2">
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-current={tab === key ? 'page' : undefined}
            className={`t-btn min-h-[56px] rounded-btn border-2 font-bold text-ink ${tab === key ? 'border-primary-pressed bg-white' : 'border-transparent bg-primary-soft'}`}
            onClick={() => setTab(key)}
          >
            {TABS[key]}
          </button>
        ))}
      </nav>
    </>
  )
}
