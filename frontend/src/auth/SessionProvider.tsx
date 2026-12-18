import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import * as authApi from '../api/auth'
import { ApiRequestError, getAccessToken, setAccessToken, setSessionExpiredHandler } from '../api/client'
import { Loading, RetryMessage } from '../components/messages'
import type { Authenticated, LoginInput, LoginResult, SessionUser } from '../types'

interface Session {
  user: SessionUser | null
  /** 가입한 번호면 로그인까지 끝낸다. 처음 보는 번호면 signup_ticket을 돌려준다. */
  login: (input: LoginInput) => Promise<LoginResult>
  /** 가입(register, joinByVisit) 결과로 로그인한다. */
  startSession: (result: Authenticated) => void
  /** 동의하거나 이름을 고친 뒤 내 정보를 다시 읽는다. */
  refreshUser: () => Promise<void>
  logout: () => void
}

const SessionContext = createContext<Session | null>(null)

type Restore = 'loading' | 'failed' | 'ready'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  // 토큰만 저장하고, 누구인지는 언제나 서버(/auth/me)에 묻는다.
  const [restore, setRestore] = useState<Restore>(() => (getAccessToken() ? 'loading' : 'ready'))

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setAccessToken(null)
      setUser(null)
    })
  }, [])

  useEffect(() => {
    if (restore !== 'loading') return
    const controller = new AbortController()
    authApi.getMe({ signal: controller.signal }).then(
      (me) => {
        setUser(me)
        setRestore('ready')
      },
      (cause: unknown) => {
        if (controller.signal.aborted) return
        const loggedOut = cause instanceof ApiRequestError && cause.status === 401
        setRestore(loggedOut ? 'ready' : 'failed')
      },
    )
    return () => controller.abort()
  }, [restore])

  function startSession(result: Authenticated) {
    setAccessToken(result.access_token)
    setUser(result.user)
  }

  async function login(input: LoginInput) {
    const result = await authApi.login(input)
    if (result.result === 'authenticated') startSession(result)
    return result
  }

  async function refreshUser() {
    setUser(await authApi.getMe())
  }

  function logout() {
    // 서버에 닿지 않아도 이 기기에서는 로그아웃한다.
    authApi.logout().catch(() => {})
    setAccessToken(null)
    setUser(null)
  }

  if (restore === 'loading') return <Loading />
  if (restore === 'failed') {
    return (
      <RetryMessage
        text="서버에 연결하지 못했어요. 잠시 후 다시 해 주세요."
        onRetry={() => setRestore('loading')}
      />
    )
  }
  return (
    <SessionContext value={{ user, login, startSession, refreshUser, logout }}>
      {children}
    </SessionContext>
  )
}

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('SessionProvider 안에서만 쓸 수 있습니다.')
  return session
}

/** 로그인한 사용자. RequireRole 안쪽 화면에서만 쓴다. */
export function useUser(): SessionUser {
  const { user } = useSession()
  if (!user) throw new Error('로그인한 화면에서만 쓸 수 있습니다.')
  return user
}
