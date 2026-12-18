import { useCallback, useEffect, useState, type InputHTMLAttributes } from 'react'
import { listDongs } from '../api/address'
import { formatPhone, onlyDigits } from '../lib/phone'
import type { Dong } from '../types'
import { RetryMessage } from './messages'

const FIELD = 'min-h-16 w-full rounded-2xl border-2 border-gray-500 bg-white px-4'
const OLDEST_YEAR = 1900

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string
  value: string
  onChange: (value: string) => void
}

export function TextField({ label, onChange, ...props }: TextFieldProps) {
  return (
    <label className="grid gap-2">
      {label}
      <input className={FIELD} onChange={(event) => onChange(event.target.value)} {...props} />
    </label>
  )
}

/** value에는 숫자만 담는다. */
export function PhoneField({ value, onChange, ...props }: TextFieldProps) {
  return (
    <TextField
      type="tel"
      autoComplete="off"
      placeholder="010-0000-0000"
      value={formatPhone(value)}
      onChange={(text) => onChange(onlyDigits(text).slice(0, 11))}
      {...props}
    />
  )
}

export function BirthYearField({ value, onChange }: Pick<TextFieldProps, 'value' | 'onChange'>) {
  return (
    <TextField
      label="태어난 해"
      inputMode="numeric"
      maxLength={4}
      placeholder="예: 1948"
      value={value}
      onChange={(text) => onChange(onlyDigits(text))}
    />
  )
}

export function parseBirthYear(text: string): number {
  const year = Number(text)
  if (year < OLDEST_YEAR || year > new Date().getFullYear()) {
    throw new Error('태어난 해 4자리를 확인해 주세요.')
  }
  return year
}

interface SelectFieldProps {
  label: string
  value: string
  options: { value: string; label: string }[]
  /** 아직 고르지 않았을 때의 문구 */
  empty?: string
  onChange: (value: string) => void
}

export function SelectField({ label, value, options, empty, onChange }: SelectFieldProps) {
  return (
    <label className="grid gap-2">
      {label}
      <select className={FIELD} value={value} onChange={(event) => onChange(event.target.value)}>
        {empty && <option value="">{empty}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

interface NoteFieldProps {
  label: string
  value: string
  /** 요청 notes는 1000, 완료 memo는 500까지 된다. */
  maxLength?: number
  onChange: (value: string) => void
}

export function NoteField({ label, value, maxLength = 500, onChange }: NoteFieldProps) {
  return (
    <label className="grid gap-2">
      {label}
      <textarea
        rows={3}
        maxLength={maxLength}
        className={`${FIELD} py-4`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

/** dong을 골랐으면 resolveAddress(dong, detail)로 Location을 만든다. */
export interface AddressValue {
  dong: Dong | null
  detail: string
}

interface AddressFieldsProps {
  label?: string
  value: AddressValue
  onChange: (value: AddressValue) => void
}

export function AddressFields({ label = '사는 동', value, onChange }: AddressFieldsProps) {
  const [dongs, setDongs] = useState<Dong[]>([])
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => {
    setFailed(false)
    listDongs().then(setDongs, () => setFailed(true))
  }, [])
  useEffect(load, [load])

  if (failed) return <RetryMessage text="동 목록을 불러오지 못했어요." onRetry={load} />
  return (
    <>
      <SelectField
        label={label}
        empty="골라 주세요"
        options={dongs.map((dong) => ({ value: dong.code, label: dong.name }))}
        value={value.dong?.code ?? ''}
        onChange={(code) =>
          onChange({ ...value, dong: dongs.find((dong) => dong.code === code) ?? null })
        }
      />
      <TextField
        label="나머지 주소"
        placeholder="예: 은행나무길 12"
        maxLength={150}
        value={value.detail}
        onChange={(detail) => onChange({ ...value, detail })}
      />
    </>
  )
}
