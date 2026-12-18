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
          tone={value === category ? 'primary' : 'plain'}
          aria-pressed={value === category}
          disabled={disabled}
          className="min-h-24 px-2"
          onClick={() => onPick(category)}
        >
          {CATEGORY_LABEL[category]}
        </BigButton>
      ))}
    </div>
  )
}
