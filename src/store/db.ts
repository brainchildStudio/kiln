// 기기 안 저장소(IndexedDB). 로그인 없음. 작업(works)과 판(versions) 두 칸.
import type { Finding, Lang } from '../lint/analyze'

export type Source = 'original' | 'autofix' | 'lane:claude' | 'lane:gpt' | 'manual' | 'fired'

export interface ExceptionRec {
  ruleId: string
  line: number
  col: number
  reason: string
}

export interface Version {
  id: string
  workId: string
  parentId: string | null
  source: Source
  lang: Lang
  code: string
  violations: Finding[]
  score: number
  exceptions: ExceptionRec[]
  createdAt: number
  /** AI 레인 판이면 모델, 걸린 시간(ms), 쓴 토큰 */
  meta?: LaneMeta
}

export interface LaneMeta {
  model: string
  ms: number
  tokens: number
}

export type Provider = 'anthropic' | 'openai'

/** 키 한 칸. IndexedDB 의 따로 된 store 에만 둔다 */
export interface KeyRec {
  provider: Provider
  key: string
  savedAt: number
}

export interface Work {
  id: string
  name: string
  lang: Lang
  /** 지금 판 id */
  currentId: string
  example: boolean
  createdAt: number
  updatedAt: number
}

const DB = 'kiln'
const VER = 2

let opened: Promise<IDBDatabase> | null = null
export function open(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VER)
    req.onupgradeneeded = (e) => {
      const db = req.result
      // 기존 데이터는 그대로 두고 없는 칸만 만든다(v1 은 works·versions, v2 에서 keys 추가)
      if (e.oldVersion < 1) {
        db.createObjectStore('works', { keyPath: 'id' })
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
      }
      if (e.oldVersion < 2) db.createObjectStore('keys', { keyPath: 'provider' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return opened
}

/** 테스트에서 저장소를 새로 열 때 */
export function resetConnection() {
  opened = null
}

const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })

const wrap = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

export const newId = () => crypto.randomUUID().slice(0, 8)

export async function listWorks(): Promise<Work[]> {
  const db = await open()
  const all = await wrap<Work[]>(db.transaction('works').objectStore('works').getAll())
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getWork(id: string): Promise<Work | undefined> {
  const db = await open()
  return wrap<Work | undefined>(db.transaction('works').objectStore('works').get(id))
}

export async function listVersions(workId: string): Promise<Version[]> {
  const db = await open()
  const all = await wrap<Version[]>(db.transaction('versions').objectStore('versions').index('workId').getAll(workId))
  return all.sort((a, b) => a.createdAt - b.createdAt)
}

/** 작업과 판을 한 번에 쓴다. 둘 다 쓰이거나 둘 다 안 쓰인다 */
export async function save(work: Work, versions: Version[] = [], drop: string[] = []): Promise<void> {
  const db = await open()
  const tx = db.transaction(['works', 'versions'], 'readwrite')
  tx.objectStore('works').put(work)
  for (const v of versions) tx.objectStore('versions').put(v)
  for (const id of drop) tx.objectStore('versions').delete(id)
  await done(tx)
}

export async function removeWork(id: string): Promise<void> {
  const db = await open()
  const versions = await listVersions(id)
  const tx = db.transaction(['works', 'versions'], 'readwrite')
  tx.objectStore('works').delete(id)
  for (const v of versions) tx.objectStore('versions').delete(v.id)
  await done(tx)
}

/** 이 기기 데이터 전부 지우기. 저장한 키도 함께 지운다 */
export async function clearAll(): Promise<void> {
  const db = await open()
  const tx = db.transaction(['works', 'versions', 'keys'], 'readwrite')
  tx.objectStore('works').clear()
  tx.objectStore('versions').clear()
  tx.objectStore('keys').clear()
  await done(tx)
}

export async function getKey(provider: Provider): Promise<string | undefined> {
  const db = await open()
  return (await wrap<KeyRec | undefined>(db.transaction('keys').objectStore('keys').get(provider)))?.key
}

export async function getKeys(): Promise<Partial<Record<Provider, string>>> {
  const db = await open()
  const all = await wrap<KeyRec[]>(db.transaction('keys').objectStore('keys').getAll())
  return Object.fromEntries(all.map((k) => [k.provider, k.key]))
}

export async function setKey(provider: Provider, key: string): Promise<void> {
  const db = await open()
  const tx = db.transaction('keys', 'readwrite')
  tx.objectStore('keys').put({ provider, key: key.trim(), savedAt: Date.now() } satisfies KeyRec)
  await done(tx)
}

export async function removeKey(provider: Provider): Promise<void> {
  const db = await open()
  const tx = db.transaction('keys', 'readwrite')
  tx.objectStore('keys').delete(provider)
  await done(tx)
}
