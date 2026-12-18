import { useCallback, useEffect, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { listDongs } from '../api/address'
import { formatPhone, onlyDigits } from '../lib/phone'
import type { Dong } from '../types'
import { BigButton } from './BigButton'
import { RetryMessage } from './messages'

const FIELD =
  't-body min-h-[56px] w-full rounded-btn border-4 border-line bg-card px-4 text-ink focus:border-primary in-data-[role=elder]:min-h-[68px]'
const LABEL = 't-body grid gap-2 font-bold'
const OLDEST_YEAR = 1900

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string
  value: string
  onChange: (value: string) => void
}

export function TextField({ label, onChange, ...props }: TextFieldProps) {
  return (
    <label className={LABEL}>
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
    <label className={LABEL}>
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
    <label className={LABEL}>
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
  detailLabel?: string
  placeholder?: string
  value: AddressValue
  onChange: (value: AddressValue) => void
}

export function AddressFields({
  label = '사는 동',
  detailLabel = '나머지 주소',
  placeholder = '예: 은행나무길 12',
  value,
  onChange,
}: AddressFieldsProps) {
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
        label={detailLabel}
        placeholder={placeholder}
        maxLength={150}
        value={value.detail}
        onChange={(detail) => onChange({ ...value, detail })}
      />
    </>
  )
}

interface CheckFieldProps {
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}

export function CheckField({ checked, onChange, children }: CheckFieldProps) {
  return (
    <label className="t-body flex items-center gap-4 rounded-card border-4 border-line bg-card p-4 has-checked:border-primary has-checked:bg-primary-soft">
      <input
        type="checkbox"
        className="size-8 shrink-0 accent-primary-pressed"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{children}</span>
    </label>
  )
}

interface ChoiceFieldProps<T> {
  label: string
  /** 아직 고르지 않았으면 undefined */
  value: T | undefined
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}

/** 큰 버튼 가운데 하나를 고른다. */
export function ChoiceField<T>({ label, value, options, onChange }: ChoiceFieldProps<T>) {
  return (
    <fieldset className="grid gap-2">
      <legend className="t-body mb-2 font-bold">{label}</legend>
      <div className="grid grid-cols-2 gap-3">
        {options.map((option) => (
          <BigButton
            key={option.label}
            tone="plain"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </BigButton>
        ))}
      </div>
    </fieldset>
  )
}
