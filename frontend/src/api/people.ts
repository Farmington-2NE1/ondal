import type { Consent, ConnectionStatus, FamilyConnection, Senior } from '../types'
import { callApi, toQuery, type CallOptions } from './client'

/** SENIOR-DETAIL. 사용자 id가 아니라 senior_id(어르신의 profile_id)를 넣는다. */
export function getElder(seniorId: string, options?: CallOptions): Promise<Senior> {
  return callApi(`/seniors/${encodeURIComponent(seniorId)}`, options)
}

/** SENIOR-UPDATE. 번호와 가입 경로는 바꿀 수 없다. */
export function updateElderInfo(
  seniorId: string,
  input: Partial<Pick<Senior, 'name' | 'birth_year' | 'location'>>,
): Promise<Senior> {
  return callApi(`/seniors/${encodeURIComponent(seniorId)}`, { method: 'PATCH', body: input })
}

/** USER-CONSENT. profile_id가 아니라 사용자 id를 넣는다. 끝나면 useSession().refreshUser()를 부른다. */
export function saveConsent(
  userId: string,
  consent: Consent,
): Promise<{ consented_at: string; consent_required: boolean }> {
  return callApi(`/users/${encodeURIComponent(userId)}/consent`, {
    method: 'PATCH',
    body: { consent },
  })
}

/** FAMILY-LIST. 로그인한 어르신이나 보호자의 연결 */
export function listFamilyConnections(
  { status, ...options }: CallOptions & { status?: ConnectionStatus } = {},
): Promise<FamilyConnection[]> {
  return callApi(`/family/connections${toQuery({ status })}`, options)
}

/** FAMILY-UPDATE. 승인과 거절은 어르신 본인만 한다. */
export function updateFamilyConnection(
  connectionId: string,
  action: 'approve' | 'reject' | 'revoke',
): Promise<FamilyConnection> {
  return callApi(`/family/connections/${encodeURIComponent(connectionId)}`, {
    method: 'PATCH',
    body: { action },
  })
}
