import { useState } from 'react'
import { useAction } from '../hooks/useAction'
import { CANCEL_REASON_LABEL, type CancelReason } from '../types'
import { BigButton } from './BigButton'
import { ErrorText } from './messages'

interface Props {
  label: string
  question: string
  /** 사유를 고르면 일어나는 일 */
  hint: string
  reasons: CancelReason[]
  onPick: (reason: CancelReason) => Promise<void>
}

/** 누르면 사유를 묻고, 사유를 고르면 바로 실행한다. */
export function ReasonButton({ label, question, hint, reasons, onPick }: Props) {
  const [asking, setAsking] = useState(false)
  const { run, pending, error } = useAction()

  if (!asking) {
    return (
      <BigButton tone="quiet" onClick={() => setAsking(true)}>
        {label}
      </BigButton>
    )
  }
  return (
    <section className="grid gap-3 rounded-2xl border-2 border-gray-300 p-5">
      <h2 className="text-center font-bold">{question}</h2>
      <p className="text-center">{hint}</p>
      {reasons.map((reason) => (
        <BigButton key={reason} disabled={pending} onClick={() => run(() => onPick(reason))}>
          {CANCEL_REASON_LABEL[reason]}
        </BigButton>
      ))}
      <BigButton tone="plain" disabled={pending} onClick={() => setAsking(false)}>
        돌아가기
      </BigButton>
      <ErrorText text={error} />
    </section>
  )
}
