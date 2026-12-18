/** 선형 아이콘(stroke 2). 이모지 대신 쓴다. */
const PATHS = {
  home: 'M3 11l9-7 9 7v9H3z M9 20v-6h6v6',
  back: 'M15 18l-6-6 6-6',
  check: 'M5 12l5 5L20 7',
  warn: 'M12 3l10 18H2L12 3z M12 10v5 M12 18h.01',
  star: 'M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8l-5.8 3.1 1.1-6.5L2.6 9.8l6.5-.9L12 3z',
  circle: 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16z',
}

export type IconName = keyof typeof PATHS

interface Props {
  name: IconName
  className?: string
  /** 속을 채운다(선택된 별점, 지난 단계 표시 등) */
  filled?: boolean
}

export function Icon({ name, className = 'size-6', filled = false }: Props) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
