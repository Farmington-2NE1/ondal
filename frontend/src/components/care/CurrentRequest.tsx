import { CallButton } from '../CallButton'
import { CancelButton, NoAnswerButton } from '../ChooseOndal'
import { CopyLink } from '../CopyLink'
import { LateCard } from '../LateCard'
import { OndalCard } from '../OndalCard'
import { RequestCard } from '../RequestCard'
import { StatusBadge } from '../StatusBadge'
import { StatusTimeline } from '../StatusTimeline'
import { etaText } from '../../lib/format'
import { isLate } from '../../lib/late'
import type { Ondal, RequestDetail, Requester } from '../../types'

interface Props {
  request: RequestDetail
  ondal: Ondal
  /** 지금 보고 있는 사람. 취소하면 이 사람이 취소한 것으로 남는다. */
  by: Requester
}

export function CurrentRequest({ request, ondal, by }: Props) {
  const late = isLate(request)
  return (
    <>
      <RequestCard request={request} badge={<StatusBadge status={request.status} />} />
      <LateCard request={request} ondal={ondal} by={by} />
      {request.status === 'moving' && request.etaAt && !late && (
        <p className="text-center text-2xl font-bold">{etaText(request.etaAt)}</p>
      )}
      <section className="rounded-2xl border-2 border-gray-300 p-5">
        <OndalCard ondal={ondal} />
      </section>
      <StatusTimeline times={request.times} />
      <NoAnswerButton request={request} />
      {request.status !== 'waiting' && !late && (
        <CallButton name={ondal.name} phone={ondal.phone} />
      )}
      <CancelButton request={request} by={by} />
      <CopyLink
        path={`/share/${request.id}`}
        label="진행 상황 공유하기"
        done="링크를 복사했어요. 가족에게 붙여 넣어 보내세요."
      />
    </>
  )
}
