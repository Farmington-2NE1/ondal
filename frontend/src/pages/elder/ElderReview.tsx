import { useState } from 'react'
import { reviewRequest } from '../../api/requests'
import { BigButton } from '../../components/BigButton'
import { ErrorText } from '../../components/messages'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { useSpeak } from '../../hooks/useSpeak'
import type { RequestDetail, ReviewTag } from '../../types'

/** 한 줄 후기. 계약(REQUEST-REVIEW)에는 글로 쓰는 칸이 없어서 정해진 문장을 tags로 보낸다. */
const ONE_LINE: Record<ReviewTag, string> = {
  kind: '친절하셨어요',
  punctual: '약속 시간에 오셨어요',
  helpful: '큰 도움이 됐어요',
  careful: '꼼꼼하게 해 주셨어요',
}
const STAR_WORD = ['', '많이 아쉬웠어요', '조금 아쉬웠어요', '보통이에요', '좋았어요', '아주 좋았어요']

interface Props {
  request: RequestDetail
  /** 보냈거나 건너뛰었을 때 */
  onDone: () => void
}

/** 도움이 끝난 뒤 어르신이 온달을 평가한다. 별점은 꼭 누르지 않아도 되고, 건너뛸 수 있다. */
export function ElderReview({ request, onDone }: Props) {
  const name = request.ondal ? `${request.ondal.name}님` : '온달'
  const [stars, setStars] = useState<number | null>(null)
  const [line, setLine] = useState<ReviewTag | null>(null)
  const [sent, setSent] = useState(false)
  // 이미 평가했거나(409) 요청이 바뀌었으면 이 화면을 닫고 최신 내용으로 돌아간다.
  const { run, pending, error } = useAction(onDone)
  const speakAgain = useSpeak(
    sent
      ? '평가해 주셔서 고맙습니다.'
      : `도움이 끝났어요. ${name}은 어떠셨어요? 별을 눌러 알려 주세요. 건너뛰어도 돼요.`,
  )

  function send(skip: boolean) {
    void run(async () => {
      await reviewRequest(request.id, {
        direction: 'elder_to_ondal',
        stars: skip ? null : stars,
        skipped: skip,
        tags: skip || !line ? [] : [line],
        never_again: false,
      })
      if (skip) onDone()
      else setSent(true)
    })
  }

  if (sent) {
    return (
      <Screen title="고맙습니다">
        <p role="status" className="text-3xl font-bold">
          평가해 주셔서 고맙습니다. 다음 도움에 잘 쓸게요.
        </p>
        <BigButton className="min-h-24 text-3xl" onClick={onDone}>
          확인했어요
        </BigButton>
        <BigButton tone="quiet" onClick={speakAgain}>
          다시 듣기
        </BigButton>
      </Screen>
    )
  }
  return (
    <Screen title="도움이 끝났어요">
      <p className="text-3xl font-bold">{name}은 어떠셨어요?</p>
      <div role="group" aria-label="별점" className="flex justify-center gap-1">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={stars === value}
            aria-label={`${value}점`}
            disabled={pending}
            className={`size-16 text-6xl leading-none ${stars !== null && value <= stars ? 'text-amber-700' : 'text-gray-500'}`}
            onClick={() => setStars(value)}
          >
            ★
          </button>
        ))}
      </div>
      {stars === null ? (
        <p className="text-center">별을 눌러 주세요. 건너뛰어도 돼요.</p>
      ) : (
        <>
          <p role="status" className="text-center font-bold">
            {STAR_WORD[stars]}
          </p>
          <fieldset className="grid gap-3">
            <legend className="mb-2 font-bold">한 줄 후기 (안 골라도 돼요)</legend>
            {(Object.keys(ONE_LINE) as ReviewTag[]).map((tag) => (
              <BigButton
                key={tag}
                tone={line === tag ? 'primary' : 'plain'}
                aria-pressed={line === tag}
                disabled={pending}
                onClick={() => setLine(line === tag ? null : tag)}
              >
                {ONE_LINE[tag]}
              </BigButton>
            ))}
          </fieldset>
        </>
      )}
      <ErrorText text={error} />
      <BigButton
        className="min-h-24 text-3xl"
        disabled={pending || stars === null}
        onClick={() => send(false)}
      >
        보내기
      </BigButton>
      <BigButton tone="plain" className="min-h-20" disabled={pending} onClick={() => send(true)}>
        건너뛰기
      </BigButton>
      <BigButton tone="quiet" onClick={speakAgain}>
        다시 듣기
      </BigButton>
    </Screen>
  )
}
