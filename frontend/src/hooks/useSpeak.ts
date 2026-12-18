import { useCallback, useEffect } from 'react'

/** 글이 바뀔 때마다 소리 내어 읽는다. 지원하지 않는 기기에서는 아무 일도 하지 않는다. */
export function useSpeak(text: string) {
  const speak = useCallback(() => {
    if (!('speechSynthesis' in window)) return
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'ko-KR'
    utterance.rate = 0.9
    speechSynthesis.cancel()
    speechSynthesis.speak(utterance)
  }, [text])

  useEffect(() => {
    speak()
    return () => {
      if ('speechSynthesis' in window) speechSynthesis.cancel()
    }
  }, [speak])

  return speak
}
