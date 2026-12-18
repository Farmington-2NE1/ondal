import { useState } from 'react'
import { reviewRequest } from '../api/requests'
import { useAction } from '../hooks/useAction'
import type { ReviewDirection, ReviewTag } from '../types'
import { BigButton } from './BigButton'
import { CheckField } from './care/CheckField'
import { Icon } from './Icon'
import { ErrorText } from './messages'

const TAG_LABEL: Record<ReviewTag, string> = {
  kind: '친절해요',
  punctual: '시간을 잘 지켜요',
  helpful: '큰 도움이 됐어요',
  careful: '꼼꼼해요',
}

interface Props {
  requestId: string
  direction: ReviewDirection
  otherName: string
  onDone: () => void
}

/** 별점과 '다시 만나지 않기'. 어르신과 온달이 함께 쓴다. */
export function ReviewForm({ requestId, direction, otherName, onDone }: Props) {
  const [stars, setStars] = useState<number | null>(null)
  const [tags, setTags] = useState<ReviewTag[]>([])
  const [neverAgain, setNeverAgain] = useState(false)
  const { run, pending, error } = useAction()

  const send = (skip: boolean) =>
    run(async () => {
      // 별점 없이 '다시 만나지 않기'만 고르면 별점은 건너뛴 것으로 보낸다.
      const given = skip ? null : stars
      await reviewRequest(requestId, {
        direction,
        stars: given,
        skipped: given === null,
        tags: given === null ? [] : tags,
        never_again: !skip && neverAgain,
      })
      onDone()
    })

  return (
    <div className="t-body grid gap-5 break-keep">
      <p className="text-center font-bold">{otherName}, 함께한 시간은 어떠셨어요?</p>
      <div role="group" aria-label="별점" className="flex justify-center gap-1">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={stars === value}
            aria-label={`${value}점`}
            className={`grid size-14 place-items-center rounded-btn border-2 ${stars && value <= stars ? 'border-primary bg-primary-soft text-primary-pressed' : 'border-line bg-card text-sub'}`}
            onClick={() => setStars(value)}
          >
            <Icon name="star" className="size-8" filled={stars !== null && value <= stars} />
          </button>
        ))}
      </div>
      {stars !== null && (
        <div className="grid grid-cols-2 gap-3">
          {(Object.keys(TAG_LABEL) as ReviewTag[]).map((tag) => (
            <BigButton
              key={tag}
              tone="plain"
              aria-pressed={tags.includes(tag)}
              className="px-2"
              onClick={() =>
                setTags(tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag])
              }
            >
              {TAG_LABEL[tag]}
            </BigButton>
          ))}
        </div>
      )}
      <CheckField checked={neverAgain} onChange={setNeverAgain}>
        <b>다시 만나지 않기</b>
        <br />
        서로 연결하지 않아요. 상대에게는 알리지 않아요.
      </CheckField>
      <ErrorText text={error} />
      <BigButton
        disabled={pending || (stars === null && !neverAgain)}
        onClick={() => void send(false)}
      >
        보내기
      </BigButton>
      <BigButton tone="quiet" disabled={pending} onClick={() => void send(true)}>
        건너뛰기
      </BigButton>
    </div>
  )
}
