import type { ReactNode } from 'react'
import { Icon } from './Icon'

interface Props {
  role?: 'status' | 'alert'
  /** 경고 아이콘을 붙인다 */
  warn?: boolean
  className?: string
  children: ReactNode
}

/** 안내 박스 */
export function Notice({ role = 'status', warn = false, className = '', children }: Props) {
  return (
    <div
      role={role}
      className={`flex w-full items-center justify-center gap-2 break-keep rounded-[10px] bg-bg px-3 py-2.5 text-center text-[15px] text-ink ${className}`}
    >
      {warn && <Icon name="warn" className="size-6 shrink-0" />}
      <div className="grid gap-1">{children}</div>
    </div>
  )
}
