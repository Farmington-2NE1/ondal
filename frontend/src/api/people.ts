import { readDb, updateDb } from '../mocks/db'
import type { Elder, Ondal, Side } from '../types'
import { resolveAddress } from './address'
import { mockResponse } from './mockResponse'

// GET /guardians/:id/elders : 연결된 어르신들
export async function listLinkedElders(guardianId: string): Promise<Elder[]> {
  const { guardians, elders } = readDb()
  const guardian = guardians.find((g) => g.id === guardianId)
  if (!guardian) throw new Error('보호자를 찾을 수 없어요.')
  return mockResponse(elders.filter((e) => guardian.elderIds.includes(e.id)))
}

// GET /elders/:id
export async function getElder(id: string): Promise<Elder> {
  const elder = readDb().elders.find((e) => e.id === id)
  if (!elder) throw new Error('어르신을 찾을 수 없어요.')
  return mockResponse(elder)
}

// POST /elders/:id/consent : 대리 등록된 어르신이 첫 로그인에서 직접 동의한다
export async function saveConsent(elderId: string, notify: boolean): Promise<void> {
  updateDb((db) => {
    const elder = db.elders.find((e) => e.id === elderId)
    if (!elder) throw new Error('어르신을 찾을 수 없어요.')
    elder.consent = { at: new Date().toISOString(), notify }
  })
  return mockResponse(undefined)
}

// PUT /elders/:id : 첫 방문으로 신청된 어르신이 자기 정보를 바르게 고친다
export async function updateElderInfo(
  elderId: string,
  info: { name: string; birthYear: number; dong: string; addressDetail: string },
): Promise<void> {
  const place = resolveAddress(info.dong, info.addressDetail)
  updateDb((db) => {
    const elder = db.elders.find((e) => e.id === elderId)
    if (!elder) throw new Error('어르신을 찾을 수 없어요.')
    Object.assign(elder, place, { name: info.name, birthYear: info.birthYear })
  })
  return mockResponse(undefined)
}

// GET /ondals/:id
export async function getOndal(id: string): Promise<Ondal> {
  const ondal = readDb().ondals.find((o) => o.id === id)
  if (!ondal) throw new Error('온달을 찾을 수 없어요.')
  return mockResponse(ondal)
}

export interface BlockedPerson {
  id: string
  name: string
}

// GET /blocks : 내가 '다시 만나지 않기'로 정한 사람들. 상대가 정한 것은 알려 주지 않는다.
export async function listBlocked(side: Side, userId: string): Promise<BlockedPerson[]> {
  const { blocks, elders, ondals } = readDb()
  const mine = blocks.filter((b) => b.by === side)
  const people =
    side === 'elder'
      ? ondals.filter((o) => mine.some((b) => b.elderId === userId && b.ondalId === o.id))
      : elders.filter((e) => mine.some((b) => b.ondalId === userId && b.elderId === e.id))
  return mockResponse(people.map(({ id, name }) => ({ id, name })))
}

// DELETE /blocks/:otherId
export async function unblock(side: Side, userId: string, otherId: string): Promise<void> {
  const [elderId, ondalId] = side === 'elder' ? [userId, otherId] : [otherId, userId]
  updateDb((db) => {
    db.blocks = db.blocks.filter(
      (b) => !(b.by === side && b.elderId === elderId && b.ondalId === ondalId),
    )
  })
  return mockResponse(undefined)
}
