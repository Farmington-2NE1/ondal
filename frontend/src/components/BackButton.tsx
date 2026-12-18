import { useNavigate } from 'react-router'
import { Icon } from './Icon'

export function BackButton() {
  const navigate = useNavigate()

  const handleClick = () => {
    if (window.history.length <= 1) {
      navigate('/')
    } else {
      navigate(-1)
    }
  }

  return (
    <button
      type="button"
      aria-label="뒤로가기"
      className="grid size-[52px] place-items-center rounded-btn border-2 border-line bg-white text-ink"
      onClick={handleClick}
    >
      <Icon name="back" className="size-6" />
    </button>
  )
}