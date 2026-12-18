import { useState } from 'react'
import type { CallOptions } from '../api/client'
import { cancelRequest } from '../api/requests'
import { useAction } from '../hooks/useAction'
import type { RequestDetail } from '../types'
import { BigButton } from './BigButton'
import { ErrorText } from './messages'

interface Props {
  request: RequestDetail
  options?: CallOptions
  refresh: () => Promise<unknown>
}

/** 온달이 수락하기 전에만 취소할 수 있다. */
export function CancelButton({ request, options, refresh }: Props) {
  const [asking, setAsking] = useState(false)
  const { run, pending, error } = useAction(refresh)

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
      <ErrorText text={error} />
      <BigButton
        disabled={pending}
        onClick={() =>
          run(async () => {
            await cancelRequest(request.id, request.version, options)
            await refresh()
          })
        }
      >
        네, 취소할게요
      </BigButton>
      <BigButton tone="plain" disabled={pending} onClick={() => setAsking(false)}>
        아니요
      </BigButton>
    </section>
  )
}
