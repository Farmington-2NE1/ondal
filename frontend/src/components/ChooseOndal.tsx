import { useCallback, useEffect, useState } from 'react'
import { assignOndal, cancelRequest, listRecommendations, releaseOndal, searchAgain } from '../api/requests'
import { useAction } from '../hooks/useAction'
import type { Recommendation, RequestDetail, Requester } from '../types'
import { BigButton } from './BigButton'
import { ErrorText, Loading, RetryMessage } from './messages'
import { OndalCard } from './OndalCard'
import { ReasonButton } from './ReasonButton'

interface Props {
  request: RequestDetail
  /** 취소하면 누가 취소한 것으로 남길지 */
  by: Requester
  /** 추천할 온달이 없을 때 덧붙일 안내 */
  emptyHint?: string
}

/** 추천받은 온달 중 한 명을 직접 고른다. 어르신과 대신 신청하는 사람이 함께 쓴다. */
export function ChooseOndal({ request, by, emptyHint }: Props) {
  const [options, setOptions] = useState<Recommendation[]>()
  const [failed, setFailed] = useState(false)
  const { run, pending, error } = useAction()
  const declinedCount = request.declinedOndalIds.length

  const load = useCallback(() => {
    setFailed(false)
    setOptions(undefined)
    listRecommendations(request.id).then(setOptions, () => setFailed(true))
  }, [request.id])

  // 거절된 온달이 바뀌면 추천도 다시 받는다.
  useEffect(load, [load, declinedCount])

  return (
    <div className="grid gap-4">
      {declinedCount > 0 && <p>고르신 온달이 이번에는 어려워요. 다른 온달을 골라 주세요.</p>}
      {failed && <RetryMessage text="온달을 찾지 못했어요." onRetry={load} />}
      {!failed && !options && <Loading text="가까운 온달을 찾고 있어요…" />}
      {options?.length === 0 && (
        <RetryMessage
          text={`근처에 부를 수 있는 온달이 없어요. ${emptyHint ?? ''}`}
          onRetry={() =>
            run(async () => {
              await searchAgain(request.id)
              load()
            })
          }
        />
      )}
      {options?.map(({ ondal, distanceKm, reason }, index) => (
        <button
          key={ondal.id}
          type="button"
          disabled={pending}
          className={`rounded-2xl p-5 disabled:opacity-40 ${index === 0 ? 'border-4 border-gray-900' : 'border-2 border-gray-300'}`}
          onClick={() => run(() => assignOndal(request.id, ondal.id))}
        >
          {index === 0 && <p className="mb-3 text-left font-bold">가장 추천해요</p>}
          <OndalCard ondal={ondal} distanceKm={distanceKm} reason={reason} />
        </button>
      ))}
      <ErrorText text={error} />
      <CancelButton request={request} by={by} />
    </div>
  )
}

const NO_ANSWER_MS = 10 * 60_000

/** 고른 온달이 10분 안에 대답하지 않으면 다른 온달을 고르게 한다. */
export function NoAnswerButton({ request }: { request: RequestDetail }) {
  const { run, pending, error } = useAction()
  const late =
    request.status === 'waiting' &&
    request.assignedAt !== null &&
    Date.now() - Date.parse(request.assignedAt) > NO_ANSWER_MS

  if (!late) return null
  return (
    <>
      <BigButton disabled={pending} onClick={() => run(() => releaseOndal(request.id))}>
        대답이 늦네요. 다른 온달 고르기
      </BigButton>
      <ErrorText text={error} />
    </>
  )
}

/** 도착하기 전까지 보인다. 수락된 뒤에는 사유를 묻는다. */
export function CancelButton({ request, by }: { request: RequestDetail; by: Requester }) {
  const [asking, setAsking] = useState(false)
  const { run, pending, error } = useAction()

  if (request.status === 'accepted' || request.status === 'moving') {
    return (
      <ReasonButton
        label="요청 취소하기"
        question="왜 취소하세요?"
        hint="고르시면 바로 취소되고 온달에게 알려요."
        reasons={['schedule', 'noContact', 'other']}
        onPick={(reason) => cancelRequest(request.id, by, reason)}
      />
    )
  }
  if (request.status !== 'waiting') return null
  if (!asking) {
    return (
      <BigButton tone="quiet" onClick={() => setAsking(true)}>
        요청 취소하기
      </BigButton>
    )
  }
  return (
    <div className="grid gap-3 rounded-2xl border-2 border-gray-300 p-5">
      <p className="text-center font-bold">정말 취소할까요?</p>
      <BigButton disabled={pending} onClick={() => run(() => cancelRequest(request.id, by, null))}>
        네, 취소할게요
      </BigButton>
      <BigButton tone="plain" disabled={pending} onClick={() => setAsking(false)}>
        아니요
      </BigButton>
      <ErrorText text={error} />
    </div>
  )
}
