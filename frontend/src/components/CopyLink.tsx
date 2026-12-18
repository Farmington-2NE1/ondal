import { useState } from 'react'
import { BigButton } from './BigButton'

interface Props {
  /** /로 시작하는 주소 */
  path: string
  label: string
  done: string
}

export function CopyLink({ path, label, done }: Props) {
  const [message, setMessage] = useState<string | null>(null)
  const url = location.origin + path

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setMessage(done)
    } catch {
      // HTTPS가 아니면 복사할 수 없어 주소를 그대로 보여 준다.
      setMessage(url)
    }
  }

  return (
    <>
      <BigButton tone="plain" onClick={copy}>
        {label}
      </BigButton>
      {message && (
        <p role="status" className="break-all">
          {message}
        </p>
      )}
    </>
  )
}
