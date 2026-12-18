import { useRef, useState, type ReactNode } from 'react'
import { clarifyDraft, draftFromSpeech, sendEvent } from '../../api/requests'
import { BigButton } from '../../components/BigButton'
import { Loading } from '../../components/messages'
import { ConfirmRequest } from '../../components/request/ConfirmRequest'
import { completeDraft, draftFromAI, type RequestDraft } from '../../components/request/draft'
import { RequestForm } from '../../components/request/RequestForm'
import { Screen } from '../../components/Screen'
import { useSpeak } from '../../hooks/useSpeak'
import { uuid } from '../../lib/uuid'
import type { AIResult, ApiResult, Senior } from '../../types'
import { VoiceInput } from './VoiceInput'

/** 추가 질문과 AI 오류를 몇 번까지 되풀이할지. 넘으면 버튼으로 고른다. */
const MAX_TRIES = 3

type Step =
  | { name: 'home' }
  | { name: 'thinking' }
  | { name: 'question'; ai: AIResult; draft_id: string }
  | { name: 'unsupported'; reason: string }
  | { name: 'failed'; message: string; retry: () => void }
  | { name: 'form'; initial?: Partial<RequestDraft>; notice?: string }
  | { name: 'confirm'; draft: RequestDraft; ai?: AIResult; mock?: boolean }

interface Props {
  senior: Senior
  /** 저장했거나 이미 다른 요청이 있을 때 */
  onSaved: () => void
  /** 홈 화면의 마이크 위와 아래에 넣을 내용 */
  top?: ReactNode
  bottom?: ReactNode
}

/** 말하기 → (추가 질문) → 확인. 확인 화면에서 '맞아요'를 눌러야 저장된다. */
export function NewRequest({ senior, onSaved, top, bottom }: Props) {
  const [step, setStep] = useState<Step>({ name: 'home' })
  const draftIdRef = useRef<string | null>(null)
  const questionsRef = useRef(0)
  const failuresRef = useRef(0)

  function goHome() {
    draftIdRef.current = null
    questionsRef.current = 0
    failuresRef.current = 0
    setStep({ name: 'home' })
  }

  function startRecording() {
    const draft_id = uuid()
    draftIdRef.current = draft_id
    // 성과 측정용이라 실패해도 요청은 계속한다.
    sendEvent({
      event_type: 'recording_started',
      client_event_id: uuid(),
      draft_id,
      observed_at: new Date().toISOString(),
    }).catch(() => {})
  }

  /** AI를 부른다. 실패하면 같은 말로 다시 해 볼 수 있고, 세 번째에는 버튼으로 넘긴다. */
  async function ask(call: () => Promise<ApiResult<AIResult>>, known?: Partial<RequestDraft>) {
    setStep({ name: 'thinking' })
    try {
      const result = await call()
      failuresRef.current = 0
      showResult(result)
    } catch (cause) {
      failuresRef.current += 1
      if (failuresRef.current >= MAX_TRIES) {
        return setStep({
          name: 'form',
          initial: known,
          notice: '지금은 말씀을 정리하기 어려워요. 버튼으로 골라 주세요.',
        })
      }
      setStep({
        name: 'failed',
        message: cause instanceof Error ? cause.message : '잠시 후 다시 해 주세요.',
        retry: () => void ask(call, known),
      })
    }
  }

  function showResult({ data: ai, meta }: ApiResult<AIResult>) {
    // 지원할 수 없는 일이면 빠진 칸이 있어도 이것부터 알린다.
    if (ai.is_unsupported) {
      return setStep({
        name: 'unsupported',
        reason: ai.reject_reason ?? '온달이 도와드리기 어려운 일이에요.',
      })
    }
    const draft_id = meta.draft_id ?? draftIdRef.current ?? uuid()
    const partial = draftFromAI(ai, draft_id, senior.location)
    const draft = completeDraft(partial)
    if (draft && ai.missing_fields.length === 0) {
      return setStep({ name: 'confirm', draft, ai, mock: meta.model_mode === 'mock' })
    }
    if (meta.need_button_input || !ai.followup_question || questionsRef.current >= MAX_TRIES) {
      return setStep({
        name: 'form',
        initial: partial,
        notice: '빠진 것만 버튼으로 골라 주세요.',
      })
    }
    questionsRef.current += 1
    setStep({ name: 'question', ai, draft_id })
  }

  function parse(raw_text: string) {
    const client_draft_id = draftIdRef.current ?? uuid()
    draftIdRef.current = client_draft_id
    void ask(() => draftFromSpeech({ raw_text, senior_id: senior.id, client_draft_id }))
  }

  const openForm = (initial?: Partial<RequestDraft>, notice?: string) =>
    setStep({ name: 'form', initial, notice })

  switch (step.name) {
    case 'thinking':
      return <Loading text="말씀을 정리하고 있어요…" />

    case 'question': {
      const { ai, draft_id } = step
      const known = draftFromAI(ai, draft_id, senior.location)
      return (
        <Question
          key={ai.followup_question}
          text={ai.followup_question ?? ''}
          onAnswer={(reply_text) =>
            void ask(() => clarifyDraft({ draft_id, prev_request: ai, reply_text }), known)
          }
          onButtons={() => openForm(known, '빠진 것만 버튼으로 골라 주세요.')}
          onBack={goHome}
        />
      )
    }

    case 'unsupported':
      return <Unsupported reason={step.reason} onSayAgain={goHome} />

    case 'failed':
      return (
        <Screen title="다시 해 볼까요?" onBack={goHome}>
          <p role="alert">{step.message}</p>
          <BigButton onClick={step.retry}>다시 해 보기</BigButton>
          <BigButton tone="plain" onClick={() => openForm()}>
            버튼으로 고를게요
          </BigButton>
        </Screen>
      )

    case 'form':
      return (
        <RequestForm
          home={senior.location}
          initial={step.initial}
          notice={step.notice}
          onBack={goHome}
          onDone={(draft) => setStep({ name: 'confirm', draft })}
        />
      )

    case 'confirm':
      return (
        <ConfirmRequest
          draft={step.draft}
          senior_id={senior.id}
          requested_by="elder"
          warnings={[
            ...(step.ai?.warnings ?? []),
            ...(step.mock ? ['시연용 모의 결과예요. 실제 AI가 정리한 것이 아니에요.'] : []),
          ]}
          speaks
          onEdit={(draft) => openForm(draft)}
          onSayAgain={step.ai && goHome}
          onSaved={onSaved}
        />
      )

    case 'home':
      return (
        <Screen title={`${senior.name}님, 안녕하세요`}>
          {top}
          <p className="text-center">눌러서 필요한 도움을 말씀하세요</p>
          <VoiceInput
            example="“내일 오전 10시에 병원 같이 가 줘”"
            onStart={startRecording}
            onText={parse}
            onGiveUp={() => openForm(undefined, '버튼으로 고르시면 더 쉬워요.')}
          />
          <BigButton tone="plain" onClick={() => openForm()}>
            버튼으로 고를게요
          </BigButton>
          {bottom}
        </Screen>
      )
  }
}

interface QuestionProps {
  text: string
  onAnswer: (reply: string) => void
  onButtons: () => void
  onBack: () => void
}

function Question({ text, onAnswer, onButtons, onBack }: QuestionProps) {
  const speakAgain = useSpeak(text)
  return (
    <Screen title="하나만 더 여쭤볼게요" onBack={onBack}>
      <p className="text-3xl font-bold">{text}</p>
      <VoiceInput example="눌러서 대답해 주세요" onText={onAnswer} onGiveUp={onButtons} />
      <BigButton tone="plain" onClick={onButtons}>
        버튼으로 고를게요
      </BigButton>
      <BigButton tone="quiet" onClick={speakAgain}>
        다시 듣기
      </BigButton>
    </Screen>
  )
}

/** 요청을 만드는 버튼이 없다. 온달을 찾지 않는다. */
function Unsupported({ reason, onSayAgain }: { reason: string; onSayAgain: () => void }) {
  const speakAgain = useSpeak(`이 일은 도와드리기 어려워요. ${reason}`)
  return (
    <Screen title="이 일은 도와드리기 어려워요">
      <p className="text-3xl font-bold">{reason}</p>
      <BigButton className="min-h-24" onClick={onSayAgain}>
        다른 도움을 말할게요
      </BigButton>
      <BigButton tone="quiet" onClick={speakAgain}>
        다시 듣기
      </BigButton>
    </Screen>
  )
}
