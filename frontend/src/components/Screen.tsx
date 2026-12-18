import type { ReactNode } from 'react'
import type { Role } from '../types'
import { Icon } from './Icon'

interface Props {
  title: string
  /** 역할. elder면 글자가 1.3배가 된다. */
  role?: Role
  onBack?: () => void
  children: ReactNode
}

/** 모든 화면의 바깥 틀 */
export function Screen({ title, role, onBack, children }: Props) {
  return (
    <div
      data-role={role}
      className="t-body mx-auto flex w-full max-w-[420px] flex-1 flex-col bg-bg text-ink"
    >
      <header className="flex items-center gap-2 border-b-4 border-primary-pressed bg-primary px-3 py-3">
        {onBack && (
          <button
            type="button"
            aria-label="뒤로"
            className="grid size-14 shrink-0 place-items-center rounded-btn border-4 border-primary-pressed bg-white text-primary-pressed"
            onClick={onBack}
          >
            <Icon name="back" className="size-8" />
          </button>
        )}
        <h1 className="t-title font-bold text-ink">{title}</h1>
      </header>
      <main className="flex flex-1 flex-col gap-5 p-5">{children}</main>
    </div>
  )
}
