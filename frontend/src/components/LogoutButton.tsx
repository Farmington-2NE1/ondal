import { useSession } from '../auth/SessionProvider'
import { BigButton } from './BigButton'

/** note: 로그아웃하기 전에 알려 줄 말 */
export function LogoutButton({ note }: { note?: string }) {
  const { logout } = useSession()
  return (
    <div className="mt-auto pt-5 text-center">
      {note && <p className="text-xl text-gray-700">{note}</p>}
      <BigButton tone="quiet" onClick={logout}>
        로그아웃
      </BigButton>
    </div>
  )
}
