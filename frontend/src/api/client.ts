import type { ApiError, ApiResult } from '../types'

/** 화면과 api 모듈은 fetch를 직접 부르지 않고 이 파일만 쓴다. */

const TOKEN_KEY = 'ondal.access_token'
const TIMEOUT_MS = 15_000

/**
 * 서버가 돌려준 오류. message는 화면에 그대로 보여 줄 수 있다.
 * 서버에 닿지 못했으면 status가 0이다.
 */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> | null = null,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

/** 다른 사람이 먼저 바꿔서(409) 최신 내용을 다시 불러와야 하는지 */
export const isConflict = (error: unknown) =>
  error instanceof ApiRequestError && error.status === 409

// ── 세션 토큰 ───────────────────────────────────────────────
// 탭마다 다른 역할로 시연할 수 있고, 탭을 닫으면 지워지도록 sessionStorage에 둔다.

export const getAccessToken = () => sessionStorage.getItem(TOKEN_KEY)

export function setAccessToken(token: string | null) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token)
  else sessionStorage.removeItem(TOKEN_KEY)
}

let onSessionExpired: () => void = () => {}

/** SessionProvider만 쓴다. 로그인이 끊겼을 때(401) 할 일을 정한다. */
export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler
}

// ── 호출 ────────────────────────────────────────────────────

/** 모든 api 함수가 마지막 인자로 받는 값 */
export interface CallOptions {
  /** useLive가 넘겨주는 취소 신호 */
  signal?: AbortSignal
  /** 로그인 없이 첫 방문 신청을 관리할 때의 manage_token. 있으면 로그인 토큰은 보내지 않는다. */
  visit_token?: string
}

interface RequestOptions extends CallOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  /** 로그인 없이 부르는 공개 API */
  is_public?: boolean
}

/** data와 meta를 함께 돌려준다. meta가 필요 없으면 callApi를 쓴다. */
export async function callApiWithMeta<T>(
  path: string,
  { method = 'GET', body, signal, visit_token, is_public = false }: RequestOptions = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  // 서버는 두 토큰을 함께 보내면 거절한다.
  const token = is_public || visit_token ? null : getAccessToken()
  if (visit_token) headers['X-Visit-Token'] = visit_token
  else if (token) headers.Authorization = `Bearer ${token}`

  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  let response: Response
  let payload: unknown
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    payload = await response.json().catch((cause: unknown) => {
      if (cause instanceof SyntaxError) return null
      throw cause
    })
  } catch (cause) {
    if (signal?.aborted) throw cause
    throw new ApiRequestError(
      0,
      timeout.aborted ? 'TIMEOUT' : 'NETWORK_ERROR',
      '서버에 연결하지 못했어요. 잠시 후 다시 해 주세요.',
    )
  }

  if (response.ok && isRecord(payload) && 'data' in payload) {
    return payload as unknown as ApiResult<T>
  }
  // 그사이 다시 로그인했다면 예전 토큰의 401로 새 세션을 끊지 않는다.
  if (response.status === 401 && token && token === getAccessToken()) onSessionExpired()
  if (!isRecord(payload) || !isRecord(payload.error)) {
    throw new ApiRequestError(
      response.status,
      'INVALID_RESPONSE',
      '서버에 연결하지 못했어요. 잠시 후 다시 해 주세요.',
    )
  }
  const { code, message, details } = (payload as unknown as ApiError).error
  throw new ApiRequestError(response.status, code, message, details)
}

export async function callApi<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await callApiWithMeta<T>(path, options)).data
}

/** 값이 있는 것만 ?a=1&b=2 로 만든다. */
export function toQuery(params: Record<string, string | number | null | undefined>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) query.set(key, String(value))
  }
  const text = query.toString()
  return text && `?${text}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
