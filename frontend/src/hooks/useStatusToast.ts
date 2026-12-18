import { useEffect, useRef, useState } from 'react'
import type { RequestDetail } from '../types'

const SHOW_MS = 4000

/**
 * 2초마다 읽은 요청을 앞의 것과 비교해, 바뀌었을 때만 잠깐 띄울 문구를 돌려준다.
 * 처음 읽은 내용은 알리지 않는다. before가 없으면 새로 나타난 요청이다.
 */
export function useStatusToast(
  requests: RequestDetail[] | undefined,
  messageFor: (now: RequestDetail, before: RequestDetail | undefined) => string | null,
): string | null {
  const [toast, setToast] = useState<{ text: string } | null>(null)
  const seenRef = useRef<RequestDetail[] | null>(null)
  const messageRef = useRef(messageFor)
  useEffect(() => {
    messageRef.current = messageFor
  })

  useEffect(() => {
    if (!requests) return
    const seen = seenRef.current
    seenRef.current = requests
    if (!seen || seen === requests) return
    const text = requests
      .map((now) => messageRef.current(now, seen.find((before) => before.id === now.id)))
      .find(Boolean)
    if (text) setToast({ text })
  }, [requests])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), SHOW_MS)
    return () => clearTimeout(timer)
  }, [toast])

  return toast?.text ?? null
}
