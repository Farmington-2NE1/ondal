import type { ButtonHTMLAttributes } from 'react'

const TONE = {
  primary: 'border-primary-pressed bg-primary-strong text-white hover:bg-primary-pressed',
  plain: 'border-primary bg-white text-primary-pressed hover:bg-primary-soft',
  quiet: 'border-transparent bg-transparent text-primary-pressed underline hover:bg-primary-soft',
}

/** aria-pressed가 true인 버튼은 '선택됨'으로 보인다. */
const PRESSED =
  'aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-ink aria-pressed:ring-2 aria-pressed:ring-primary-pressed'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: keyof typeof TONE
}

/** 높이를 따로 정하지 않으면 56px(어르신 화면은 68px)이다. */
const DEFAULT_HEIGHT = 'min-h-[56px] in-data-[role=elder]:min-h-[68px]'

export function BigButton({ tone = 'primary', className = '', ...props }: Props) {
  const height = className.includes('min-h-') ? '' : DEFAULT_HEIGHT
  return (
    <button
      type="button"
      className={`t-btn w-full rounded-btn border-4 px-5 py-3 font-bold disabled:opacity-40 ${height} ${TONE[tone]} ${PRESSED} ${className}`}
      {...props}
    />
  )
}
