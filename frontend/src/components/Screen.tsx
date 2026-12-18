import type { ReactNode } from 'react'
import type { Role } from '../types'
import { Icon } from './Icon'

/** 다단계 화면(가입 등)의 진행 상태. 뒤로가기 옆 진행바로 보인다. */
export interface ScreenStep {
  now: number
  total: number
}

interface Props {
  title: string
  /** 역할. elder면 어르신용 고정 글자 크기를 쓴다. */
  role?: Role
  onBack?: () => void
  /** onBack과 함께 주면 헤더에 진행바와 '지금/전체'를 보여 준다. */
  step?: ScreenStep
  /** 내용이 적은 화면(안내, 오류, 완료)은 세로도 가운데에 둔다. 목록과 폼은 위에서부터 둔다. */
  center?: boolean
  children: ReactNode
}

/** 모든 화면의 바깥 틀 */
export function Screen({ title, role, onBack, step, center = false, children }: Props) {
  return (
    <div
      data-role={role}
      className="min-h-dvh bg-bg text-ink"
    >
      <div className="mx-auto flex max-w-[420px] flex-col gap-4 px-5 pt-5 pb-6">
        <header className="flex h-[52px] shrink-0 items-center gap-3">
          {onBack ? (
            <>
              <button
                type="button"
                aria-label="뒤로"
                className="-ml-3 grid size-[52px] place-items-center text-ink"
                onClick={onBack}
              >
                <Icon name="back" className="size-6" />
              </button>
              {step && (
                <>
                  {/* 단계마다 채움 너비가 달라 Tailwind 클래스로 못 쓰고 인라인으로 넣는다. */}
                  <div aria-hidden className="h-2 flex-1 overflow-hidden rounded-[4px] bg-line">
                    <div
                      className="h-full bg-primary"
                      style={{ width: `${(step.now / step.total) * 100}%` }}
                    />
                  </div>
                  <span
                    aria-label={`전체 ${step.total}단계 중 ${step.now}단계`}
                    className="shrink-0 text-base text-sub"
                  >
                    {step.now}/{step.total}
                  </span>
                </>
              )}
            </>
          ) : (
            <>
              <span
                aria-hidden
                className="grid size-[30px] shrink-0 place-items-center rounded-[10px] bg-primary text-white"
              >
                <Icon name="home" className="size-[18px]" />
              </span>
              <b className="text-xl font-extrabold">온달</b>
            </>
          )}
        </header>
        <h1 className="text-[28px] font-extrabold leading-snug">{title}</h1>
        <main
          className={`flex flex-1 flex-col gap-4 ${center ? 'justify-center' : 'justify-start'}`}
        >
          {children}
        </main>
      </div>
    </div>
  )
}
