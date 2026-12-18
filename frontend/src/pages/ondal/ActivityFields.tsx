import { useCallback, useEffect, useState } from 'react'
import { listDongs } from '../../api/address'
import type { AvailabilityInput } from '../../api/people'
import { CheckField } from '../../components/care/CheckField'
import { RetryMessage } from '../../components/messages'
import type { Dong } from '../../types'

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']
const TIME_FIELD =
  't-body min-h-[56px] min-w-0 rounded-btn border-2 border-line bg-card px-2 text-center text-ink focus:border-primary'

export type ActivityConditions = Omit<AvailabilityInput, 'active'>

export const EMPTY_CONDITIONS: ActivityConditions = {
  dong_codes: [],
  slots: [],
  has_car: false,
  wheelchair_capable: false,
}

export function checkConditions({ dong_codes, slots }: ActivityConditions) {
  if (dong_codes.length === 0) throw new Error('활동할 동을 하나 이상 골라 주세요.')
  if (slots.length === 0) throw new Error('활동할 요일을 하나 이상 골라 주세요.')
  // HH:MM은 글자 순서가 시각 순서와 같다.
  const wrong = slots.find((slot) => !(slot.start_time && slot.start_time < slot.end_time))
  if (wrong) throw new Error(`${WEEKDAYS[wrong.weekday]}요일의 시작과 끝 시각을 확인해 주세요.`)
}

interface Props {
  value: ActivityConditions
  onChange: (value: ActivityConditions) => void
}

/** 활동 지역·요일별 시간·차량. 가입할 때와 나중에 바꿀 때 함께 쓴다. 요일마다 한 구간만 고른다. */
export function ActivityFields({ value, onChange }: Props) {
  const [dongs, setDongs] = useState<Dong[]>([])
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => {
    setFailed(false)
    listDongs().then(setDongs, () => setFailed(true))
  }, [])
  useEffect(load, [load])

  const setSlots = (slots: ActivityConditions['slots']) =>
    onChange({ ...value, slots: [...slots].sort((a, b) => a.weekday - b.weekday) })

  return (
    <>
      <fieldset className="t-body grid gap-1">
        <legend className="t-btn mb-2 font-bold">활동할 동</legend>
        {failed && <RetryMessage text="동 목록을 불러오지 못했어요." onRetry={load} />}
        {dongs.map(({ code, name }) => (
          <CheckField
            key={code}
            checked={value.dong_codes.includes(code)}
            onChange={(checked) =>
              onChange({
                ...value,
                dong_codes: checked
                  ? [...value.dong_codes, code]
                  : value.dong_codes.filter((other) => other !== code),
              })
            }
          >
            {name}
          </CheckField>
        ))}
      </fieldset>
      <fieldset className="t-body grid gap-1">
        <legend className="t-btn mb-2 font-bold">활동할 요일과 시간</legend>
        {WEEKDAYS.map((day, weekday) => {
          const slot = value.slots.find((s) => s.weekday === weekday)
          const others = value.slots.filter((s) => s.weekday !== weekday)
          return (
            <div key={day}>
              <CheckField
                checked={slot !== undefined}
                onChange={(checked) =>
                  setSlots(
                    checked
                      ? [...others, { weekday, start_time: '09:00', end_time: '18:00' }]
                      : others,
                  )
                }
              >
                {day}요일
              </CheckField>
              {slot && (
                <div className="mb-3 grid grid-cols-[1fr_auto] items-center gap-2">
                  <input
                    type="time"
                    aria-label={`${day}요일 시작`}
                    className={TIME_FIELD}
                    value={slot.start_time}
                    onChange={(e) => setSlots([...others, { ...slot, start_time: e.target.value }])}
                  />
                  <span>부터</span>
                  <input
                    type="time"
                    aria-label={`${day}요일 끝`}
                    className={TIME_FIELD}
                    value={slot.end_time}
                    onChange={(e) => setSlots([...others, { ...slot, end_time: e.target.value }])}
                  />
                  <span>까지</span>
                </div>
              )}
            </div>
          )
        })}
      </fieldset>
      <div>
        <CheckField
          checked={value.has_car}
          onChange={(has_car) => onChange({ ...value, has_car })}
        >
          차량이 있어요
        </CheckField>
        <CheckField
          checked={value.wheelchair_capable}
          onChange={(wheelchair_capable) => onChange({ ...value, wheelchair_capable })}
        >
          휠체어를 도울 수 있어요
        </CheckField>
      </div>
    </>
  )
}
