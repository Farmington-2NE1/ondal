import { CATEGORIES, CATEGORY_LABEL, type Category } from '../types'
import { BigButton } from './BigButton'

interface Props {
  value?: Category | null
  /** 목록에서 뺄 종류 */
  exclude?: Category
  disabled?: boolean
  onPick: (category: Category) => void
}

export function CategoryPicker({ value, exclude, disabled, onPick }: Props) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {CATEGORIES.filter((category) => category !== exclude).map((category) => (
        <BigButton
          key={category}
          tone="plain"
          aria-pressed={value === category}
          disabled={disabled}
          className="min-h-[96px] px-2 in-data-[role=elder]:min-h-[96px]"
          onClick={() => onPick(category)}
        >
          {CATEGORY_LABEL[category]}
        </BigButton>
      ))}
    </div>
  )
}
