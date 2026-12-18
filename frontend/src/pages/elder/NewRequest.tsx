import { useState } from 'react'
import { createRequest, draftFromCategory, draftFromSpeech, type DraftResult } from '../../api/requests'
import { BigButton } from '../../components/BigButton'
import { BlockedList } from '../../components/BlockedList'
import { CategoryPicker } from '../../components/CategoryPicker'
import { LogoutButton } from '../../components/LogoutButton'
import { ErrorText, Loading } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition'
import type { RequestDraft, User } from '../../types'
import { ConfirmDraft } from './ConfirmDraft'

const MAX_RETRIES = 3

/** 마이크 → 요청서 확인. 저장하면 ElderPage가 온달 고르기로 넘긴다. */
export function NewRequest({ user }: { user: User }) {
  const [result, setResult] = useState<DraftResult | null>(null)
  const [picking, setPicking] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [retries, setRetries] = useState(0)
  const { run, pending, error } = useAction()

  const speech = useSpeechRecognition((transcript, startedAt) =>
    run(async () => {
      const next = await draftFromSpeech(user.id, transcript, startedAt)
      if (next.draft) return setResult(next)
      setNotice('어떤 도움인지 잘 못 알아들었어요. 아래에서 골라 주세요.')
      setPicking(true)
    }),
  )

  function listen() {
    setNotice(null)
    setResult(null)
    speech.start()
  }

  function sayAgain() {
    const count = retries + 1
    setRetries(count)
    if (count < MAX_RETRIES) return listen()
    setResult(null)
    setRetries(0)
    setNotice('버튼으로 고르시면 더 쉬워요.')
    setPicking(true)
  }

  const submit = (draft: RequestDraft) => 
    run(() => createRequest(user.id, 'elder', draft, result?.draftTimes))

  if (result?.draft) {
    return (
      <ConfirmDraft
        draft={result.draft}
        askWhen={result.askWhen}
        pending={pending}
        error={error}
        onConfirm={submit}
        onRetry={sayAgain}
      />
    )
  }

  if (pending) return <Loading text="말씀을 정리하고 있어요…" />

  if (picking) {
    return (
      <Screen title="어떤 도움이 필요하세요?" onBack={() => setPicking(false)}>
        {notice && <p>{notice}</p>}
        <CategoryPicker
          onPick={(category) =>
            run(async () => {
              setResult(await draftFromCategory(user.id, category))
              setPicking(false)
            })
          }
        />
        <ErrorText text={error} />
      </Screen>
    )
  }

  return (
    <Screen title={`${user.name}님, 안녕하세요`}>
      <p className="text-center text-2xl">
        {speech.listening ? '듣고 있어요' : '눌러서 필요한 도움을 말씀하세요'}
      </p>
      <button
        type="button"
        aria-label={speech.listening ? '말하기 끝내기' : '말하기'}
        className={`mx-auto grid size-56 place-items-center rounded-full text-3xl font-bold text-white ${speech.listening ? 'animate-pulse bg-red-700' : 'bg-gray-900'}`}
        onClick={speech.listening ? speech.stop : listen}
      >
        {speech.listening ? '다 말했어요' : '말하기'}
      </button>
      <p aria-live="polite" className="min-h-16 text-center text-2xl font-bold">
        {speech.listening
          ? speech.transcript
          : speech.problem === 'unheard'
            ? '말씀이 잘 안 들렸어요. 다시 눌러 주세요.'
            : speech.problem === 'blocked'
              ? '마이크를 쓸 수 없어요. 버튼으로 골라 주세요.'
              : '“내일 오전 10시에 병원 같이 가 줘”'}
      </p>
      <ErrorText text={error} />
      <BigButton tone="plain" disabled={speech.listening} onClick={() => setPicking(true)}>
        버튼으로 고를게요
      </BigButton>
      <BlockedList side="elder" userId={user.id} />
      <LogoutButton />
    </Screen>
  )
}
