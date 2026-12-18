import { BigButton } from './BigButton'
import { Icon } from './Icon'

export function Loading({ text = '불러오고 있어요…' }: { text?: string }) {
  return (
    <p role="status" className="t-body py-10 text-center text-sub">
      {text}
    </p>
  )
}

export function RetryMessage({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="grid gap-4 break-keep rounded-card border border-line bg-card p-5 text-center text-ink shadow-card"
    >
      <p className="t-body font-bold">{text}</p>
      <BigButton tone="plain" onClick={onRetry}>
        다시 시도
      </BigButton>
    </div>
  )
}

export function ErrorText({ text }: { text: string | null }) {
  return text ? (
    <p
      role="alert"
      className="flex w-full items-center justify-center gap-2 break-keep rounded-[10px] bg-bg p-3 text-center text-[15px] font-bold text-ink"
    >
      <Icon name="warn" className="size-6 shrink-0" />
      <span>{text}</span>
    </p>
  ) : null
}
