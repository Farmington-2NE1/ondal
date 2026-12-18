import { useState } from 'react'
import { acceptRequest, declineRequest } from '../../api/requests'
import { BigButton } from '../../components/BigButton'
import { RequestCard } from '../../components/care/RequestCard'
import { elderName } from '../../components/care/shared'
import { ErrorText } from '../../components/messages'
import { Notice } from '../../components/Notice'
import { Screen } from '../../components/Screen'
import { useAction } from '../../hooks/useAction'
import { formatTime } from '../../lib/format'
import type { Location, RequestDetail } from '../../types'
import { Activity } from './Activity'
import { EtaPicker } from './EtaPicker'

/** 지정 후 이 시간 안에 수락하지 않으면 서버가 지정을 푼다. 여기서는 안내만 한다. */
const ACCEPT_LIMIT_MS = 10 * 60_000

const acceptUntil = (selectedAt: string) =>
  new Date(Date.parse(selectedAt) + ACCEPT_LIMIT_MS).toISOString()

interface Props {
  request: RequestDetail
  ondalId: string
  /** 이미 맡은 요청과 시간이 겹치는지 */
  timeOverlap: boolean
  refresh: () => Promise<unknown>
  onBack: () => void
}

export function RequestView({ request, ondalId, timeOverlap, refresh, onBack }: Props) {
  return (
    <Screen title={elderName(request.senior)} onBack={onBack}>
      <RequestCard request={request} />
      {request.meeting.mode !== 'remote' && <MapLink meeting={request.meeting} />}
      {request.status === 'waiting' ? (
        <Answer
          request={request}
          ondalId={ondalId}
          timeOverlap={timeOverlap}
          refresh={refresh}
          onBack={onBack}
        />
      ) : (
        <Activity request={request} ondalId={ondalId} refresh={refresh} />
      )}
    </Screen>
  )
}

/** 수락(도착 예정 시각 필수)하거나 거절한다. */
function Answer({ request, ondalId, timeOverlap, refresh, onBack }: Props) {
  const { id, version } = request
  // 409면 다시 보내지 않고 최신 내용을 읽는다. 안내 문구는 서버가 준다.
  const { run, pending, error } = useAction(refresh)
  /** 수락에 성공한 version. 새 내용을 읽어 오기 전에 다시 누르지 못하게 한다. */
  const [acceptedVersion, setAcceptedVersion] = useState<number | null>(null)

  const accept = (etaAt: string) =>
    run(async () => {
      await acceptRequest(id, ondalId, etaAt, version)
      setAcceptedVersion(version)
      await refresh()
    })

  const decline = () =>
    run(async () => {
      await declineRequest(id, ondalId, version)
      onBack()
      await refresh()
    })

  if (acceptedVersion === version) {
    return (
      <Notice className="justify-center text-center">수락했어요. 화면을 새로 불러오고 있어요…</Notice>
    )
  }
  return (
    <>
      <ErrorText text={error} />
      {request.selected_at && (
        <Notice>{formatTime(acceptUntil(request.selected_at))}까지 수락하지 않으면 지정이 풀려요.</Notice>
      )}
      {timeOverlap && <Notice warn>이미 맡은 요청과 시간이 겹쳐요.</Notice>}
      <EtaPicker
        scheduledAt={request.scheduled_at}
        submitLabel="수락할게요"
        pending={pending}
        onSubmit={accept}
      />
      <BigButton tone="plain" disabled={pending} onClick={decline}>
        이번엔 어려워요
      </BigButton>
    </>
  )
}

function MapLink({ meeting }: { meeting: Location }) {
  if (meeting.lat === null || meeting.lng === null) {
    return <p className="t-body text-sub">지도 위치는 확인할 수 없어요.</p>
  }
  const name = encodeURIComponent('만나는 곳')
  const exact = meeting.coordinate_source === 'geocoded' || meeting.coordinate_source === 'gps'
  return (
    <div className="t-body grid gap-2 break-keep">
      <a
        className="t-btn flex min-h-[56px] items-center justify-center rounded-btn border-2 border-primary bg-white px-5 font-bold text-primary-pressed hover:bg-primary-soft"
        href={`https://map.kakao.com/link/map/${name},${meeting.lat},${meeting.lng}`}
        target="_blank"
        rel="noreferrer"
      >
        지도에서 위치 보기
      </a>
      {!exact && <p className="t-small text-sub">지도 위치는 시연용 대표 위치라 실제와 다를 수 있어요.</p>}
    </div>
  )
}
