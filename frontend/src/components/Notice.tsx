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
      className={`flex items-start gap-3 break-keep rounded-card border-4 border-primary bg-primary-tint p-4 font-bold text-ink ${className}`}
    >
      {warn && <Icon name="warn" className="mt-0.5 size-6" />}
      <div className="grid gap-1">{children}</div>
    </div>
  )
}
