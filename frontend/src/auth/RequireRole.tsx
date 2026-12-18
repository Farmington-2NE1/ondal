import { Navigate, Outlet } from 'react-router'
import { ROLE_HOME, type Role } from '../types'
import { useSession } from './SessionProvider'

/** 역할 홈을 지킨다. 로그인 전이면 /로, 다른 역할이면 자기 홈으로 보낸다. 실제 권한은 서버가 검사한다. */
export function RequireRole({ role }: { role: Role }) {
  const { user } = useSession()
  if (!user) return <Navigate to="/" replace />
  if (user.role !== role) return <Navigate to={ROLE_HOME[user.role]} replace />
  return <Outlet />
}
