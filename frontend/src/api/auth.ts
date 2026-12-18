import { readDb, resetDb } from '../mocks/db'
import { ROLE_LABEL, type Role, type User } from '../types'
import { mockResponse } from './mockResponse'

const DEMO_CODE = '0000'

function allUsers(): User[] {
  const { elders, ondals, guardians, centers } = readDb()
  return [...elders, ...ondals, ...guardians, ...centers].map(({ id, name, role, phone }) => ({
    id,
    name,
    role,
    phone,
  }))
}

/** 인증번호는 맞았지만 고른 역할로 로그인할 수 없을 때 */
export class AccountError extends Error {}

// POST /auth/code : 인증번호 발송. 모의 인증번호는 늘 0000이다.
export async function sendCode(_phone: string): Promise<void> {
  return mockResponse(undefined)
}

export function checkCode(code: string) {
  if (code !== DEMO_CODE) throw new Error('인증번호가 맞지 않아요.')
}

export interface LoginInput {
  role: Role
  phone: string
  code: string
}

// POST /auth/login
export async function login({ role, phone, code }: LoginInput): Promise<User> {
  checkCode(code)
  const user = allUsers().find((candidate) => phone && candidate.phone === phone)
  if (!user) throw new AccountError('가입되지 않은 번호예요.')
  if (user.role !== role) {
    throw new AccountError(`${ROLE_LABEL[user.role]} 계정으로 가입된 번호예요.`)
  }
  return mockResponse(user)
}

/** 시연용. 실제 API로 바꿀 때 지운다. */
export async function listDemoAccounts(role: Role): Promise<User[]> {
  return mockResponse(allUsers().filter((user) => user.role === role && user.phone))
}

/** 시연용. 모든 데이터를 처음 상태로 되돌린다. */
export function resetDemo() {
  resetDb()
}
