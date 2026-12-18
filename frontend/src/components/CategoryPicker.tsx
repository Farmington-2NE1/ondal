import { CATEGORIES, CATEGORY_LABEL, type Category } from '../types'

interface Props {
  value?: Category | null
  /** 목록에서 뺄 종류 */
  exclude?: Category
  disabled?: boolean
  onPick: (category: Category) => void
}

export function CategoryPicker({ value, exclude, disabled, onPick }: Props) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {CATEGORIES.filter((category) => category !== exclude).map((category) => (
        <button
          key={category}
          type="button"
          aria-pressed={value === category}
          disabled={disabled}
          className={`flex h-16 items-center justify-center rounded-btn border-2 px-2 text-center text-[20px] font-bold text-ink disabled:opacity-40 ${
            value === category ? 'border-primary bg-primary-soft' : 'border-line bg-white'
          }`}
          onClick={() => onPick(category)}
        >
          {CATEGORY_LABEL[category]}
        </button>
      ))}
    </div>
  )
}
