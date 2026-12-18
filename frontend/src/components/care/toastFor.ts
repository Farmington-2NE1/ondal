import { cancelText } from '../../lib/format'
import type { RequestDetail } from '../../types'

export function toastFor(request: RequestDetail): string | null {
  const { status, elder, ondal } = request
  switch (status) {
    case 'accepted':
      return `${ondal?.name}님이 수락했어요.`
    case 'moving':
      return `${ondal?.name}님이 출발했어요.`
    case 'arrived':
      return `${ondal?.name}님이 ${elder.name} 어르신께 도착했어요.`
    case 'done':
      return '도움이 끝났어요.'
    case 'canceled':
      return cancelText(request)
    default:
      return null
  }
}
