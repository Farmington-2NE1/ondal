import { useCallback, useEffect, useRef, useState } from 'react'

// 표준 DOM 타입에 아직 없어 쓰는 부분만 적는다.
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  start(): void
  stop(): void
  abort(): void
  onstart: (() => void) | null
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecognitionConstructor = new () => Recognition

const speechWindow = window as typeof window & {
  SpeechRecognition?: RecognitionConstructor
  webkitSpeechRecognition?: RecognitionConstructor
}
const RecognitionImpl = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition

/** 일부 iOS 사파리는 말이 끝나도 저절로 멈추지 않아 직접 멈춘다. */
const SILENCE_MS = 3000

/** unheard: 말소리를 못 들음, blocked: 이 기기에서 마이크나 받아쓰기를 쓸 수 없음 */
export type SpeechProblem = 'unheard' | 'blocked'

export function useSpeechRecognition(onFinish: (transcript: string, startedAt: string) => void) {
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [problem, setProblem] = useState<SpeechProblem | null>(null)
  const recognitionRef = useRef<Recognition | null>(null)
  const onFinishRef = useRef(onFinish)

  useEffect(() => {
    onFinishRef.current = onFinish
  })

  useEffect(
    () => () => {
      const recognition = recognitionRef.current
      if (!recognition) return
      recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null
      recognition.abort()
      recognitionRef.current = null
    },
    [],
  )

  const start = useCallback(() => {
    if (recognitionRef.current) return
    setProblem(null)
    setTranscript('')
    if (!RecognitionImpl) {
      setProblem('blocked')
      return
    }

    const recognition = new RecognitionImpl()
    let heard = ''
    let startedAt = new Date().toISOString()
    let blocked = false
    let silence: ReturnType<typeof setTimeout> | undefined

    recognition.lang = 'ko-KR'
    recognition.interimResults = true
    recognition.continuous = false

    // 마이크 권한을 묻는 동안은 녹음 시간에 넣지 않는다.
    recognition.onstart = () => {
      startedAt = new Date().toISOString()
    }
    recognition.onresult = ({ results }) => {
      heard = Array.from(results, (result) => result[0].transcript)
        .join(' ')
        .trim()
      setTranscript(heard)
      clearTimeout(silence)
      silence = setTimeout(() => recognition.stop(), SILENCE_MS)
    }
    recognition.onerror = ({ error }) => {
      blocked = error !== 'no-speech' && error !== 'aborted'
    }
    recognition.onend = () => {
      clearTimeout(silence)
      recognitionRef.current = null
      setListening(false)
      if (heard) onFinishRef.current(heard, startedAt)
      else setProblem(blocked ? 'blocked' : 'unheard')
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
      setListening(true)
    } catch {
      recognitionRef.current = null
      setProblem('blocked')
    }
  }, [])

  const stop = useCallback(() => recognitionRef.current?.stop(), [])

  return { listening, transcript, problem, start, stop }
}
