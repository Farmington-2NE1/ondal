import { createContext, useContext, useState, type ReactNode } from 'react'
import * as authApi from '../api/auth'
import * as visitApi from '../api/visit'
import type { User } from '../types'

// 탭마다 다른 역할로 시연할 수 있게 탭의 세션(sessionStorage)을 먼저 쓰고,
// 앱을 새로 열면 마지막 로그인(localStorage)을 이어 쓴다.
const STORAGE_KEY = 'ondal.user'

interface Session {
  user: User | null
  login: (input: authApi.LoginInput) => Promise<void>
  /** 첫 방문 링크로 가입하면서 로그인한다 */
  joinByVisit: (joinToken: string, phone: string, code: string) => Promise<void>
  logout: () => void
}

const SessionContext = createContext<Session | null>(null)

function saveUser(user: User | null) {
  const value = JSON.stringify(user)
  sessionStorage.setItem(STORAGE_KEY, value)
  localStorage.setItem(STORAGE_KEY, value)
}

function loadUser(): User | null {
  const saved = sessionStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY)
  if (!saved) return null
  // 이 탭의 세션으로 굳혀서 다른 탭의 로그인에 흔들리지 않게 한다.
  sessionStorage.setItem(STORAGE_KEY, saved)
  return JSON.parse(saved) as User | null
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(loadUser)

  function start(loggedIn: User) {
    saveUser(loggedIn)
    setUser(loggedIn)
  }

  async function login(input: authApi.LoginInput) {
    start(await authApi.login(input))
  }

  async function joinByVisit(joinToken: string, phone: string, code: string) {
    start(await visitApi.joinByVisit(joinToken, phone, code))
  }

  function logout() {
    saveUser(null)
    setUser(null)
  }

  return <SessionContext value={{ user, login, joinByVisit, logout }}>{children}</SessionContext>
}

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('SessionProvider 안에서만 쓸 수 있습니다.')
  return session
}

/** 로그인한 사용자. RequireRole 안쪽 화면에서만 쓴다. */
export function useUser(): User {
  const { user } = useSession()
  if (!user) throw new Error('로그인한 화면에서만 쓸 수 있습니다.')
  return user
}
