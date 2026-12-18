import { useState } from 'react'

/** 버튼을 눌러 실행하는 일. 하는 동안 다시 누르지 못하게 하고 오류 문구를 담아 둔다. */
export function useAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>) {
    setPending(true)
    setError(null)
    try {
      await action()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '잠시 후 다시 해 주세요.')
    } finally {
      setPending(false)
    }
  }

  return { run, pending, error }
}
