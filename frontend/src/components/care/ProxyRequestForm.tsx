import { useRef, useState, type FormEvent } from 'react'
import { resolveAddress } from '../../api/address'
import { getElder } from '../../api/people'
import { createRequest } from '../../api/requests'
import { useAction } from '../../hooks/useAction'
import { useLive } from '../../hooks/useLive'
import type { Category, RequestInput } from '../../types'
import { BigButton } from '../BigButton'
import { CategoryPicker } from '../CategoryPicker'
import { AddressFields, NoteField, SelectField, type AddressValue } from '../fields'
import { ErrorText, Loading, RetryMessage } from '../messages'
import { Notice } from '../Notice'
import { Screen } from '../Screen'
import { CheckField } from './CheckField'
import { DURATIONS, newId, toScheduledAt } from './shared'
import { WhenField } from './WhenField'

interface Props {
  seniorId: string
  requestedBy: 'guardian' | 'center'
  onBack: () => void
  onCreated: () => Promise<unknown>
}

/** 대리 신청. 저장하면 ElderCare가 온달 고르기로 넘긴다. */
export function ProxyRequestForm({ seniorId, requestedBy, onBack, onCreated }: Props) {
  // 어르신 댁 주소를 만날 곳의 기본값으로 쓴다.
  const {
    data: elder,
    error: loadError,
    refresh,
  } = useLive(seniorId, (signal) => getElder(seniorId, { signal }))
  const [category, setCategory] = useState<Category | null>(null)
  const [when, setWhen] = useState('')
  const [duration, setDuration] = useState('60')
  const [elsewhere, setElsewhere] = useState(false)
  const [place, setPlace] = useState<AddressValue>({ dong: null, detail: '' })
  const [needCar, setNeedCar] = useState(false)
  const [needWheelchair, setNeedWheelchair] = useState(false)
  const [notes, setNotes] = useState('')
  const { run, pending, error } = useAction()
  /** 같은 내용을 다시 보낼 때는 같은 client_request_id를 써서 두 번 만들어지지 않게 한다. */
  const sentRef = useRef({ content: '', id: '' })

  if (!elder) {
    return (
      <Screen title="대신 신청하기" onBack={onBack}>
        {loadError ? <RetryMessage text={loadError.message} onRetry={refresh} /> : <Loading />}
      </Screen>
    )
  }
  const home = elder.location

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (!category) throw new Error('어떤 도움이 필요한지 골라 주세요.')
      if (elsewhere && (!place.dong || !place.detail.trim())) {
        throw new Error('만날 곳의 동과 주소를 알려 주세요.')
      }
      const input: Omit<RequestInput, 'client_request_id'> = {
        senior_id: seniorId,
        requested_by: requestedBy,
        draft_id: null,
        category,
        scheduled_at: toScheduledAt(when),
        duration_minutes: Number(duration),
        meeting:
          elsewhere && place.dong
            ? resolveAddress(place.dong, place.detail, { known: false })
            : home,
        need_car: needCar || category === 'vehicle',
        need_wheelchair: needWheelchair,
        notes: notes.trim(),
        extra_category: null,
      }
      const content = JSON.stringify(input)
      if (sentRef.current.content !== content) sentRef.current = { content, id: newId() }
      await createRequest({ client_request_id: sentRef.current.id, ...input })
      await onCreated()
    })
  }

  return (
    <Screen title="대신 신청하기" onBack={onBack}>
      <form className="grid grid-cols-1 gap-6 break-keep" onSubmit={submit}>
        <p>{elder.name} 어르신께 필요한 도움을 골라 주세요.</p>
        <CategoryPicker value={category} exclude="first_visit" onPick={setCategory} />
        <WhenField value={when} onChange={setWhen} />
        <SelectField label="얼마나" options={DURATIONS} value={duration} onChange={setDuration} />
        <div className="grid gap-3">
          <p>어디서</p>
          {!elsewhere && <Notice>어르신 댁 ({home.address})</Notice>}
          <CheckField checked={elsewhere} onChange={setElsewhere}>
            다른 곳에서 만나요
          </CheckField>
          {elsewhere && <AddressFields label="만날 동" value={place} onChange={setPlace} />}
        </div>
        <div>
          <CheckField checked={needCar || category === 'vehicle'} onChange={setNeedCar}>
            차량이 필요해요
          </CheckField>
          <CheckField checked={needWheelchair} onChange={setNeedWheelchair}>
            휠체어를 써요
          </CheckField>
        </div>
        <NoteField
          label="온달에게 전할 말 (선택)"
          maxLength={1000}
          value={notes}
          onChange={setNotes}
        />
        <ErrorText text={error} />
        <BigButton type="submit" disabled={pending}>
          온달 찾기
        </BigButton>
      </form>
    </Screen>
  )
}
