import { useEffect, useState } from 'react'
import type { CallOptions } from '../api/client'
import { createRecruitment, listApplicants } from '../api/recruitment'
import { assignOndal, listRecommendations, searchAgain } from '../api/requests'
import { useAction } from '../hooks/useAction'
import { useLive } from '../hooks/useLive'
import type { Recommendation, RequestDetail } from '../types'
import { BigButton } from './BigButton'
import { CancelButton } from './CancelButton'
import { ErrorText, Loading, RetryMessage } from './messages'
import { OndalCard } from './OndalCard'

interface Props {
  request: RequestDetail
  /** 로그인 없는 첫 방문 신청자는 { visit_token } */
  options?: CallOptions
  refresh: () => Promise<unknown>
  /** 추천할 온달이 없을 때 덧붙일 안내 */
  emptyHint?: string
}

/** 추천받거나 지원한 온달 중 한 명을 직접 고른다. 자동으로 정해지지 않는다. */
export function ChooseOndal({ request, options, refresh, emptyHint }: Props) {
  const { id, version } = request
  const visitToken = options?.visit_token
  const [found, setFound] = useState<Recommendation[]>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [postId, setPostId] = useState<string | null>(null)
  const { run, pending, error } = useAction(refresh)

  // 거절·재검색으로 version이 바뀌면 다시 받는다. 고르는 동안 순서가 바뀌지 않게 폴링하지 않는다.
  useEffect(() => {
    const controller = new AbortController()
    setFound(undefined)
    setFailed(false)
    listRecommendations(id, { visit_token: visitToken, signal: controller.signal }).then(
      setFound,
      () => {
        if (!controller.signal.aborted) setFailed(true)
      },
    )
    return () => controller.abort()
  }, [id, version, visitToken, attempt])

  const pick = (ondalId: string, source: 'recommendation' | 'recruitment') =>
    void run(async () => {
      await assignOndal(id, ondalId, version, source, options)
      await refresh()
    })

  const recruit = () =>
    void run(async () => {
      const post = await createRecruitment(id, version, options)
      setPostId(post.id)
      await refresh()
    })

  const again = () =>
    void run(async () => {
      await searchAgain(id, version, options)
      await refresh()
      setAttempt((n) => n + 1)
    })

  return (
    <div className="grid gap-4 break-keep">
      <h2 className="t-title font-bold">어떤 온달을 부를까요?</h2>
      <ErrorText text={error} />
      {failed && (
        <RetryMessage text="온달을 찾지 못했어요." onRetry={() => setAttempt((n) => n + 1)} />
      )}
      {!failed && !found && <Loading text="가까운 온달을 찾고 있어요…" />}
      {found?.length === 0 && (
        <>
          <p>근처에 부를 수 있는 온달이 없어요. {emptyHint}</p>
          <BigButton tone="plain" disabled={pending} onClick={again}>
            다시 찾기
          </BigButton>
        </>
      )}
      {found?.map((item, index) => (
        <PickButton
          key={item.ondal.id}
          item={item}
          first={index === 0}
          disabled={pending}
          onPick={() => pick(item.ondal.id, 'recommendation')}
        />
      ))}
      {postId ? (
        <Applicants
          postId={postId}
          options={options}
          disabled={pending}
          onPick={(ondalId) => pick(ondalId, 'recruitment')}
        />
      ) : (
        <BigButton tone="plain" disabled={pending} onClick={recruit}>
          도와줄 온달 모집하기
        </BigButton>
      )}
      <CancelButton request={request} options={options} refresh={refresh} />
    </div>
  )
}

interface PickButtonProps {
  item: Recommendation
  first?: boolean
  disabled: boolean
  onPick: () => void
}

function PickButton({ item, first = false, disabled, onPick }: PickButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={`flex min-h-[56px] w-full flex-col justify-center rounded-card border-2 p-5 text-left disabled:opacity-40 ${first ? 'border-primary bg-primary-soft' : 'border-line bg-card'}`}
      onClick={onPick}
    >
      {first && <p className="mb-3 font-bold">가장 추천해요</p>}
      <OndalCard
        ondal={item.ondal}
        distanceKm={item.distance_km}
        reasons={item.reasons}
        badges={item.badges}
      />
    </button>
  )
}

interface ApplicantsProps {
  postId: string
  options?: CallOptions
  disabled: boolean
  onPick: (ondalId: string) => void
}

function Applicants({ postId, options, disabled, onPick }: ApplicantsProps) {
  const { data, error } = useLive(postId, (signal) => listApplicants(postId, { ...options, signal }))
  const applied = data?.filter((item) => item.application_status === 'applied')
  return (
    <section className="grid gap-4 border-t-2 border-line pt-4">
      <h3 className="t-btn font-bold">지원한 온달</h3>
      {!applied && !error && <Loading />}
      <ErrorText text={!applied && error ? error.message : null} />
      {applied?.length === 0 && (
        <p>모집하고 있어요. 온달이 지원하면 여기에 나타나고, 직접 골라야 정해져요.</p>
      )}
      {applied?.map((item) => (
        <PickButton
          key={item.ondal.id}
          item={item}
          disabled={disabled}
          onPick={() => onPick(item.ondal.id)}
        />
      ))}
    </section>
  )
}
