import { useState } from 'react'
import { cancelRequest, confirmNoShow } from '../../api/requests'
import { useAction } from '../../hooks/useAction'
import type { RequestDetail } from '../../types'
import { BigButton } from '../BigButton'
import { ErrorText } from '../messages'

interface Props {
  request: Pick<RequestDetail, 'id' | 'version' | 'status'>
  /** 취소했거나 요청이 바뀌었을 때. useLive의 refresh를 넣는다. */
  onChanged: () => void
  visit_token?: string
}

/** 온달이 수락하기 전(waiting)에만 보인다. */
export function CancelRequest({ request, onChanged, visit_token }: Props) {
  const [asking, setAsking] = useState(false)
  const { run, pending, error } = useAction(onChanged)

  if (request.status !== 'waiting') return null
  if (!asking) {
    return (
      <BigButton tone="quiet" onClick={() => setAsking(true)}>
        요청 취소하기
      </BigButton>
    )
  }
  return (
    <section className="t-body grid gap-3 rounded-card border-4 border-line bg-card p-5">
      <p className="text-center font-bold">정말 취소할까요?</p>
      <BigButton
        disabled={pending}
        onClick={() =>
          run(async () => {
            await cancelRequest(request.id, request.version, { visit_token })
            onChanged()
          })
        }
      >
        네, 취소할게요
      </BigButton>
      <BigButton tone="plain" disabled={pending} onClick={() => setAsking(false)}>
        아니요
      </BigButton>
      <ErrorText text={error} />
    </section>
  )
}

/** 도착 예정에서 30분이 지났을 때(no_show_warning)만 보여 준다. 저절로 취소하지 않는다. */
export function NoShowCard({ request, onChanged, visit_token }: Props) {
  const [waiting, setWaiting] = useState(false)
  const { run, pending, error } = useAction(onChanged)

  return (
    <section className="t-body grid gap-3 rounded-card border-4 border-primary bg-primary-tint p-5 text-ink">
      <p className="font-bold">온달이 약속보다 30분 넘게 늦고 있어요.</p>
      <ErrorText text={error} />
      {waiting ? (
        <BigButton tone="quiet" onClick={() => setWaiting(false)}>
          그만 기다릴게요
        </BigButton>
      ) : (
        <>
          <p>오지 않았다면 이 요청을 취소하고 새로 부탁할 수 있어요.</p>
          <BigButton
            disabled={pending}
            onClick={() =>
              run(async () => {
                await confirmNoShow(request.id, request.version, { visit_token })
                onChanged()
              })
            }
          >
            오지 않았어요. 취소할게요
          </BigButton>
          <BigButton tone="plain" disabled={pending} onClick={() => setWaiting(true)}>
            조금 더 기다릴게요
          </BigButton>
        </>
      )}
    </section>
  )
}
