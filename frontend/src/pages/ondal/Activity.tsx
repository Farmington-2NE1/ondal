import { useState } from 'react'
import { ApiRequestError } from '../../api/client'
import {
  arriveRequest,
  completeRequest,
  departRequest,
  updateEta,
  type ArriveInput,
} from '../../api/requests'
import { BigButton } from '../../components/BigButton'
import { CONDITION_LABEL } from '../../components/care/shared'
import { NoteField } from '../../components/fields'
import { ErrorText } from '../../components/messages'
import { useAction } from '../../hooks/useAction'
import { formatDateTime } from '../../lib/format'
import { formatPhone } from '../../lib/phone'
import type { Condition, RequestDetail } from '../../types'
import { EtaPicker } from './EtaPicker'
import { getPlace } from './getPlace'
import { JoinHelp } from './JoinHelp'

interface Props {
  request: RequestDetail
  ondalId: string
  refresh: () => Promise<unknown>
}

/** 수락한 뒤의 활동: 출발 → 도착 → 완료 */
export function Activity(props: Props) {
  const { status, eta_at } = props.request
  return (
    <>
      <CallElder request={props.request} />
      {(status === 'accepted' || status === 'moving') && (
        <>
          {eta_at && (
            <p role="status" className="break-keep text-center font-bold">
              {formatDateTime(eta_at)} 도착 예정이에요.
            </p>
          )}
          {status === 'accepted' ? <Depart {...props} /> : <Arrive {...props} />}
          <ChangeEta {...props} />
        </>
      )}
      {status === 'arrived' && (
        <>
          {props.request.category === 'first_visit' && <JoinHelp request={props.request} />}
          <Finish {...props} />
        </>
      )}
    </>
  )
}

/** 휴대폰이 없는 어르신은 비상연락처로 건다. 서버가 연락처를 주지 않으면 보이지 않는다. */
function CallElder({ request: { senior } }: { request: RequestDetail }) {
  if ('display_name' in senior) return null
  const contact = senior.contact_phone
    ? { name: `${senior.name} 어르신`, phone: senior.contact_phone }
    : senior.emergency_contact
  if (!contact) return null
  return (
    <a
      href={`tel:${contact.phone}`}
      className="grid min-h-16 place-items-center break-keep rounded-2xl border-2 border-gray-500 px-5 py-3 text-center font-bold"
    >
      <span>{contact.name}께 전화하기</span>
      <span className="text-xl font-normal">{formatPhone(contact.phone)}</span>
    </a>
  )
}

function Depart({ request, ondalId, refresh }: Props) {
  const { run, pending, error } = useAction(refresh)
  return (
    <>
      <ErrorText text={error} />
      <BigButton
        disabled={pending}
        onClick={() =>
          run(async () => {
            await departRequest(request.id, ondalId, request.version)
            await refresh()
          })
        }
      >
        출발할게요
      </BigButton>
    </>
  )
}

function ChangeEta({ request, ondalId, refresh }: Props) {
  const [editing, setEditing] = useState(false)
  const { run, pending, error } = useAction(refresh)

  if (!editing) {
    return (
      <BigButton tone="plain" onClick={() => setEditing(true)}>
        도착 예정 시각 바꾸기
      </BigButton>
    )
  }
  return (
    <>
      <EtaPicker
        scheduledAt={request.scheduled_at}
        fromNow={request.status === 'moving'}
        submitLabel="이 시각으로 바꾸기"
        pending={pending}
        onSubmit={(etaAt) =>
          run(async () => {
            await updateEta(request.id, ondalId, etaAt, request.version)
            await refresh()
            setEditing(false)
          })
        }
      />
      <ErrorText text={error} />
      <BigButton tone="quiet" disabled={pending} onClick={() => setEditing(false)}>
        그대로 두기
      </BigButton>
    </>
  )
}

function Arrive({ request, ondalId, refresh }: Props) {
  /** 서버가 멀다고 되물었을 때(409 FAR_FROM_MEETING) 확인을 기다리는 위치 */
  const [farPlace, setFarPlace] = useState<ArriveInput['place']>(null)
  const { run, pending, error } = useAction(refresh)

  const send = async (input: ArriveInput) => {
    await arriveRequest(request.id, ondalId, input, request.version)
    await refresh()
  }
  const arrive = () =>
    run(async () => {
      // 원격으로 돕는 요청은 만나는 곳이 없어 위치를 묻지 않는다.
      const place = request.meeting.mode === 'remote' ? null : await getPlace()
      try {
        await send({ place, override_far: false })
      } catch (cause) {
        const far = cause instanceof ApiRequestError && cause.code === 'FAR_FROM_MEETING'
        if (!far || !place) throw cause
        setFarPlace(place)
      }
    })

  if (farPlace) {
    return (
      <>
        <p role="alert" className="break-keep font-bold">
          만나는 곳에서 500m 넘게 떨어져 있어요. 도착하신 게 맞나요?
        </p>
        <ErrorText text={error} />
        <BigButton
          disabled={pending}
          onClick={() => run(() => send({ place: farPlace, override_far: true }))}
        >
          네, 도착했어요
        </BigButton>
        <BigButton tone="plain" disabled={pending} onClick={() => setFarPlace(null)}>
          아직이에요
        </BigButton>
      </>
    )
  }
  return (
    <>
      <ErrorText text={error} />
      <BigButton disabled={pending} onClick={arrive}>
        {pending ? '위치를 확인하고 있어요…' : '도착했어요'}
      </BigButton>
    </>
  )
}

function Finish({ request, ondalId, refresh }: Props) {
  const [condition, setCondition] = useState<Condition | null>(null)
  const [memo, setMemo] = useState('')
  const { run, pending, error } = useAction(refresh)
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
        <p role="status" className="break-keep font-bold text-amber-800">
          자동으로 연락하지 않아요. 급하면 119나 보호자에게 바로 전화해 주세요.
        </p>
      )}
      <NoteField
        label="어르신 상태 메모 (선택, 보호자와 주민센터에 보여요)"
        value={memo}
        onChange={setMemo}
      />
      <ErrorText text={error} />
      <BigButton
        disabled={pending || !condition}
        onClick={() =>
          run(async () => {
            if (!condition) return
            const input = { condition, memo: memo.trim() }
            await completeRequest(request.id, ondalId, input, request.version)
            await refresh()
          })
        }
      >
        {condition ? '끝났어요' : '어르신 상태를 먼저 골라 주세요'}
      </BigButton>
    </>
  )
}
