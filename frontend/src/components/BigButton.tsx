import type { ButtonHTMLAttributes } from 'react'

const TONE = {
  primary:
    'border-line bg-primary text-white hover:bg-primary-strong active:bg-primary-pressed',
  plain: 'border-line bg-white text-ink hover:bg-primary-soft',
  quiet: 'border-transparent bg-transparent text-sub underline hover:text-primary-pressed',
}

/** aria-pressed가 true인 버튼은 '선택됨'으로 보인다. */
const PRESSED = 'aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-ink'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: keyof typeof TONE
}

/** 높이는 52px(어르신 화면은 68px)이다. */
const DEFAULT_HEIGHT = 'min-h-[52px] in-data-[role=elder]:min-h-[68px]'

export function BigButton({ tone = 'primary', className = '', ...props }: Props) {
  const height = className.includes('min-h-') ? '' : DEFAULT_HEIGHT
  return (
    <button
      type="button"
      className={`t-btn flex w-full items-center justify-center gap-2 rounded-btn border-2 px-5 text-center font-bold in-data-[role=elder]:font-extrabold disabled:opacity-40 ${height} ${TONE[tone]} ${PRESSED} ${className}`}
      {...props}
    />
  )
}
