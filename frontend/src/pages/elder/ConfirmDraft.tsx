import { useState } from 'react'
import { BigButton } from '../../components/BigButton'
import { ErrorText } from '../../components/messages'
import { RequestCard } from '../../components/RequestCard'
import { Screen } from '../../components/Screen'
import { useSpeak } from '../../hooks/useSpeak'
import { CATEGORY_LABEL, type RequestDraft } from '../../types'

const WHEN_OPTIONS = ['지금 바로', '오늘 오후', '내일 오전', '내일 오후']

interface Props {
  draft: RequestDraft
  askWhen: boolean
  pending: boolean
  error: string | null
  onConfirm: (draft: RequestDraft) => void
  onRetry: () => void
}

export function ConfirmDraft({ draft, askWhen, pending, error, onConfirm, onRetry }: Props) {
  const [when, setWhen] = useState(draft.when)
  const current = { ...draft, when }
  const place = draft.atHome ? '어르신 댁' : draft.where
  const speakAgain = useSpeak(
    `${when}, ${place}, ${CATEGORY_LABEL[draft.category]} 요청이 맞으세요?` +
      (askWhen && when === draft.when ? ' 언제가 좋은지도 골라 주세요.' : ''),
  )

  return (
    <Screen title="이렇게 부탁드릴까요?">
      <RequestCard request={current} />
      {askWhen && (
        <section className="grid gap-3">
          <h2 className="font-bold">언제가 좋으세요?</h2>
          <div className="grid grid-cols-2 gap-3">
            {WHEN_OPTIONS.map((option) => (
              <BigButton
                key={option}
                tone={option === when ? 'primary' : 'plain'}
                aria-pressed={option === when}
                onClick={() => setWhen(option)}
              >
                {option}
              </BigButton>
            ))}
          </div>
        </section>
      )}
      <ErrorText text={error} />
      <BigButton className="min-h-24 text-3xl" disabled={pending} onClick={() => onConfirm(current)}>
        맞아요
      </BigButton>
      <BigButton tone="plain" disabled={pending} onClick={onRetry}>
        다시 말할게요
      </BigButton>
      <BigButton tone="quiet" onClick={speakAgain}>
        다시 듣기
      </BigButton>
    </Screen>
  )
}
