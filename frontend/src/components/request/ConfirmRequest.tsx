import { useState } from 'react'
import { createRequest } from '../../api/requests'
import { useAction } from '../../hooks/useAction'
import { useSpeak } from '../../hooks/useSpeak'
import { formatMinutes } from '../../lib/format'
import { uuid } from '../../lib/uuid'
import type { RequestInput } from '../../types'
import { BigButton } from '../BigButton'
import { SelectField } from '../fields'
import { ErrorText } from '../messages'
import { Notice } from '../Notice'
import { Screen } from '../Screen'
import { draftToSpeech, type RequestDraft } from './draft'
import { RequestCard } from './RequestCard'

const MINUTES = [30, 60, 90, 120, 150, 180]
/** 서버도 5분 넘게 지난 시각은 받지 않는다. */
const PAST_GRACE_MS = 5 * 60_000

interface Props {
  draft: RequestDraft
  senior_id: string
  requested_by: RequestInput['requested_by']
  /** AI가 알려 준 주의할 점 */
  warnings?: string[]
  /** 소리 내어 읽을지 */
  speaks?: boolean
  onEdit: (draft: RequestDraft) => void
  /** 음성으로 만든 요청서면 다시 말할 수 있다 */
  onSayAgain?: () => void
  /** 저장했거나 이미 다른 요청이 있을 때. 최신 내용을 다시 읽는다. */
  onSaved: () => void
}

/** 저장하기 전 마지막 확인. '맞아요'를 눌러야만 요청이 만들어진다. */
export function ConfirmRequest({
  draft: initial,
  senior_id,
  requested_by,
  warnings = [],
  speaks = false,
  onEdit,
  onSayAgain,
  onSaved,
}: Props) {
  const [draft, setDraft] = useState(initial)
  // 연결이 끊겨 다시 눌러도 요청이 두 번 만들어지지 않게 한 번만 정한다.
  const [client_request_id] = useState(uuid)
  const { run, pending, error } = useAction(onSaved)
  const speakAgain = useSpeak(speaks ? draftToSpeech(draft) : '')

  function confirm() {
    void run(async () => {
      if (Date.parse(draft.scheduled_at) < Date.now() - PAST_GRACE_MS) {
        throw new Error('지난 시간이에요. ‘고칠게요’를 눌러 시간을 다시 골라 주세요.')
      }
      await createRequest({ client_request_id, senior_id, requested_by, ...draft })
      onSaved()
    })
  }

  return (
    <Screen title="이렇게 부탁드릴까요?" role="elder">
      <RequestCard request={draft} />
      {warnings.map((warning) => (
        <Notice key={warning} warn>
          {warning}
        </Notice>
      ))}
      <SelectField
        label="얼마나 걸릴까요?"
        value={String(draft.duration_minutes)}
        options={MINUTES.map((minutes) => ({
          value: String(minutes),
          label: formatMinutes(minutes),
        }))}
        onChange={(value) => setDraft({ ...draft, duration_minutes: Number(value) })}
      />
      <ErrorText text={error} />
      <BigButton className="min-h-[96px]" disabled={pending} onClick={confirm}>
        맞아요
      </BigButton>
      <BigButton tone="plain" disabled={pending} onClick={() => onEdit(draft)}>
        고칠게요
      </BigButton>
      {onSayAgain && (
        <BigButton tone="plain" disabled={pending} onClick={onSayAgain}>
          다시 말할게요
        </BigButton>
      )}
      {speaks && (
        <BigButton tone="quiet" onClick={speakAgain}>
          다시 듣기
        </BigButton>
      )}
    </Screen>
  )
}
