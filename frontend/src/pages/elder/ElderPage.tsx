import { useState } from 'react'
import { useUser } from '../../auth/SessionProvider'
import { BigButton } from '../../components/BigButton'
import { LogoutButton } from '../../components/LogoutButton'
import { Loading, RetryMessage } from '../../components/messages'
import { CancelRequest } from '../../components/request/CancelRequest'
import { ChooseOndal } from '../../components/request/ChooseOndal'
import { RequestCard } from '../../components/request/RequestCard'
import { progressText, RequestProgress } from '../../components/request/RequestProgress'
import { useSeniorRequest, type SeniorRequest } from '../../components/request/useSeniorRequest'
import { Screen } from '../../components/Screen'
import { useSpeak } from '../../hooks/useSpeak'
import type { RequestDetail, Requester } from '../../types'
import { ElderReview } from './ElderReview'
import { FamilyRequests } from './FamilyRequests'
import { FirstLogin } from './FirstLogin'
import { Guide, isGuideHidden } from './Guide'
import { MyInfo } from './MyInfo'
import { NewRequest } from './NewRequest'

const KEEPS_GOING = '로그아웃해도 요청은 그대로 이어져요.'

/** 어르신이 아닌 사람이 대신 신청했을 때의 안내 */
const PROXY_TEXT: Record<Requester, string | null> = {
  elder: null,
  guardian: '보호자가 대신 신청했어요.',
  center: '주민센터에서 대신 신청했어요.',
  applicant: '다른 분이 대신 신청했어요.',
}

export function ElderPage() {
  const user = useUser()
  return user.consent_required ? <FirstLogin /> : <ElderHome senior_id={user.profile_id} />
}

/** 진행 중인 요청이 있으면 그 상황을, 없으면 마이크를 보여 준다. */
function ElderHome({ senior_id }: { senior_id: string }) {
  const { data, error, refresh, dismissClosed } = useSeniorRequest(senior_id)
  const [guiding, setGuiding] = useState(() => !isGuideHidden())
  const [showingInfo, setShowingInfo] = useState(false)

  if (!data) {
    return error ? (
      <Screen title="온달">
        <RetryMessage text={error.message} onRetry={refresh} />
        <LogoutButton />
      </Screen>
    ) : (
      <Loading />
    )
  }
  const { senior, active, closed } = data
  if (active?.ondal_id) return <Progress data={data} request={active} offline={!!error} onChanged={refresh} />
  if (active) return <Choose request={active} lost={data.lost_ondal} onChanged={refresh} />
  if (closed) return <Closed request={closed} onClose={dismissClosed} />
  if (guiding) return <Guide onClose={() => setGuiding(false)} />
  if (showingInfo) {
    return <MyInfo senior={senior} onChanged={refresh} onBack={() => setShowingInfo(false)} />
  }
  return (
    <NewRequest
      senior={senior}
      onSaved={refresh}
      top={<FamilyRequests />}
      bottom={
        <>
          <BigButton tone="quiet" onClick={() => setGuiding(true)}>
            사용법 보기
          </BigButton>
          <BigButton tone="quiet" onClick={() => setShowingInfo(true)}>
            내 정보와 가족
          </BigButton>
          <LogoutButton />
        </>
      }
    />
  )
}

interface ChooseProps {
  request: RequestDetail
  lost: boolean
  onChanged: () => void
}

function Choose({ request, lost, onChanged }: ChooseProps) {
  const message = lost
    ? '고르신 온달이 이번에는 어려워요. 다른 온달을 골라 주세요.'
    : '마음에 드는 분을 눌러 주세요.'
  useSpeak(`어떤 온달을 부를까요? ${message}`)
  const proxy = PROXY_TEXT[request.requested_by]
  return (
    <Screen title="어떤 온달을 부를까요?">
      <p>{message}</p>
      {proxy && (
        <>
          <p>{proxy}</p>
          <RequestCard request={request} />
        </>
      )}
      <ChooseOndal request={request} onChanged={onChanged} />
      <CancelRequest request={request} onChanged={onChanged} />
      <LogoutButton note={KEEPS_GOING} />
    </Screen>
  )
}

interface ProgressProps {
  data: SeniorRequest
  request: RequestDetail
  offline: boolean
  onChanged: () => void
}

function Progress({ data, request, offline, onChanged }: ProgressProps) {
  const late = data.status?.no_show_warning ? ' 온달이 약속보다 많이 늦고 있어요.' : ''
  const speakAgain = useSpeak(progressText(request) + late)
  return (
    <Screen title="지금 이렇게 되고 있어요">
      {offline && <p role="status">연결이 불안해요. 마지막으로 본 내용이에요.</p>}
      <RequestProgress request={request} status={data.status} onChanged={onChanged} />
      <BigButton tone="plain" onClick={speakAgain}>
        다시 듣기
      </BigButton>
      <LogoutButton note={KEEPS_GOING} />
    </Screen>
  )
}

/** 끝났거나 취소된 요청을 확인할 때까지 보여 준다. 끝난 요청은 온달을 평가하게 한다. */
function Closed({ request, onClose }: { request: RequestDetail; onClose: () => void }) {
  return request.status === 'done' ? (
    <ElderReview request={request} onDone={onClose} />
  ) : (
    <Canceled request={request} onClose={onClose} />
  )
}

function Canceled({ request, onClose }: { request: RequestDetail; onClose: () => void }) {
  const message = progressText(request)
  const reason = request.cancel_reason === 'no_show' ? '온달이 오지 않아 취소했어요.' : ''
  useSpeak(`${message} ${reason}`)
  return (
    <Screen title={message}>
      {reason && <p>{reason}</p>}
      <RequestCard request={request} />
      <BigButton className="min-h-24 text-3xl" onClick={onClose}>
        확인했어요
      </BigButton>
    </Screen>
  )
}
