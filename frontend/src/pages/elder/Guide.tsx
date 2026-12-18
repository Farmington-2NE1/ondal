import { useState } from 'react'
import { BigButton } from '../../components/BigButton'
import { Screen } from '../../components/Screen'
import { useSpeak } from '../../hooks/useSpeak'

const STORAGE_KEY = 'ondal.guide_hidden'

const STEPS = [
  {
    picture: '🎤',
    title: '1. 말하기',
    text: '동그란 단추를 누르고 필요한 도움을 말씀하세요. 마이크를 써도 되는지 물으면 ‘허용’을 눌러 주세요.',
  },
  { picture: '👍', title: '2. 맞아요', text: '내용을 읽어 드려요. 맞으면 ‘맞아요’를 눌러 주세요.' },
  { picture: '🙋', title: '3. 온달 고르기', text: '와 줄 수 있는 분들이 나와요. 마음에 드는 분을 눌러 주세요.' },
]

export const isGuideHidden = () => localStorage.getItem(STORAGE_KEY) !== null

/** 처음 쓰는 어르신을 위한 사용법. 그림 세 장을 읽어 준다. */
export function Guide({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0)
  const { picture, title, text } = STEPS[index]
  const last = index === STEPS.length - 1
  useSpeak(`${title}. ${text}`)

  function hide() {
    localStorage.setItem(STORAGE_KEY, '1')
    onClose()
  }

  return (
    <Screen title="이렇게 쓰세요" onBack={index > 0 ? () => setIndex(index - 1) : undefined}>
      <p aria-hidden className="text-center text-9xl">
        {picture}
      </p>
      <h2 className="text-center text-3xl font-bold">{title}</h2>
      <p className="text-center">{text}</p>
      <BigButton className="min-h-20" onClick={last ? hide : () => setIndex(index + 1)}>
        {last ? '시작하기' : '다음'}
      </BigButton>
      {!last && (
        <>
          <BigButton tone="plain" onClick={onClose}>
            건너뛰기
          </BigButton>
          <BigButton tone="quiet" onClick={hide}>
            다시 보지 않기
          </BigButton>
        </>
      )}
    </Screen>
  )
}
