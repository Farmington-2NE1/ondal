import type {
  AvailabilitySlot,
  Block,
  ConnectionStatus,
  Consent,
  FamilyConnection,
  Ondal,
  Senior,
} from '../types'
import { callApi, toQuery, type CallOptions } from './client'

/** 사람 정보 API(B 소유) */

const at = (path: string, id: string) => `${path}/${encodeURIComponent(id)}`

// ── 어르신 ──────────────────────────────────────────────────

/** SENIOR-DETAIL. 본인·승인된 보호자·등록 센터만 볼 수 있다. 어르신 본인이면 profile_id를 넣는다. */
export function getElder(seniorId: string, options?: CallOptions): Promise<Senior> {
  return callApi(at('/seniors', seniorId), options)
}

/** SENIOR-UPDATE. 어르신 본인이나 등록 센터만 고칠 수 있다. 전화번호는 바꿀 수 없다. */
export function updateElderInfo(
  seniorId: string,
  input: Partial<Pick<Senior, 'name' | 'birth_year' | 'location'>>,
): Promise<Senior> {
  return callApi(at('/seniors', seniorId), { method: 'PATCH', body: input })
}

/**
 * USER-CONSENT. 첫 로그인 동의. userId는 profile_id가 아니라 SessionUser.id다.
 * 끝나면 useSession().refreshUser()로 consent_required를 다시 읽는다.
 */
export function saveConsent(
  userId: string,
  consent: Consent,
): Promise<{ consented_at: string; consent_required: boolean }> {
  return callApi(`${at('/users', userId)}/consent`, { method: 'PATCH', body: { consent } })
}

// ── 온달 ────────────────────────────────────────────────────

/** ONDAL-PROFILE. 온달 본인의 profile_id를 넣는다. */
export function getOndal(ondalId: string, options?: CallOptions): Promise<Ondal> {
  return callApi(`${at('/ondals', ondalId)}/profile`, options)
}

export interface AvailabilityInput {
  active: boolean
  dong_codes: string[]
  slots: AvailabilitySlot[]
  has_car: boolean
  wheelchair_capable: boolean
}

export interface AvailabilityResult {
  ondal: Ondal
  slots: AvailabilitySlot[]
  conflicts: unknown[]
}

/** ONDAL-AVAILABILITY. 일부만 고치지 않고 보낸 값으로 전부 바꾼다. */
export function saveAvailability(
  ondalId: string,
  input: AvailabilityInput,
): Promise<AvailabilityResult> {
  return callApi(`${at('/ondals', ondalId)}/availability`, { method: 'PATCH', body: input })
}

// ── 가족 연결 ───────────────────────────────────────────────

/** FAMILY-LIST. 승인 전에는 senior가 가린 정보(SeniorSummary)다. */
export function listFamilyConnections(
  { status, ...options }: CallOptions & { status?: ConnectionStatus } = {},
): Promise<FamilyConnection[]> {
  return callApi(`/family/connections${toQuery({ status })}`, options)
}

/** FAMILY-CREATE. 어르신이 승인하기 전까지 pending이다. */
export function requestConnection(input: {
  senior_phone: string
  relation: string
}): Promise<FamilyConnection> {
  return callApi('/family/connections', { method: 'POST', body: input })
}

/** FAMILY-UPDATE. approve·reject는 어르신 본인만, revoke는 승인된 당사자만 할 수 있다. */
export function updateFamilyConnection(
  connectionId: string,
  action: 'approve' | 'reject' | 'revoke',
): Promise<FamilyConnection> {
  return callApi(at('/family/connections', connectionId), { method: 'PATCH', body: { action } })
}

// ── 다시 만나지 않기 ────────────────────────────────────────

/** BLOCK-LIST. 내가 정한 것만 온다. 새로 정하는 것은 평가의 never_again으로 한다. */
export function listBlocked(options?: CallOptions): Promise<Block[]> {
  return callApi('/blocks', options)
}

/** BLOCK-DELETE. 상대의 id가 아니라 Block.id를 넣는다. */
export function unblock(blockId: string): Promise<{ deleted: boolean }> {
  return callApi(at('/blocks', blockId), { method: 'DELETE' })
}
