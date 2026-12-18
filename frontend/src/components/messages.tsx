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
      className="grid gap-4 break-keep rounded-card border-4 border-primary bg-primary-tint p-5 text-center text-ink"
    >
      <p className="font-bold">{text}</p>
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
      className="flex items-start gap-2 break-keep rounded-btn border-4 border-primary-pressed bg-primary-tint p-3 font-bold text-ink"
    >
      <Icon name="warn" className="mt-0.5 size-6" />
      <span>{text}</span>
    </p>
  ) : null
}
