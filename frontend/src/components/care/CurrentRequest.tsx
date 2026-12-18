import { useState } from 'react'
import type { CallOptions } from '../../api/client'
import { confirmNoShow, createShareToken, releaseOndal } from '../../api/requests'
import { useAction } from '../../hooks/useAction'
import { formatDateTime, formatTime } from '../../lib/format'
import type { RequestDetail } from '../../types'
import { BigButton } from '../BigButton'
import { CancelButton } from '../CancelButton'
import { ChooseOndal } from '../ChooseOndal'
import { CopyLink } from '../CopyLink'
import { ErrorText } from '../messages'
import { Notice } from '../Notice'
import { OndalCard } from '../OndalCard'
import { StatusTimeline } from '../StatusTimeline'
import { RequestCard } from './RequestCard'

const MINUTE = 60_000
const ACCEPT_LIMIT = 10 * MINUTE
const NO_SHOW_GRACE = 30 * MINUTE

interface Props {
  request: RequestDetail
  /** 로그인 없는 첫 방문 신청자는 { visit_token } */
  options?: CallOptions
  refresh: () => Promise<unknown>
  emptyHint?: string
}

/** 신청한 쪽에서 보는 진행 중인 요청. 보호자·주민센터·첫 방문 신청자가 함께 쓴다. */
export function CurrentRequest({ request, options, refresh, emptyHint }: Props) {
  const { status, ondal, eta_at } = request
  const visitor = options?.visit_token !== undefined

  if (status === 'waiting' && !request.ondal_id) {
    return (
      <>
        <RequestCard request={request} />
        <ChooseOndal request={request} options={options} refresh={refresh} emptyHint={emptyHint} />
      </>
    )
  }
  return (
    <>
      <RequestCard request={request} />
      {(status === 'accepted' || status === 'moving') && eta_at && (
        <Eta request={request} etaAt={eta_at} options={options} refresh={refresh} />
      )}
      {ondal && (
        <section className="rounded-card border-2 border-line bg-card p-5">
          <OndalCard ondal={ondal} />
        </section>
      )}
      {status === 'waiting' && <WaitingAnswer request={request} options={options} refresh={refresh} />}
      <StatusTimeline times={request.times} />
      {/* 관리 토큰으로는 공유 링크를 만들 수 없다. */}
      {!visitor && (
        <CopyLink
          label="진행 상황 공유하기"
          done="링크를 복사했어요. 가족에게 붙여 넣어 보내세요."
          getPath={async () => (await createShareToken(request.id)).share_url}
        />
      )}
      <CancelButton request={request} options={options} refresh={refresh} />
    </>
  )
}

type PartProps = Pick<Props, 'request' | 'options' | 'refresh'>

/** 고른 온달이 10분 안에 대답하지 않으면 다른 온달을 고르게 한다. 판정은 서버가 한다. */
function WaitingAnswer({ request, options, refresh }: PartProps) {
  const { run, pending, error } = useAction(refresh)
  const late =
    request.selected_at !== null && Date.now() - Date.parse(request.selected_at) >= ACCEPT_LIMIT
  return (
    <section className="t-body grid gap-3 break-keep">
      <Notice>온달의 대답을 기다리고 있어요. 10분 안에 대답이 없으면 다시 고를 수 있어요.</Notice>
      <ErrorText text={error} />
      {late && (
        <BigButton
          disabled={pending}
          onClick={() =>
            run(async () => {
              await releaseOndal(request.id, request.version, options)
              await refresh()
            })
          }
        >
          다른 온달 고르기
        </BigButton>
      )}
    </section>
  )
}

/** 도착 예정. 30분 넘게 오지 않으면 신청한 사람이 확인하고 취소한다. 자동으로 취소하지 않는다. */
function Eta({ request, etaAt, options, refresh }: PartProps & { etaAt: string }) {
  const [asking, setAsking] = useState(false)
  const { run, pending, error } = useAction(refresh)
  const late = Date.now() - Date.parse(etaAt)

  if (late <= 0) {
    return (
      <p className="t-body break-keep rounded-card border-2 border-primary bg-primary-soft p-3 text-center font-bold text-ink">
        {formatDateTime(etaAt)} 도착 예정이에요.
      </p>
    )
  }
  return (
    <section
      role="alert"
      className="t-body grid gap-3 break-keep rounded-card border-2 border-primary bg-primary-soft p-5 text-ink"
    >
      <h2 className="t-btn font-bold">온달이 늦고 있어요</h2>
      <p>{formatTime(etaAt)}에 도착하기로 했어요.</p>
      <ErrorText text={error} />
      {late < NO_SHOW_GRACE ? (
        <p>30분이 지나도 오지 않으면 취소할 수 있어요.</p>
      ) : asking ? (
        <>
          <p className="font-bold">온달이 정말 오지 않았나요? 취소하면 되돌릴 수 없어요.</p>
          <BigButton
            disabled={pending}
            onClick={() =>
              run(async () => {
                await confirmNoShow(request.id, request.version, options)
                await refresh()
              })
            }
          >
            네, 오지 않아서 취소할게요
          </BigButton>
          <BigButton tone="plain" disabled={pending} onClick={() => setAsking(false)}>
            더 기다릴게요
          </BigButton>
        </>
      ) : (
        <BigButton onClick={() => setAsking(true)}>온달이 오지 않았어요</BigButton>
      )}
    </section>
  )
}
