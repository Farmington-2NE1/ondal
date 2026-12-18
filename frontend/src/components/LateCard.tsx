import { useState } from 'react'
import { replaceLateRequest } from '../api/requests'
import { useAction } from '../hooks/useAction'
import { formatTime } from '../lib/format'
import { isLate } from '../lib/late'
import type { Ondal, RequestDetail, Requester } from '../types'
import { BigButton } from './BigButton'
import { CallButton } from './CallButton'
import { ErrorText } from './messages'

interface Props {
  request: RequestDetail
  ondal: Ondal
  /** 다른 온달을 고르면 누가 취소한 것으로 남길지 */
  by: Requester
}

/** 도착 예정 시각이 10분 지나도 온달이 오지 않을 때만 보인다. */
export function LateCard({ request, ondal, by }: Props) {
  const [asking, setAsking] = useState(false)
  const { run, pending, error } = useAction()

  if (!isLate(request)) return null
  return (
    <section role="alert" className="grid gap-3 rounded-2xl border-4 border-gray-900 p-5">
      <h2 className="text-2xl font-bold">온달이 늦고 있어요</h2>
      <p>{request.etaAt && formatTime(request.etaAt)}에 도착하기로 했어요. 먼저 전화해 보세요.</p>
      <CallButton name={ondal.name} phone={ondal.phone} />
      {asking ? (
        <>
          <p className="font-bold">{ondal.name}님은 취소하고 다른 온달을 부를까요?</p>
          <BigButton disabled={pending} onClick={() => run(() => replaceLateRequest(request.id, by))}>
            네, 다시 고를게요
          </BigButton>
          <BigButton tone="plain" disabled={pending} onClick={() => setAsking(false)}>
            더 기다릴게요
          </BigButton>
        </>
      ) : (
        <BigButton onClick={() => setAsking(true)}>다른 온달 고르기</BigButton>
      )}
      <ErrorText text={error} />
    </section>
  )
}
