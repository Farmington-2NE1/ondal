import { useCallback, useEffect, useRef, useState } from 'react'

const POLL_MS = 2000

interface Loaded<T> {
  key: string
  data?: T
  error: Error | null
}

/**
 * 데이터를 불러오고 2초마다 다시 읽는다. 폴링은 이 훅에서만 한다.
 *
 *   const { data, error, refresh } = useLive(request.id, (signal) => getRequest(request.id, { signal }))
 *
 * key가 바뀌면 이전 응답을 버리고 처음부터 불러온다. null이면 쉬고 있는다.
 * 처음 불러오는 동안 data는 undefined다. 실패하면 마지막 data를 두고 error만 채운다.
 * 내용을 바꾼 뒤에는 refresh()로 곧바로 다시 읽는다.
 */
export function useLive<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>) {
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null)
  const loadRef = useRef(load)
  const runningRef = useRef<AbortController | null>(null)
  useEffect(() => {
    loadRef.current = load
  })

  const read = useCallback(async () => {
    if (key === null) return
    const controller = new AbortController()
    runningRef.current = controller
    try {
      const data = await loadRef.current(controller.signal)
      if (!controller.signal.aborted) setLoaded({ key, data, error: null })
    } catch (cause) {
      if (controller.signal.aborted) return
      const error = cause instanceof Error ? cause : new Error('잠시 후 다시 해 주세요.')
      setLoaded((previous) => ({
        key,
        data: previous?.key === key ? previous.data : undefined,
        error,
      }))
    } finally {
      if (runningRef.current === controller) runningRef.current = null
    }
  }, [key])

  /** 읽고 있던 예전 내용은 버리고 지금 다시 읽는다. */
  const refresh = useCallback(() => {
    runningRef.current?.abort()
    return read()
  }, [read])

  useEffect(() => {
    void read()
    // 앞 요청이 끝나지 않았으면 겹쳐 부르지 않는다.
    const timer = setInterval(() => {
      if (!runningRef.current) void read()
    }, POLL_MS)
    return () => {
      clearInterval(timer)
      runningRef.current?.abort()
      runningRef.current = null
    }
  }, [read])

  const current = loaded?.key === key ? loaded : null
  return { data: current?.data, error: current?.error ?? null, refresh }
}
