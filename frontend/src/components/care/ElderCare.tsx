import { useState, type ReactNode } from 'react'
import { listElderRequests } from '../../api/requests'
import { useLive } from '../../hooks/useLive'
import { useStatusToast } from '../../hooks/useStatusToast'
import type { Elder, Requester } from '../../types'
import { BigButton } from '../BigButton'
import { ChooseOndal } from '../ChooseOndal'
import { Loading, RetryMessage, Toast } from '../messages'
import { RequestCard } from '../RequestCard'
import { Screen } from '../Screen'
import { StatusBadge } from '../StatusBadge'
import { CurrentRequest } from './CurrentRequest'
import { PastRequests } from './PastRequests'
import { ProxyRequestForm } from './ProxyRequestForm'
import { toastFor } from './toastFor'

interface Props {
  elder: Elder
  /** 대리 신청이나 취소를 하면 누가 한 것으로 남길지 */
  requestedBy: Requester
  onBack?: () => void
  /** 제목 바로 아래에 넣을 내용 */
  intro?: ReactNode
  /** 맨 아래에 넣을 내용 */
  footer?: ReactNode
}

/** 어르신 한 분의 진행 상황과 대리 신청. 보호자와 주민센터가 함께 쓴다. */
export function ElderCare({ elder, requestedBy, onBack, intro, footer }: Props) {
  const { data: requests, failed, refresh } = useLive(() => listElderRequests(elder.id))
  const [requesting, setRequesting] = useState(false)
  const toast = useStatusToast(requests, toastFor)
  const current = requests?.find((r) => r.status !== 'done' && r.status !== 'canceled')
  const past = requests?.filter((r) => r !== current) ?? []

  if (requesting && !current) {
    return (
      <ProxyRequestForm
        elder={elder}
        requestedBy={requestedBy}
        onClose={() => setRequesting(false)}
      />
    )
  }

  return (
    <>
      <Toast text={toast} />
      <Screen title={`${elder.name} 어르신`} onBack={onBack}>
        {intro}
        {!requests &&
          (failed ? (
            <RetryMessage text="요청을 불러오지 못했어요." onRetry={refresh} />
          ) : (
            <Loading />
          ))}
        {requests && !current && (
          <>
            <p>지금 진행 중인 도움이 없어요.</p>
            <BigButton onClick={() => setRequesting(true)}>대신 신청하기</BigButton>
          </>
        )}
        {current && !current.ondal && (
          <>
            <RequestCard request={current} badge={<StatusBadge status={current.status} />} />
            <h2 className="text-2xl font-bold">어떤 온달을 부를까요?</h2>
            <ChooseOndal request={current} by={requestedBy} />
          </>
        )}
        {current?.ondal && (
          <CurrentRequest request={current} ondal={current.ondal} by={requestedBy} />
        )}
        {past.length > 0 && <PastRequests requests={past} />}
        {footer}
      </Screen>
    </>
  )
}
