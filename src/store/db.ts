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
const VER = 1

let opened: Promise<IDBDatabase> | null = null
export function open(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VER)
    req.onupgradeneeded = () => {
      const db = req.result
      db.createObjectStore('works', { keyPath: 'id' })
      db.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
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

/** 이 기기 데이터 전부 지우기 */
export async function clearAll(): Promise<void> {
  const db = await open()
  const tx = db.transaction(['works', 'versions'], 'readwrite')
  tx.objectStore('works').clear()
  tx.objectStore('versions').clear()
  await done(tx)
}
