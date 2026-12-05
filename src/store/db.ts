// 기기 안 저장소(IndexedDB). 로그인 없음. 프로젝트(projects), 작업(works), 판(versions), 키(keys), 3D 장면(scenes), 3D 파일(models) 여섯 칸.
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

/** 작업대 종류. 지금 쓸 수 있는 것은 screen 하나 */
export type Bench = 'screen' | '3d' | 'icon' | 'studio'

/** 스타일 기준 한 벌의 참조. 지금은 앱에 들어 있는 기본 묶음(토큰 CSS와 지킬 것)만 있다 */
export type StyleRef = { kind: 'default' }

export interface Project {
  id: string
  name: string
  style: StyleRef
  createdAt: number
  updatedAt: number
}

/** 3D 작업대의 장면. 작업(bench 3d) 하나에 한 칸. 장면 모양은 src/bench3d/scene.ts */
export interface SceneRec {
  workId: string
  /** SceneState 그대로(저장소는 모양을 모른다) */
  state: unknown
  size: number
  angles: string[]
  /** 굽기를 마친 장면의 표시. 장면이 바뀌면 달라진다 */
  firedSig: string | null
  updatedAt: number
}

/** 가져온 3D 파일 한 개. 프로젝트별로 둔다 */
export interface ModelRec {
  id: string
  projectId: string
  name: string
  kind: 'character' | 'icon'
  blob: Blob
  /** 목록용 작은 그림(PNG). 처음 불러올 때 찍는다 */
  thumb?: Blob
  createdAt: number
}

export interface Work {
  id: string
  /** 속한 프로젝트 */
  projectId: string
  /** 작업대 종류. 비어 있으면 screen */
  bench: Bench
  name: string
  lang: Lang
  /** 지금 판 id */
  currentId: string
  example: boolean
  createdAt: number
  updatedAt: number
}

const DB = 'kiln'
const VER = 4
export const DEFAULT_PROJECT_NAME = '내 첫 프로젝트'

let opened: Promise<IDBDatabase> | null = null
export function open(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VER)
    req.onupgradeneeded = (e) => {
      const db = req.result
      // 기존 데이터는 그대로 두고 없는 칸만 만든다(v1 은 works·versions, v2 에서 keys, v3 에서 projects, v4 에서 scenes·models 추가)
      if (e.oldVersion < 1) {
        db.createObjectStore('works', { keyPath: 'id' })
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
      }
      if (e.oldVersion < 2) db.createObjectStore('keys', { keyPath: 'provider' })
      if (e.oldVersion < 4) {
        db.createObjectStore('scenes', { keyPath: 'workId' })
        db.createObjectStore('models', { keyPath: 'id' }).createIndex('projectId', 'projectId')
      }
      if (e.oldVersion < 3) {
        const projects = db.createObjectStore('projects', { keyPath: 'id' })
        // 이미 있던 작업은 기본 프로젝트 하나에 넣는다. 작업이 없으면 프로젝트도 만들지 않는다
        const works = req.transaction!.objectStore('works')
        works.getAll().onsuccess = (ev) => {
          const all = (ev.target as IDBRequest<Work[]>).result
          if (!all.length) return
          const project: Project = {
            id: newId(),
            name: DEFAULT_PROJECT_NAME,
            style: { kind: 'default' },
            createdAt: Math.min(...all.map((w) => w.createdAt)),
            updatedAt: Math.max(...all.map((w) => w.updatedAt)),
          }
          projects.put(project)
          for (const w of all) works.put({ ...w, projectId: project.id, bench: 'screen' })
        }
      }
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

const benchOf = (w: Work): Work => (w.bench ? w : { ...w, bench: 'screen' })

export async function listWorks(): Promise<Work[]> {
  const db = await open()
  const all = await wrap<Work[]>(db.transaction('works').objectStore('works').getAll())
  return all.map(benchOf).sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getWork(id: string): Promise<Work | undefined> {
  const db = await open()
  const w = await wrap<Work | undefined>(db.transaction('works').objectStore('works').get(id))
  return w && benchOf(w)
}

export async function listProjects(): Promise<Project[]> {
  const db = await open()
  const all = await wrap<Project[]>(db.transaction('projects').objectStore('projects').getAll())
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getProject(id: string): Promise<Project | undefined> {
  const db = await open()
  return wrap<Project | undefined>(db.transaction('projects').objectStore('projects').get(id))
}

export async function saveProject(project: Project): Promise<void> {
  const db = await open()
  const tx = db.transaction('projects', 'readwrite')
  tx.objectStore('projects').put(project)
  await done(tx)
}

/** 프로젝트와 안의 작업, 판을 모두 지운다 */
export async function removeProject(id: string): Promise<void> {
  const works = (await listWorks()).filter((w) => w.projectId === id)
  const versions = (await Promise.all(works.map((w) => listVersions(w.id)))).flat()
  const db = await open()
  const models = await listModels(id)
  const tx = db.transaction(['projects', 'works', 'versions', 'scenes', 'models'], 'readwrite')
  tx.objectStore('projects').delete(id)
  for (const w of works) {
    tx.objectStore('works').delete(w.id)
    tx.objectStore('scenes').delete(w.id)
  }
  for (const v of versions) tx.objectStore('versions').delete(v.id)
  for (const m of models) tx.objectStore('models').delete(m.id)
  await done(tx)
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
  const tx = db.transaction(['works', 'versions', 'scenes'], 'readwrite')
  tx.objectStore('works').delete(id)
  tx.objectStore('scenes').delete(id)
  for (const v of versions) tx.objectStore('versions').delete(v.id)
  await done(tx)
}

/** 이 기기 데이터 전부 지우기. 저장한 키도 함께 지운다 */
export async function clearAll(): Promise<void> {
  const db = await open()
  const tx = db.transaction(['projects', 'works', 'versions', 'keys', 'scenes', 'models'], 'readwrite')
  tx.objectStore('scenes').clear()
  tx.objectStore('models').clear()
  tx.objectStore('projects').clear()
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

export async function getScene(workId: string): Promise<SceneRec | undefined> {
  const db = await open()
  return wrap<SceneRec | undefined>(db.transaction('scenes').objectStore('scenes').get(workId))
}

export async function putScene(rec: SceneRec): Promise<void> {
  const db = await open()
  const tx = db.transaction('scenes', 'readwrite')
  tx.objectStore('scenes').put(rec)
  await done(tx)
}

export async function listModels(projectId: string): Promise<ModelRec[]> {
  const db = await open()
  const all = await wrap<ModelRec[]>(db.transaction('models').objectStore('models').index('projectId').getAll(projectId))
  return all.sort((a, b) => a.createdAt - b.createdAt)
}

export async function putModel(rec: ModelRec): Promise<void> {
  const db = await open()
  const tx = db.transaction('models', 'readwrite')
  tx.objectStore('models').put(rec)
  await done(tx)
}

export async function removeModel(id: string): Promise<void> {
  const db = await open()
  const tx = db.transaction('models', 'readwrite')
  tx.objectStore('models').delete(id)
  await done(tx)
}
