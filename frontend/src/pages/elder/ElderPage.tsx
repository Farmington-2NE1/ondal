import { getElder } from '../../api/people'
import { listElderRequests } from '../../api/requests'
import { useUser } from '../../auth/SessionProvider'
import { CancelNotice, needsCancelNotice } from '../../components/CancelNotice'
import { ChooseOndal } from '../../components/ChooseOndal'
import { LogoutButton } from '../../components/LogoutButton'
import { Loading } from '../../components/messages'
import { RequestCard } from '../../components/RequestCard'
import { ReviewForm } from '../../components/ReviewForm'
import { Screen } from '../../components/Screen'
import { useLive } from '../../hooks/useLive'
import { useSpeak } from '../../hooks/useSpeak'
import { cancelText, proxyText } from '../../lib/format'
import type { RequestDetail } from '../../types'
import { FirstLogin } from './FirstLogin'
import { NewRequest } from './NewRequest'
import { ProgressView } from './ProgressView'

/** 진행 중인 요청, 없으면 아직 평가하지 않은 요청 */
function pickCurrent(requests: RequestDetail[]): RequestDetail | undefined {
  return (
    requests.find((r) => r.status !== 'done' && r.status !== 'canceled') ??
    requests.find((r) => r.status === 'done' && !r.reviews.elder)
  )
}

export function ElderPage() {
  const user = useUser()
  const { data, failed } = useLive(async () => {
    const [elder, requests] = await Promise.all([getElder(user.id), listElderRequests(user.id)])
    return { elder, requests }
  })

  // 조회에 실패해도 새 요청은 할 수 있게 마이크 화면을 보여 준다.
  if (!data) return failed ? <NewRequest user={user} /> : <Loading />

  if (!data.elder.consent) return <FirstLogin elder={data.elder} />

  const current = pickCurrent(data.requests)
  const latest = data.requests[0]
  if (!current && latest && needsCancelNotice(latest, 'elder')) return <Canceled request={latest} />
  if (!current) return <NewRequest user={user} />
  if (current.status === 'done') return <Review request={current} />
  if (!current.ondal) return <Choose request={current} />
  return <ProgressView request={current} ondal={current.ondal} />
}

function Choose({ request }: { request: RequestDetail }) {
  useSpeak('어떤 온달을 부를까요? 마음에 드는 분을 눌러 주세요.')
  return (
    <Screen title="어떤 온달을 부를까요?">
      {request.requestedBy !== 'elder' && (
        <>
          <p>{proxyText(request)}</p>
          <RequestCard request={request} />
        </>
      )}
      <ChooseOndal request={request} by="elder" />
      <LogoutButton note="로그아웃해도 요청은 그대로 이어져요." />
    </Screen>
  )
}

function Canceled({ request }: { request: RequestDetail }) {
  useSpeak(`요청이 취소됐어요. ${cancelText(request)}`)
  return (
    <Screen title="알려 드려요">
      <CancelNotice request={request} side="elder" />
      <LogoutButton />
    </Screen>
  )
}

function Review({ request }: { request: RequestDetail }) {
  useSpeak('도움이 끝났어요. 오늘 어떠셨는지 별을 눌러 주세요.')
  return (
    <Screen title="도움이 끝났어요">
      <ReviewForm
        key={request.id}
        requestId={request.id}
        by="elder"
        otherName={request.ondal?.name ?? '온달'}
      />
      <LogoutButton />
    </Screen>
  )
}
