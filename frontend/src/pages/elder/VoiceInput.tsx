import { useState, type FormEvent } from 'react'
import { BigButton } from '../../components/BigButton'
import { NoteField } from '../../components/fields'
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition'

const MAX_UNHEARD = 3

interface Props {
  /** 말하기 전에 보여 줄 예시 */
  example: string
  disabled?: boolean
  /** 마이크가 켜졌을 때 */
  onStart?: () => void
  /** 말했거나 글로 쓴 내용 */
  onText: (text: string) => void
  /** 연달아 세 번 못 알아들었을 때 */
  onGiveUp: () => void
}

/** 말하기. 마이크를 쓸 수 없으면 글로 쓴다. */
export function VoiceInput({ example, disabled, onStart, onText, onGiveUp }: Props) {
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const [unheard, setUnheard] = useState(0)
  const { start, stop, listening, transcript, problem } = useSpeechRecognition({
    onStart,
    onFinish: (heard) => {
      setUnheard(0)
      onText(heard)
    },
    onProblem: (next) => {
      if (next === 'blocked') return setTyping(true)
      if (unheard + 1 >= MAX_UNHEARD) return onGiveUp()
      setUnheard(unheard + 1)
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (text.trim()) onText(text.trim())
  }

  const hint = listening
    ? transcript || '듣고 있어요'
    : problem === 'unheard'
      ? '말씀이 잘 안 들렸어요. 다시 눌러 주세요.'
      : problem === 'blocked'
        ? '마이크를 쓸 수 없어요. 글로 쓰거나 버튼으로 골라 주세요.'
        : example

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        className={`mx-auto grid size-56 place-items-center rounded-full text-3xl font-bold text-white disabled:opacity-40 ${listening ? 'animate-pulse bg-red-700' : 'bg-gray-900'}`}
        onClick={listening ? stop : start}
      >
        {listening ? '다 말했어요' : '말하기'}
      </button>
      <p aria-live="polite" className="min-h-16 text-center font-bold">
        {hint}
      </p>
      {typing ? (
        <form className="grid gap-3" onSubmit={submit}>
          <NoteField label="글로 써 주세요" value={text} onChange={setText} />
          <BigButton type="submit" disabled={disabled || !text.trim()}>
            다 썼어요
          </BigButton>
        </form>
      ) : (
        <BigButton tone="quiet" disabled={listening} onClick={() => setTyping(true)}>
          글로 쓸게요
        </BigButton>
      )}
    </>
  )
}
