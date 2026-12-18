import { useCallback, useEffect } from 'react'

/**
 * 글이 바뀔 때마다 소리 내어 읽고, 다시 읽는 함수를 돌려준다.
 * 소리를 못 내는 기기가 있으니 같은 내용을 화면에도 꼭 쓴다.
 */
export function useSpeak(text: string) {
  const speak = useCallback(() => {
    if (!('speechSynthesis' in window)) return
    speechSynthesis.cancel()
    if (!text) return
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'ko-KR'
    utterance.rate = 0.9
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
