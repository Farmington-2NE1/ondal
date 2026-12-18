import { Navigate, Outlet } from 'react-router'
import { ROLE_HOME } from '../types'
import { useSession } from './SessionProvider'

/** 로그인했으면 역할 홈으로 보낸다. 로그인 직후의 이동도 여기서 일어난다. */
export function GuestOnly() {
  const { user } = useSession()
  return user ? <Navigate to={ROLE_HOME[user.role]} replace /> : <Outlet />
}
