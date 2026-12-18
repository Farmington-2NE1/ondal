import { useState } from 'react'
import { BigButton } from '../../components/BigButton'
import { elderName } from '../../components/care/shared'
import { Notice } from '../../components/Notice'
import { ReviewForm } from '../../components/ReviewForm'
import { Screen } from '../../components/Screen'
import type { RequestDetail } from '../../types'

interface Props {
  request: RequestDetail
  onBack: () => void
}

/** 활동을 마친 뒤 평가한다. 이미 평가했으면 서버가 알려 준다. */
export function DoneView({ request, onBack }: Props) {
  const [reviewed, setReviewed] = useState(false)
  const { arrived, done } = request.times
  const minutes =
    arrived && done ? Math.max(1, Math.round((Date.parse(done) - Date.parse(arrived)) / 60_000)) : null

  return (
    <Screen title="수고하셨어요" center onBack={onBack}>
      {minutes !== null && (
        <p className="t-body rounded-card border-2 border-primary bg-primary-soft p-4 text-center">
          함께한 시간 <b>{minutes}분</b>
        </p>
      )}
      {reviewed ? (
        <>
          <Notice className="justify-center text-center">
            고맙습니다. 덕분에 어르신의 하루가 편해졌어요.
          </Notice>
          <BigButton onClick={onBack}>처음으로</BigButton>
        </>
      ) : (
        <ReviewForm
          requestId={request.id}
          direction="ondal_to_elder"
          otherName={elderName(request.senior)}
          onDone={() => setReviewed(true)}
        />
      )}
    </Screen>
  )
}
