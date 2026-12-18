import { useEffect, useState } from 'react'
import { assignOndal, listRecommendations, searchAgain } from '../../api/requests'
import { useAction } from '../../hooks/useAction'
import type { Recommendation, RequestDetail } from '../../types'
import { ErrorText, Loading, RetryMessage } from '../messages'
import { OndalInfo } from './OndalInfo'

interface Props {
  request: Pick<RequestDetail, 'id' | 'version'>
  /** 골랐거나 요청이 바뀌었을 때. useLive의 refresh를 넣는다. */
  onChanged: () => void
  /** 로그인 없이 첫 방문을 신청한 사람의 manage_token */
  visit_token?: string
}

/** 추천받은 온달(최대 3명) 중 한 명을 직접 고른다. 저절로 정해지지 않는다. */
export function ChooseOndal({ request: { id, version }, onChanged, visit_token }: Props) {
  const [options, setOptions] = useState<Recommendation[]>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { run, pending, error } = useAction(onChanged)

  // 거절하거나 답이 없으면 version이 오른다. 그때 추천도 다시 받는다.
  useEffect(() => {
    const controller = new AbortController()
    setFailed(false)
    setOptions(undefined)
    listRecommendations(id, { signal: controller.signal, visit_token }).then(setOptions, () => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [id, version, visit_token, attempt])

  if (failed) {
    return (
      <RetryMessage text="온달을 찾지 못했어요." onRetry={() => setAttempt((count) => count + 1)} />
    )
  }
  if (!options) return <Loading text="가까운 온달을 찾고 있어요…" />
  if (options.length === 0) {
    return (
      <>
        <RetryMessage
          text="지금은 부를 수 있는 온달이 근처에 없어요."
          onRetry={() =>
            run(async () => {
              const result = await searchAgain(id, version, { visit_token })
              setOptions(result.recommendations)
              onChanged()
            })
          }
        />
        <ErrorText text={error} />
      </>
    )
  }
  return (
    <div className="grid gap-4">
      {options.map((option, index) => (
        <button
          key={option.ondal.id}
          type="button"
          disabled={pending}
          className={`rounded-card border-4 p-5 disabled:opacity-40 ${index === 0 ? 'border-primary bg-primary-soft' : 'border-line bg-card'}`}
          onClick={() =>
            run(async () => {
              await assignOndal(id, option.ondal.id, version, 'recommendation', { visit_token })
              onChanged()
            })
          }
        >
          {index === 0 && <p className="mb-3 text-left font-bold">가장 추천해요</p>}
          <OndalInfo ondal={option.ondal} recommendation={option} />
        </button>
      ))}
      <p className="t-small text-sub">거리는 어르신 댁에서부터의 어림값이에요.</p>
      <ErrorText text={error} />
    </div>
  )
}
