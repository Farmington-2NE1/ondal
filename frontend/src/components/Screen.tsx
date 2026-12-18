import type { ReactNode } from 'react'

interface Props {
  title: string
  onBack?: () => void
  children: ReactNode
}

/** 모든 화면의 바깥 틀 */
export function Screen({ title, onBack, children }: Props) {
  return (
    <main className="flex flex-1 flex-col gap-5 p-5">
      <header className="flex items-center gap-2">
        {onBack && (
          <button type="button" aria-label="뒤로" className="size-14 text-4xl" onClick={onBack}>
            ‹
          </button>
        )}
        <h1 className="text-3xl font-bold">{title}</h1>
      </header>
      {children}
    </main>
  )
}
