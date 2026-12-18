import { BigButton } from './BigButton'

export function Loading({ text = '불러오고 있어요…' }: { text?: string }) {
  return (
    <p role="status" className="py-10 text-center text-gray-700">
      {text}
    </p>
  )
}

export function RetryMessage({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="grid gap-4 py-10 text-center">
      <p>{text}</p>
      <BigButton tone="plain" onClick={onRetry}>
        다시 시도
      </BigButton>
    </div>
  )
}

export function ErrorText({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="font-bold text-red-700">
      {text}
    </p>
  ) : null
}
