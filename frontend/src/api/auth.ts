import { isPhone } from '../lib/phone'
import type {
  Authenticated,
  CodeChallenge,
  DemoAccount,
  DemoMeta,
  LoginInput,
  LoginResult,
  RegisterInput,
  Role,
  SessionUser,
} from '../types'
import { callApi, type CallOptions } from './client'

/** AUTH-CODE */
export async function sendCode(phone: string): Promise<CodeChallenge> {
  if (!isPhone(phone)) throw new Error('휴대폰 번호 11자리를 확인해 주세요.')
  return callApi('/auth/code', { method: 'POST', body: { phone }, is_public: true })
}

/** 형식만 본다. 맞는 번호인지는 서버가 login과 joinByVisit에서 확인한다. */
export const checkCode = (code: string) => /^\d{4}$/.test(code)

/** AUTH-LOGIN. 처음 보는 번호면 result가 signup_required다. 화면에서는 useSession().login을 쓴다. */
export function login(input: LoginInput): Promise<LoginResult> {
  return callApi('/auth/login', { method: 'POST', body: input, is_public: true })
}

/** AUTH-REGISTER. 끝나면 useSession().startSession(결과)를 부른다. */
export function register(input: RegisterInput): Promise<Authenticated> {
  return callApi('/auth/register', { method: 'POST', body: input, is_public: true })
}

/** AUTH-ME */
export function getMe(options?: CallOptions): Promise<SessionUser> {
  return callApi('/auth/me', options)
}

/** AUTH-LOGOUT */
export function logout(): Promise<{ deleted: boolean }> {
  return callApi('/auth/logout', { method: 'POST', body: {} })
}

let demoMeta: Promise<DemoMeta> | null = null

/** META-DEMO. 한 번만 불러온다. 실패하면 다음에 다시 부른다. */
export function getDemoMeta(): Promise<DemoMeta> {
  demoMeta ??= callApi<DemoMeta>('/meta/demo', { is_public: true }).catch((cause: unknown) => {
    demoMeta = null
    throw cause
  })
  return demoMeta
}

export async function listDemoAccounts(role: Role): Promise<DemoAccount[]> {
  return (await getDemoMeta()).accounts.filter((account) => account.role === role)
}

/** META-RESET. 센터로 로그인해야 하고, 끝나면 모든 로그인이 끊긴다. */
export function resetDemo(): Promise<{ reset: boolean; sessions_revoked: boolean }> {
  return callApi('/meta/reset-demo', { method: 'POST', body: { confirm: true } })
}
