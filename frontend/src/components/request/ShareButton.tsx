import { useState } from 'react'
import { createShareToken } from '../../api/requests'
import { useAction } from '../../hooks/useAction'
import { BigButton } from '../BigButton'
import { ErrorText } from '../messages'

/** 누를 때마다 공유 링크를 새로 받아 복사한다. 요청 id는 링크에 쓰지 않는다. */
export function ShareButton({ request_id }: { request_id: string }) {
  const [message, setMessage] = useState<string | null>(null)
  const { run, pending, error } = useAction()

  function share() {
    void run(async () => {
      const { share_url } = await createShareToken(request_id)
      const url = new URL(share_url, window.location.origin).href
      try {
        await navigator.clipboard.writeText(url)
        setMessage('링크를 복사했어요. 가족에게 붙여 넣어 보내세요.')
      } catch {
        // HTTPS가 아니면 복사할 수 없어 주소를 그대로 보여 준다.
        setMessage(url)
      }
    })
  }

  return (
    <>
      <BigButton tone="plain" disabled={pending} onClick={share}>
        진행 상황 공유하기
      </BigButton>
      <ErrorText text={error} />
      {message && (
        <p
          role="status"
          className="t-body break-all rounded-btn border-2 border-primary bg-primary-soft p-3 font-bold text-ink"
        >
          {message}
        </p>
      )}
    </>
  )
}
