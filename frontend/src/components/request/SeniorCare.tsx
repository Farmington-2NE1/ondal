import { useState, type ReactNode } from 'react'
import type { Senior } from '../../types'
import { BigButton } from '../BigButton'
import { Loading, RetryMessage } from '../messages'
import { Notice } from '../Notice'
import { Screen } from '../Screen'
import { StatusBadge } from '../StatusBadge'
import { CancelRequest } from './CancelRequest'
import { ChooseOndal } from './ChooseOndal'
import { ConfirmRequest } from './ConfirmRequest'
import type { RequestDraft } from './draft'
import { PastRequests } from './PastRequests'
import { RequestCard } from './RequestCard'
import { RequestForm } from './RequestForm'
import { progressText, RequestProgress } from './RequestProgress'
import { ShareButton } from './ShareButton'
import { useSeniorRequest } from './useSeniorRequest'

interface Props {
  senior: Pick<Senior, 'id' | 'name'>
  requested_by: 'guardian' | 'center'
  onBack?: () => void
  /** 제목 바로 아래에 넣을 내용 */
  intro?: ReactNode
}

type Step = { name: 'form'; initial?: RequestDraft } | { name: 'confirm'; draft: RequestDraft }

/** 어르신 한 분의 진행 상황과 대리 신청. 보호자와 주민센터가 함께 쓴다. */
export function SeniorCare({ senior: { id, name }, requested_by, onBack, intro }: Props) {
  const { data, error, refresh, dismissClosed } = useSeniorRequest(id)
  const [step, setStep] = useState<Step | null>(null)

  if (data && !data.active && step?.name === 'form') {
    return (
      <RequestForm
        title={`${name} 어르신께 필요한 도움`}
        home={data.senior.location}
        initial={step.initial}
        onBack={() => setStep(null)}
        onDone={(draft) => setStep({ name: 'confirm', draft })}
      />
    )
  }
  if (data && !data.active && step?.name === 'confirm') {
    return (
      <ConfirmRequest
        draft={step.draft}
        senior_id={id}
        requested_by={requested_by}
        onEdit={(initial) => setStep({ name: 'form', initial })}
        onSaved={() => {
          dismissClosed()
          void refresh().then(() => setStep(null))
        }}
      />
    )
  }

  return (
    <Screen title={`${name} 어르신`} role="elder" onBack={onBack}>
      {intro}
      {!data &&
        (error ? <RetryMessage text={error.message} onRetry={refresh} /> : <Loading />)}
      {data && error && <Notice warn>연결이 불안해요. 마지막으로 본 내용이에요.</Notice>}
      {data?.closed && (
        <section className="grid gap-3 rounded-card border-4 border-primary bg-primary-tint p-5 text-ink">
          <p className="font-bold">{progressText(data.closed)}</p>
          <BigButton tone="plain" onClick={dismissClosed}>
            확인했어요
          </BigButton>
        </section>
      )}
      {data && !data.active && (
        <>
          <p>지금 진행 중인 도움이 없어요.</p>
          <BigButton onClick={() => setStep({ name: 'form' })}>대신 신청하기</BigButton>
        </>
      )}
      {data?.active && !data.active.ondal_id && (
        <>
          <RequestCard
            request={data.active}
            badge={<StatusBadge status={data.active.status} />}
          />
          <h2 className="t-title font-bold">어떤 온달을 부를까요?</h2>
          {data.lost_ondal && <Notice warn>고른 온달이 이번에는 어려워요. 다른 온달을 골라 주세요.</Notice>}
          <ChooseOndal request={data.active} onChanged={refresh} />
          <CancelRequest request={data.active} onChanged={refresh} />
        </>
      )}
      {data?.active?.ondal_id && (
        <RequestProgress request={data.active} status={data.status} onChanged={refresh} />
      )}
      {data?.active && <ShareButton request_id={data.active.id} />}
      <PastRequests senior_id={id} />
    </Screen>
  )
}
