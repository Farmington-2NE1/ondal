import { useSession } from '../auth/SessionProvider'
import { BigButton } from './BigButton'

export function LogoutButton() {
  const { logout } = useSession()
  return (
    <div className="mt-auto pt-5">
      <BigButton tone="quiet" onClick={logout}>
        로그아웃
      </BigButton>
    </div>
  )
}
