import { useEffect, useRef, useState } from 'react'

// 표준 DOM 타입에 아직 없어 쓰는 부분만 적는다.
interface Recognition {
  lang: string
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onstart: (() => void) | null
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}

/** 일부 iOS 사파리는 말이 끝나도 저절로 멈추지 않아 직접 멈춘다. */
const SILENCE_MS = 3000

/** unheard: 말소리를 못 들음, blocked: 마이크를 거부했거나 이 기기에서 받아쓸 수 없음 */
export type SpeechProblem = 'unheard' | 'blocked'

interface Handlers {
  /** 마이크가 실제로 켜졌을 때 */
  onStart?: () => void
  onFinish: (transcript: string) => void
  onProblem?: (problem: SpeechProblem) => void
}

/** 브라우저 SpeechRecognition(ko-KR). 목소리는 우리 서버로 보내지 않는다. */
export function useSpeechRecognition(handlers: Handlers) {
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [problem, setProblem] = useState<SpeechProblem | null>(null)
  const runningRef = useRef<Recognition | null>(null)
  const handlersRef = useRef(handlers)

  useEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(
    () => () => {
      const running = runningRef.current
      runningRef.current = null
      running?.abort()
    },
    [],
  )

  function fail(next: SpeechProblem) {
    setProblem(next)
    handlersRef.current.onProblem?.(next)
  }

  function start() {
    if (runningRef.current) return
    setProblem(null)
    setTranscript('')
    const recognition = createRecognition()
    if (!recognition) return fail('blocked')

    // 읽어 주던 소리를 마이크가 다시 듣지 않게 한다.
    if ('speechSynthesis' in window) speechSynthesis.cancel()

    let heard = ''
    let blocked = false
    let silence: number | undefined
    recognition.lang = 'ko-KR'
    recognition.interimResults = true
    recognition.onstart = () => {
      if (runningRef.current === recognition) handlersRef.current.onStart?.()
    }
    recognition.onresult = ({ results }) => {
      if (runningRef.current !== recognition) return
      heard = Array.from(results, (result) => result[0].transcript).join('')
      setTranscript(heard)
      clearTimeout(silence)
      silence = window.setTimeout(() => recognition.stop(), SILENCE_MS)
    }
    recognition.onerror = ({ error }) => {
      blocked = !['no-speech', 'aborted', 'network'].includes(error)
    }
    recognition.onend = () => {
      clearTimeout(silence)
      if (runningRef.current !== recognition) return
      runningRef.current = null
      setListening(false)
      if (blocked) fail('blocked')
      else if (heard.trim()) handlersRef.current.onFinish(heard.trim())
      else fail('unheard')
    }

    runningRef.current = recognition
    setListening(true)
    try {
      recognition.start()
    } catch {
      runningRef.current = null
      setListening(false)
      fail('blocked')
    }
  }

  const stop = () => runningRef.current?.stop()

  return { start, stop, listening, transcript, problem }
}

function createRecognition(): Recognition | null {
  const { SpeechRecognition, webkitSpeechRecognition } = window as typeof window & {
    SpeechRecognition?: new () => Recognition
    webkitSpeechRecognition?: new () => Recognition
  }
  const Impl = SpeechRecognition ?? webkitSpeechRecognition
  return Impl ? new Impl() : null
}
