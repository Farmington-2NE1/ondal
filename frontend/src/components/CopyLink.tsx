import { useState } from 'react'
import { useAction } from '../hooks/useAction'
import { BigButton } from './BigButton'
import { ErrorText } from './messages'

interface Props {
  label: string
  /** 복사한 뒤의 안내 */
  done: string
  /** /로 시작하는 주소를 준다. 서버에서 새로 만들어야 하면 그때 만든다. */
  getPath: () => string | Promise<string>
}

export function CopyLink({ label, done, getPath }: Props) {
  const [message, setMessage] = useState<string | null>(null)
  const { run, pending, error } = useAction()

  const copy = () =>
    run(async () => {
      const url = new URL(await getPath(), window.location.origin).href
      try {
        await navigator.clipboard.writeText(url)
        setMessage(done)
      } catch {
        // https나 localhost가 아니면 복사할 수 없어 주소를 그대로 보여 준다.
        setMessage(url)
      }
    })

  return (
    <div className="t-body grid gap-2">
      <BigButton tone="plain" disabled={pending} onClick={copy}>
        {label}
      </BigButton>
      {message && (
        <p role="status" className="break-all rounded-btn border-2 border-primary bg-primary-soft p-3 font-bold text-ink">
          {message}
        </p>
      )}
      <ErrorText text={error} />
    </div>
  )
}
