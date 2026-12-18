import type { Block, Elder, Guardian, HelpRequest, Ondal, User } from '../types'
import centers from './centers.json'
import elders from './elders.json'
import guardians from './guardians.json'
import ondals from './ondals.json'
import requests from './requests.json'

/**
 * 백엔드가 생기기 전까지 쓰는 가짜 데이터베이스. src/api 에서만 불러 쓴다.
 * localStorage에 저장하므로 역할을 바꿔 로그인하거나 다른 탭을 열어도 이어진다.
 */

export interface Db {
  elders: Elder[]
  ondals: Ondal[]
  guardians: Guardian[]
  centers: User[]
  requests: HelpRequest[]
  blocks: Block[]
}

// 데이터 모양을 바꾸면 뒤의 숫자를 올린다.
const STORAGE_KEY = 'ondal.db.7'

const seed = { elders, ondals, guardians, centers, requests, blocks: [] } as unknown as Db

export function readDb(): Db {
  const saved = localStorage.getItem(STORAGE_KEY)
  return saved ? (JSON.parse(saved) as Db) : structuredClone(seed)
}

/** change가 오류를 던지면 아무것도 저장하지 않는다. */
export function updateDb(change: (db: Db) => void) {
  const db = readDb()
  change(db)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
}

export function resetDb() {
  localStorage.removeItem(STORAGE_KEY)
}
