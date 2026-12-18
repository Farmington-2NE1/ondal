import { useRef, useState } from 'react'
import { isConflict } from '../api/client'

/**
 * 버튼을 눌러 실행하는 일. 하는 동안 다시 누르지 못하게 하고 오류 문구를 담아 둔다.
 * onConflict: 다른 사람이 먼저 바꿨을 때(409) 부른다. 보통 useLive의 refresh를 넣는다.
 */
export function useAction(onConflict?: () => unknown) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)

  /** 끝까지 됐으면 true */
  async function run(action: () => Promise<unknown>): Promise<boolean> {
    if (busyRef.current) return false
    busyRef.current = true
    setPending(true)
    setError(null)
    try {
      await action()
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '잠시 후 다시 해 주세요.')
      if (isConflict(cause)) onConflict?.()
      return false
    } finally {
      busyRef.current = false
      setPending(false)
    }
  }

  return { run, pending, error }
}
