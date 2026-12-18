import { useState, type ReactNode } from 'react'
import { listElderRequests } from '../../api/requests'
import { useLive } from '../../hooks/useLive'
import { useStatusToast } from '../../hooks/useStatusToast'
import type { RequestDetail, Status } from '../../types'
import { BigButton } from '../BigButton'
import { Loading, RetryMessage } from '../messages'
import { Screen } from '../Screen'
import { CurrentRequest } from './CurrentRequest'
import { PastRequests } from './PastRequests'
import { ProxyRequestForm } from './ProxyRequestForm'
import { cancelText } from './shared'
import { Toast } from './Toast'

const TOAST: Partial<Record<Status, string>> = {
  accepted: '온달이 요청을 수락했어요.',
  moving: '온달이 출발했어요.',
  arrived: '온달이 도착했어요.',
  done: '도움이 끝났어요.',
}

function toastFor(now: RequestDetail, before: RequestDetail | undefined): string | null {
  if (!before) return null
  if (now.status !== before.status) {
    return now.status === 'canceled' ? cancelText(now) : (TOAST[now.status] ?? null)
  }
  if (before.ondal_id && !now.ondal_id) return '고른 온달이 어려워요. 다른 온달을 골라 주세요.'
  if (before.eta_at && now.eta_at && before.eta_at !== now.eta_at) {
    return '도착 예정 시각이 바뀌었어요.'
  }
  return null
}

interface Props {
  seniorId: string
  /** 화면 제목 */
  name: string
  requestedBy: 'guardian' | 'center'
  onBack?: () => void
  /** 맨 아래에 넣을 내용 */
  footer?: ReactNode
}

/** 어르신 한 분의 진행 상황과 대리 신청. 보호자와 주민센터가 함께 쓴다. */
export function ElderCare({ seniorId, name, requestedBy, onBack, footer }: Props) {
  const {
    data: requests,
    error,
    refresh,
  } = useLive(seniorId, (signal) => listElderRequests(seniorId, { signal }))
  const [requesting, setRequesting] = useState(false)
  const toast = useStatusToast(requests, toastFor)

  const finished = (r: RequestDetail) => r.status === 'done' || r.status === 'canceled'
  const current = requests?.find((r) => !finished(r))
  const past = requests?.filter(finished) ?? []

  if (requesting && !current) {
    return (
      <ProxyRequestForm
        seniorId={seniorId}
        requestedBy={requestedBy}
        onBack={() => setRequesting(false)}
        onCreated={async () => {
          await refresh()
          setRequesting(false)
        }}
      />
    )
  }
  return (
    <>
      <Toast text={toast} />
      <Screen title={name} onBack={onBack}>
        {!requests && (error ? <RetryMessage text={error.message} onRetry={refresh} /> : <Loading />)}
        {requests && error && (
          <p role="status" className="break-keep font-bold text-amber-800">
            연결이 잠시 끊겼어요. 마지막으로 받은 내용이에요.
          </p>
        )}
        {requests && !current && (
          <>
            <p>지금 진행 중인 도움이 없어요.</p>
            <BigButton onClick={() => setRequesting(true)}>대신 신청하기</BigButton>
          </>
        )}
        {current && <CurrentRequest key={current.id} request={current} refresh={refresh} />}
        {past.length > 0 && <PastRequests requests={past} />}
        {footer}
      </Screen>
    </>
  )
}
