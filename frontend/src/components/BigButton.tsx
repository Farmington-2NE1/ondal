import type { ButtonHTMLAttributes } from 'react'

const TONE = {
  primary: 'border-gray-900 bg-gray-900 text-white',
  plain: 'border-gray-400 bg-white text-gray-900',
  quiet: 'border-transparent bg-transparent text-gray-600 underline',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: keyof typeof TONE
}

export function BigButton({ tone = 'primary', className = '', ...props }: Props) {
  return (
    <button
      type="button"
      className={`min-h-16 w-full rounded-2xl border-2 px-5 py-3 font-bold disabled:opacity-40 ${TONE[tone]} ${className}`}
      {...props}
    />
  )
}
