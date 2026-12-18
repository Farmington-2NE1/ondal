import { useState } from 'react'
import { ApiError } from '../../api/errors'
import {
  acceptRequest,
  arriveRequest,
  completeRequest,
  declineRequest,
  departRequest,
  updateEta,
} from '../../api/requests'
import { BigButton } from '../../components/BigButton'
import { CallButton } from '../../components/CallButton'
import { ErrorText } from '../../components/messages'
import { RequestCard } from '../../components/RequestCard'
import { ReviewForm } from '../../components/ReviewForm'
import { Screen } from '../../components/Screen'
import { StatusBadge } from '../../components/StatusBadge'
import { useAction } from '../../hooks/useAction'
import { etaText, proxyText } from '../../lib/format'
import {
  CONDITION_LABEL,
  type Condition,
  type Place,
  type RequestDetail,
} from '../../types'
import { EtaPicker } from './EtaPicker'
import { getPlace } from './getPlace'
import { JoinHelp } from './JoinHelp'

interface Props {
  request: RequestDetail
  ondalId: string
  /** 같은 시간에 이미 맡은 요청이 있는지 */
  sameTime: boolean
  onBack: () => void
}

export function RequestView({ request, ondalId, sameTime, onBack }: Props) {
  const { id, status, elder, version } = request
  const { run, pending, error } = useAction()
  // 대기 중에는 서버가 이미 가린 이름만 준다.
  const elderName = elder.name

  const proxy = proxyText(request)
  // 휴대폰이 없는 어르신은 가족·비상연락처로 건다.
  const contact = elder.phone || !elder.emergency ? elder : elder.emergency

  if (status === 'done') {
    return (
      <Screen title="수고하셨어요" onBack={onBack}>
        <p className="text-center">
          함께한 시간 <b>{minutesBetween(request.times.arrived, request.times.done)}분</b>
        </p>
        <ReviewForm requestId={id} by="ondal" otherName={elder.name} />
      </Screen>
    )
  }

  return (
    <Screen title={`${elderName} 어르신`} onBack={onBack}>
      <RequestCard request={request} badge={<StatusBadge status={status} />} />
      {proxy && <p>{proxy}</p>}
      <a className="min-h-12 underline" href={mapUrl(request)} target="_blank" rel="noreferrer">
        지도에서 {status === 'waiting' ? '위치 보기' : '길 찾기'}
      </a>
      {status !== 'waiting' && <CallButton name={contact.name} phone={contact.phone} />}
      <ErrorText text={error} />

      {status === 'waiting' && (
        <>
          {sameTime && (
            <p className="font-bold text-amber-800">같은 시간에 이미 맡은 요청이 있어요.</p>
          )}
          <EtaPicker
            scheduledAt={request.scheduledAt}
            moving={false}
            submitLabel="수락할게요"
            pending={pending}
            onSubmit={(etaAt) => run(() => acceptRequest(id, ondalId, etaAt, version))}
          />
          <BigButton
            tone="plain"
            disabled={pending}
            onClick={() => run(() => declineRequest(id, ondalId, version))}
          >
            이번엔 어려워요
          </BigButton>
        </>
      )}
      {status === 'accepted' && (
        <>
          {request.etaAt && (
            <p className="text-center text-2xl font-bold">{etaText(request.etaAt)}</p>
          )}
          <BigButton disabled={pending} onClick={() => run(() => departRequest(id, ondalId, version))}>
            출발할게요
          </BigButton>
          <EtaChange request={request} ondalId={ondalId} />
        </>
      )}
      {status === 'moving' && <Moving request={request} ondalId={ondalId} />}
      {status === 'arrived' && (
        <>
          {request.visit && (
            <JoinHelp joinToken={request.visit.joinToken} joined={elder.consent !== null} />
          )}
          <Finish request={request} ondalId={ondalId} />
        </>
      )}
    </Screen>
  )
}

/** 도착 예정 시간 바꾸기. accepted와 moving에서 쓴다. */
function EtaChange({ request, ondalId }: { request: RequestDetail; ondalId: string }) {
  const [editing, setEditing] = useState(false)
  const { run, pending, error } = useAction()

  if (!editing) {
    return (
      <BigButton tone="plain" disabled={pending} onClick={() => setEditing(true)}>
        도착 예정 시간 바꾸기
      </BigButton>
    )
  }
  return (
    <>
      <EtaPicker
        scheduledAt={request.scheduledAt}
        moving
        submitLabel="이 시간으로 바꾸기"
        pending={pending}
        onSubmit={(etaAt) =>
          run(async () => {
            await updateEta(request.id, ondalId, etaAt, request.version)
            setEditing(false)
          })
        }
      />
      <BigButton tone="quiet" onClick={() => setEditing(false)}>
        그대로 두기
      </BigButton>
      <ErrorText text={error} />
    </>
  )
}

function Moving({ request, ondalId }: { request: RequestDetail; ondalId: string }) {
  /** 서버가 409 FAR_FROM_MEETING으로 되물었을 때, 확인을 기다리는 지금 위치 */
  const [farPlace, setFarPlace] = useState<Place | null>(null)
  const [checking, setChecking] = useState(false)
  const { run, pending, error } = useAction()

  const arrive = () =>
    run(async () => {
      setChecking(true)
      try {
        const place = await getPlace()
        try {
          await arriveRequest(request.id, ondalId, place, false, request.version)
        } catch (cause) {
          // 거리 판정은 서버가 한다. 멀면 다시 확인받고 overrideFar로 보낸다.
          if (cause instanceof ApiError && cause.code === 'FAR_FROM_MEETING') {
            setFarPlace(place)
            return
          }
          throw cause
        }
      } finally {
        setChecking(false)
      }
    })

  return (
    <>
      <p className="text-center text-2xl font-bold">{request.etaAt && etaText(request.etaAt)}</p>
      <ErrorText text={error} />
      {farPlace ? (
        <>
          <p className="font-bold">만나는 곳에서 500m 넘게 떨어져 있어요. 도착하신 게 맞나요?</p>
          <BigButton
            disabled={pending}
            onClick={() =>
              run(() => arriveRequest(request.id, ondalId, farPlace, true, request.version))
            }
          >
            네, 도착했어요
          </BigButton>
          <BigButton tone="plain" disabled={pending} onClick={() => setFarPlace(null)}>
            아직이에요
          </BigButton>
        </>
      ) : (
        <BigButton disabled={pending} onClick={arrive}>
          {checking ? '위치를 확인하고 있어요…' : '도착했어요'}
        </BigButton>
      )}
      <EtaChange request={request} ondalId={ondalId} />
    </>
  )
}

function Finish({ request, ondalId }: { request: RequestDetail; ondalId: string }) {
  const [condition, setCondition] = useState<Condition | null>(null)
  const [memo, setMemo] = useState('')
  const { run, pending, error } = useAction()
  return (
    <>
      <fieldset className="grid gap-3">
        <legend className="mb-2 font-bold">어르신 상태는 어떠셨어요?</legend>
        {(Object.keys(CONDITION_LABEL) as Condition[]).map((key) => (
          <BigButton
            key={key}
            tone={condition === key ? 'primary' : 'plain'}
            aria-pressed={condition === key}
            disabled={pending}
            onClick={() => setCondition(key)}
          >
            {CONDITION_LABEL[key]}
          </BigButton>
        ))}
      </fieldset>
      {condition === 'danger' && (
        <p className="font-bold text-amber-800">
          자동으로 연락하지 않아요. 어르신께 먼저 전화해서 상태를 확인해 주세요.
        </p>
      )}
      <label className="grid gap-2">
        어르신 상태 메모 (선택, 보호자·주민센터에 보여요)
        <textarea
          rows={3}
          maxLength={500}
          className="rounded-2xl border-2 border-gray-400 p-4"
          value={memo}
          onChange={(event) => setMemo(event.target.value)}
        />
      </label>
      <ErrorText text={error} />
      <BigButton
        disabled={pending || !condition}
        onClick={() =>
          run(() =>
            completeRequest(request.id, ondalId, condition!, memo.trim(), request.version),
          )
        }
      >
        끝났어요
      </BigButton>
    </>
  )
}

function mapUrl({ atHome, where, elder }: RequestDetail): string {
  return atHome
    ? `https://map.kakao.com/link/map/${encodeURIComponent('어르신 댁')},${elder.lat},${elder.lng}`
    : `https://map.kakao.com/link/search/${encodeURIComponent(where)}`
}

function minutesBetween(start = '', end = ''): number {
  return Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / 60_000))
}
