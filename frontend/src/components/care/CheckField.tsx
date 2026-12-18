import type { ReactNode } from 'react'

interface Props {
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}

export function CheckField({ checked, onChange, children }: Props) {
  return (
    <label className="t-body flex min-h-[56px] items-center gap-4 break-keep">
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
