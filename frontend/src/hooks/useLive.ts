import { useCallback, useEffect, useRef, useState } from 'react'

const POLL_MS = 2000

/**
 * 데이터를 불러오고 2초마다 다시 읽는다. 앞 요청이 끝나지 않았으면 겹쳐 부르지 않는다.
 * 처음 불러오는 동안 data는 undefined다. 실패하면 마지막 data를 그대로 둔다.
 */
export function useLive<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; failed: boolean }>({ failed: false })
  const loadRef = useRef(load)
  const busyRef = useRef(false)
  const aliveRef = useRef(true)
  useEffect(() => {
    loadRef.current = load
  })

  const refresh = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    try {
      const data = await loadRef.current()
      if (aliveRef.current) setState({ data, failed: false })
    } catch {
      if (aliveRef.current) setState((previous) => ({ ...previous, failed: true }))
    } finally {
      busyRef.current = false
    }
  }, [])

  useEffect(() => {
    aliveRef.current = true
    void refresh()
    const timer = setInterval(refresh, POLL_MS)
    return () => {
      aliveRef.current = false
      clearInterval(timer)
    }
  }, [refresh])

  return { ...state, refresh }
}
