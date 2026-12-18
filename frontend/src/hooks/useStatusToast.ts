import { useEffect, useRef, useState } from 'react'
import type { RequestDetail } from '../types'

const SHOW_MS = 4000

/** 보고 있는 요청의 상태가 바뀌면 잠깐 띄울 문구를 돌려준다. */
export function useStatusToast(
  requests: RequestDetail[] | undefined,
  messageFor: (request: RequestDetail) => string | null,
): string | null {
  const [message, setMessage] = useState<string | null>(null)
  const seen = useRef<Map<string, string> | null>(null)

  // messageFor는 그릴 때마다 새로 만들어지므로 requests가 바뀔 때만 확인한다.
  useEffect(() => {
    if (!requests) return
    const before = seen.current
    seen.current = new Map(requests.map((r) => [r.id, r.status]))
    if (!before) return
    // 온달을 다시 고르면 취소된 요청과 새 요청이 한꺼번에 바뀌므로, 알릴 문구가 있는 것을 찾는다.
    const next = requests
      .filter((r) => before.get(r.id) !== r.status)
      .map(messageFor)
      .find(Boolean)
    if (next) setMessage(next)
  }, [requests])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), SHOW_MS)
    return () => clearTimeout(timer)
  }, [message])

  return message
}
