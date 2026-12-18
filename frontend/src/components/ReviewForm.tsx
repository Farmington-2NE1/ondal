import { useState } from 'react'
import { reviewRequest } from '../api/requests'
import { useAction } from '../hooks/useAction'
import type { Side } from '../types'
import { BigButton } from './BigButton'
import { ErrorText } from './messages'

interface Props {
  requestId: string
  by: Side
  otherName: string
}

/** 별점과 '다시 만나지 않기'. 어르신과 온달이 함께 쓴다. */
export function ReviewForm({ requestId, by, otherName }: Props) {
  const [stars, setStars] = useState<number | null>(null)
  const [neverAgain, setNeverAgain] = useState(false)
  const { run, pending, error } = useAction()

  return (
    <div className="grid gap-5">
      <p className="text-center text-2xl font-bold">{otherName}님과 함께한 시간은 어떠셨어요?</p>
      <div role="radiogroup" aria-label="별점" className="flex justify-center gap-1">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={stars === value}
            aria-label={`${value}점`}
            className={`size-14 text-5xl leading-none ${stars && value <= stars ? 'text-amber-500' : 'text-gray-300'}`}
            onClick={() => setStars(value)}
          >
            ★
          </button>
        ))}
      </div>
      <label className="flex items-center gap-4 rounded-2xl border-2 border-gray-300 p-5">
        <input
          type="checkbox"
          className="size-8 shrink-0"
          checked={neverAgain}
          onChange={(event) => setNeverAgain(event.target.checked)}
        />
        <span>
          <b>다시 만나지 않기</b>
          <br />
          앞으로 서로 연결하지 않아요. 상대에게는 알리지 않아요.
        </span>
      </label>
      <ErrorText text={error} />
      <BigButton
        disabled={pending || (stars === null && !neverAgain)}
        onClick={() => run(() => reviewRequest(requestId, by, stars, neverAgain))}
      >
        보내기
      </BigButton>
      <BigButton
        tone="quiet"
        disabled={pending}
        onClick={() => run(() => reviewRequest(requestId, by, null, false))}
      >
        건너뛰기
      </BigButton>
    </div>
  )
}
