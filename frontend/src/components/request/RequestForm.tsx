import { useState, type FormEvent } from 'react'
import { resolveAddress } from '../../api/address'
import { formatDateTime, fromKoreanParts, toKoreanParts } from '../../lib/format'
import type { Location } from '../../types'
import { BigButton } from '../BigButton'
import { CategoryPicker } from '../CategoryPicker'
import { AddressFields, ChoiceField, NoteField, SelectField, type AddressValue } from '../fields'
import { ErrorText } from '../messages'
import { Notice } from '../Notice'
import { Screen } from '../Screen'
import { completeDraft, type RequestDraft } from './draft'

const DAY_MS = 24 * 60 * 60_000
const DAYS_AHEAD = 14

interface Props {
  title?: string
  /** 어르신 댁 */
  home: Location
  initial?: Partial<RequestDraft>
  /** 맨 위에 보여 줄 안내 */
  notice?: string | null
  onBack: () => void
  onDone: (draft: RequestDraft) => void
}

/** 버튼으로 쓰는 요청서. 음성으로 다 채우지 못한 칸도 여기서 채운다. */
export function RequestForm({
  title = '어떤 도움이 필요하세요?',
  home,
  initial = {},
  notice,
  onBack,
  onDone,
}: Props) {
  const given = initial.scheduled_at ? toKoreanParts(initial.scheduled_at) : null
  const [category, setCategory] = useState(initial.category)
  const [date, setDate] = useState(given?.date ?? '')
  const [time, setTime] = useState(given?.time ?? '')
  // 이미 정해진 다른 장소(AI가 들은 곳)는 그대로 고를 수 있게 남긴다.
  const spoken = initial.meeting?.address === home.address ? undefined : initial.meeting
  const [place, setPlace] = useState<'home' | 'spoken' | 'other' | undefined>(
    spoken ? 'spoken' : initial.meeting && 'home',
  )
  const [other, setOther] = useState<AddressValue>({ dong: null, detail: '' })
  const [needCar, setNeedCar] = useState(initial.need_car)
  const [needWheelchair, setNeedWheelchair] = useState(initial.need_wheelchair)
  const [notes, setNotes] = useState(initial.notes ?? '')
  const [error, setError] = useState<string | null>(null)

  function pickedMeeting(): Location | undefined {
    if (place === 'home') return home
    if (place === 'spoken') return spoken
    if (place === 'other' && other.dong && other.detail.trim()) {
      return resolveAddress(other.dong, other.detail, { known: false })
    }
    return undefined
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const meeting = pickedMeeting()
    const missing = [
      !category && '도움 종류',
      !date && '날짜',
      !time && '시간',
      !meeting && '장소',
      needCar === undefined && '차량',
      needWheelchair === undefined && '휠체어',
    ].filter(Boolean)
    if (missing.length > 0) return setError(`아직 고르지 않은 것이 있어요: ${missing.join(', ')}`)

    const scheduled_at = fromKoreanParts(date, time)
    if (Date.parse(scheduled_at) < Date.now()) {
      return setError('지난 시간이에요. 날짜와 시간을 다시 골라 주세요.')
    }
    const draft = completeDraft({
      ...initial,
      category,
      scheduled_at,
      meeting,
      need_car: needCar,
      need_wheelchair: needWheelchair,
      notes: notes.trim(),
    })
    if (draft) onDone(draft)
  }

  const yesNo = [
    { value: true, label: '필요해요' },
    { value: false, label: '괜찮아요' },
  ]
  return (
    <Screen title={title} role="elder" onBack={onBack}>
      {notice && <Notice>{notice}</Notice>}
      <form
        className="grid gap-6"
        // 무엇이든 고치면 지난 오류 문구를 지운다.
        onClick={() => setError(null)}
        onChange={() => setError(null)}
        onSubmit={submit}
      >
        <CategoryPicker
          value={category}
          exclude="first_visit"
          onPick={(next) => {
            setCategory(next)
            if (next === 'vehicle') setNeedCar(true)
          }}
        />
        <SelectField
          label="언제 필요하세요?"
          empty="날짜를 골라 주세요"
          value={date}
          options={dateOptions(given?.date)}
          onChange={setDate}
        />
        <SelectField
          label="몇 시에요?"
          empty="시간을 골라 주세요"
          value={time}
          options={timeOptions(given?.time)}
          onChange={setTime}
        />
        <ChoiceField
          label="어디서 만날까요?"
          value={place}
          options={[
            { value: 'home' as const, label: '어르신 댁' },
            ...(spoken ? [{ value: 'spoken' as const, label: spoken.address }] : []),
            { value: 'other' as const, label: '다른 곳' },
          ]}
          onChange={setPlace}
        />
        {place === 'home' && <Notice>{home.address}</Notice>}
        {place === 'other' && (
          <AddressFields
            label="어느 동인가요?"
            detailLabel="만날 곳"
            placeholder="예: 행운의원 정문"
            value={other}
            onChange={setOther}
          />
        )}
        <ChoiceField
          label="차량이 필요하세요?"
          value={needCar}
          options={yesNo}
          onChange={setNeedCar}
        />
        <ChoiceField
          label="휠체어가 필요하세요?"
          value={needWheelchair}
          options={yesNo}
          onChange={setNeedWheelchair}
        />
        <NoteField
          label="온달에게 전할 말 (안 적어도 돼요)"
          maxLength={1000}
          value={notes}
          onChange={setNotes}
        />
        <ErrorText text={error} />
        <BigButton type="submit" className="min-h-[80px]">
          다음
        </BigButton>
      </form>
    </Screen>
  )
}

/** 오늘부터 2주. 이미 정한 날짜가 그 밖이면 함께 넣는다. */
function dateOptions(given?: string) {
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => toKoreanParts(Date.now() + i * DAY_MS).date)
  if (given && !days.includes(given)) days.push(given)
  const near = ['오늘', '내일', '모레']
  return days.map((date, i) => {
    const text = formatDateTime(fromKoreanParts(date, '12:00')).replace(/ 오후 12:00$/, '')
    return { value: date, label: near[i] ? `${near[i]} (${text})` : text }
  })
}

/** 오전 6시부터 밤 9시 30분까지 30분마다 */
function timeOptions(given?: string) {
  const times = Array.from({ length: 32 }, (_, i) => {
    const minutes = 6 * 60 + i * 30
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${minutes % 60 ? '30' : '00'}`
  })
  if (given && !times.includes(given)) times.push(given)
  return times.sort().map((time) => {
    const [hour, minute] = time.split(':').map(Number)
    const half = hour < 12 ? '오전' : '오후'
    return { value: time, label: `${half} ${hour % 12 || 12}시${minute ? ` ${minute}분` : ''}` }
  })
}
