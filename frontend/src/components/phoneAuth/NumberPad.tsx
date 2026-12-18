interface Props {
  value: string
  maxLength: number
  disabled?: boolean
  onChange: (value: string) => void
}

export function NumberPad({ value, maxLength, disabled, onChange }: Props) {
  const key = (label: string, next: string, className = '') => (
    <button
      key={label}
      type="button"
      disabled={disabled}
      className={`min-h-16 rounded-2xl bg-gray-100 text-3xl font-bold active:bg-gray-300 disabled:opacity-40 ${className}`}
      onClick={() => onChange(next.slice(0, maxLength))}
    >
      {label}
    </button>
  )
  return (
    <div className="grid grid-cols-3 gap-3">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => key(digit, value + digit))}
      {key('0', value + '0', 'col-start-2')}
      {key('지움', value.slice(0, -1))}
    </div>
  )
}
