// 기기 안 저장소(IndexedDB, 판 8). 로그인 없음. 프로젝트(projects), 작업(works), 판(versions), 키(keys), 3D 장면(scenes), 3D 파일(models), 스튜디오와 아이콘 문서(docs), 맡긴 일(tasks) 여덟 칸.
// 장면, 3D 파일, 문서는 옛 작업대가 쓰던 칸이라 읽고 쓰는 함수는 없고, 백업(readAll, writeAll)과 지우기만 이 칸들을 다룬다.
import { t } from '../i18n'
import type { Finding, Lang } from '../lint/analyze'
import { defaultProfile, type ProjectProfile } from '../profile/model'
import type { StyleOverrides } from '../profile/style'
import type { StyleSamples } from '../profile/read'

export type Source = 'original' | 'autofix' | 'lane:claude' | 'lane:gpt' | 'manual' | 'fired' | 'image' | 'site'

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
  /** 측정값을 이미 아는 판(Figma 프레임). 있으면 미리보기에서 재지 않고 이 값으로 비교한다 */
  samples?: StyleSamples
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

/** 작업대 종류 */
export type Bench = 'screen' | '3d' | 'icon' | 'studio'

/** 스타일 기준 한 벌의 참조. 지금은 앱에 들어 있는 기본 묶음(토큰 CSS와 지킬 것)만 있다 */
export type StyleRef = { kind: 'default' }

export interface Project {
  id: string
  name: string
  style: StyleRef
  /** 프로젝트 프로필 한 벌(강조색이 스타일 기준에 반영된다). db 5 이전 프로젝트에는 없을 수 있어 읽을 때 profileOf 를 쓴다 */
  profile?: ProjectProfile
  /** 살아 있는 토큰: 저장한 다이얼 값(기본값과 다른 칸만). 없으면 기본. db 7 에서 빈 값으로 붙는다 */
  dials?: StyleOverrides
  /** 렌더 실측의 대비 기준 단계. 없으면 AA */
  contrast?: 'AA' | 'AAA'
  createdAt: number
  updatedAt: number
}

/** 3D 작업대의 장면. 작업(bench 3d) 하나에 한 칸. 장면 본문은 뺀 3D 작업대 것이라 모양을 읽지 않고 그대로 둔다 */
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

/** 스튜디오 작업대의 문서. 작업(bench studio) 하나에 한 칸. SNS 카드 묶음 또는 인쇄물 한 건. 본문은 뺀 작업대 것이라 모양을 읽지 않고 그대로 둔다 */
export interface DocRec {
  workId: string
  kind: 'sns' | 'print' | 'brand'
  /** 문서 본문 그대로(저장소는 모양을 모른다) */
  body: unknown
  /** 굽기를 마친 문서의 표시. 문서나 프로필이 바뀌면 달라진다 */
  firedSig: string | null
  updatedAt: number
}

export type TaskStatus = 'run' | 'needs' | 'ready' | 'fired'
/** needs 가 된 까닭: 남은 어긋남이 있음, 창이 닫혀 중단됨, 모든 레인 실패, 사용자가 멈춤 */
export type TaskNote = 'below' | 'interrupted' | 'failed' | 'stopped'

/** 일 맡기기의 작업 한 건. 시안은 workId 의 작업 안에 판으로 쌓인다(첫 결과가 나오기 전에는 workId 가 없다) */
export interface Task {
  id: string
  projectId: string
  name: string
  /** 사용자가 쓴 한 문장 */
  prompt: string
  /** 참고 이미지(data URL) */
  refs: string[]
  agents: Provider[]
  /** 이미지로 시작한 일(「이 그림대로 재현」). 맨 처음 만든 판의 출처가 'image' 가 된다 */
  origin?: 'image'
  target: number
  status: TaskStatus
  note?: TaskNote
  /** note 가 failed 일 때의 오류 종류 */
  errorKind?: string
  workId: string | null
  /** 대표 판 id */
  repId: string | null
  score: number
  /** 대표 판에 남은 어긋남 수(사유 있는 예외는 뺌). 없으면 아직 모름. 이게 0 일 때만 ready 다 */
  left?: number
  /** 레인별 점수(Both 일 때 비교용) */
  laneScores: Partial<Record<Provider, number>>
  /** 실행 중 레인별 되먹임 차례(1 부터). 끝나면 비운다 */
  rounds?: Partial<Record<Provider, number>>
  /** 마지막 실행에서 레인별로 되먹여 고친 횟수 */
  fixes?: Partial<Record<Provider, number>>
  /** 이번 실행을 시작한 때. 경과 시간의 기준 */
  startedAt: number
  createdAt: number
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
  /** 주소로 가져온 작업이면 그 주소(사이트 확인 비교의 다시 확인이 쓴다). 없어도 되는 칸 */
  sourceUrl?: string
  /** 「기준선으로 고정」한 판 id. 비교 탭의 차이가 이 판과 견준다(없으면 직전 판) */
  baselineId?: string
  createdAt: number
  updatedAt: number
}

const DB = 'kiln'
const VER = 8
export const DEFAULT_PROJECT_NAME = '내 첫 프로젝트'

/** 저장소를 못 열 때의 오류. message 가 그대로 화면 안내가 된다 */
export class StoreError extends Error {}

/** 다른 탭이 저장소 판을 올려 이 연결을 닫았다는 알림. 화면이 새로고침 안내 띠를 띄운다 */
export const DB_STALE_EVENT = 'kiln:db-stale'

let opened: Promise<IDBDatabase> | null = null
export function open(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    let rejected = false
    if (typeof indexedDB === 'undefined') return reject(new StoreError(t('db.noIdb')))
    const req = indexedDB.open(DB, VER)
    req.onupgradeneeded = (e) => {
      const db = req.result
      // 기존 데이터는 그대로 두고 없는 칸만 만든다(v1 은 works·versions, v2 에서 keys, v3 에서 projects, v4 에서 scenes·models 추가, v5 에서 프로젝트에 profile 칸, v6 에서 스튜디오 문서 docs, v7 에서 프로젝트에 dials 칸, v8 에서 작업 목록 tasks)
      if (e.oldVersion < 1) {
        db.createObjectStore('works', { keyPath: 'id' })
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
      }
      if (e.oldVersion < 2) db.createObjectStore('keys', { keyPath: 'provider' })
      if (e.oldVersion < 4) {
        db.createObjectStore('scenes', { keyPath: 'workId' })
        db.createObjectStore('models', { keyPath: 'id' }).createIndex('projectId', 'projectId')
      }
      if (e.oldVersion < 6) db.createObjectStore('docs', { keyPath: 'workId' })
      if (e.oldVersion < 8) db.createObjectStore('tasks', { keyPath: 'id' }).createIndex('projectId', 'projectId')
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
            profile: defaultProfile(),
            dials: {},
            createdAt: Math.min(...all.map((w) => w.createdAt)),
            updatedAt: Math.max(...all.map((w) => w.updatedAt)),
          }
          projects.put(project)
          for (const w of all) works.put({ ...w, projectId: project.id, bench: 'screen' })
        }
      } else if (e.oldVersion < 7) {
        // v3 이상에서 올라오는 프로젝트에는 없는 칸만 붙인다: 프로필(v5), 빈 다이얼(v7). 있는 값은 그대로(v3 이전에서 올라오는 쪽은 위에서 이미 붙여 만든다)
        const projects = req.transaction!.objectStore('projects')
        projects.getAll().onsuccess = (ev) => {
          for (const p of (ev.target as IDBRequest<Project[]>).result) if (!p.profile || !p.dials) projects.put({ ...p, profile: p.profile ?? defaultProfile(), dials: p.dials ?? {} })
        }
      }
    }
    req.onsuccess = () => {
      const db = req.result
      // 막혔다고 이미 실패로 알렸다면 늦게 열린 연결은 쓰지 않고 닫는다(다른 탭의 판 올림을 또 막지 않게)
      if (rejected) return db.close()
      // 다른 탭이 더 높은 판으로 올리려 하면 이 연결을 닫아 길을 터 주고, 다음 사용 때 새로 열게 한다
      db.onversionchange = () => {
        db.close()
        opened = null
        window.dispatchEvent(new Event(DB_STALE_EVENT))
      }
      resolve(db)
    }
    req.onerror = () => reject(new StoreError(t('db.openFail')))
    req.onblocked = () => {
      rejected = true
      reject(new StoreError(t('db.blocked')))
    }
  })
  opened.catch(() => (opened = null)) // 실패는 묶어 두지 않는다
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
  const tasks = await listTasks(id)
  const tx = db.transaction(['projects', 'works', 'versions', 'scenes', 'models', 'docs', 'tasks'], 'readwrite')
  tx.objectStore('projects').delete(id)
  for (const k of tasks) tx.objectStore('tasks').delete(k.id)
  for (const w of works) {
    tx.objectStore('works').delete(w.id)
    tx.objectStore('scenes').delete(w.id)
    tx.objectStore('docs').delete(w.id)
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

/** 작업과 판, 그 작업에 묶인 맡긴 일(tasks)을 한 번에 지운다 */
export async function removeWork(id: string): Promise<void> {
  const db = await open()
  const versions = await listVersions(id)
  const work = await getWork(id)
  const tasks = work ? (await listTasks(work.projectId)).filter((k) => k.workId === id) : []
  const tx = db.transaction(['works', 'versions', 'scenes', 'docs', 'tasks'], 'readwrite')
  for (const k of tasks) tx.objectStore('tasks').delete(k.id)
  tx.objectStore('works').delete(id)
  tx.objectStore('scenes').delete(id)
  tx.objectStore('docs').delete(id)
  for (const v of versions) tx.objectStore('versions').delete(v.id)
  await done(tx)
}

/** 이 기기 데이터 전부 지우기. 저장한 키도 함께 지운다 */
export async function clearAll(): Promise<void> {
  const db = await open()
  const tx = db.transaction(['projects', 'works', 'versions', 'keys', 'scenes', 'models', 'docs', 'tasks'], 'readwrite')
  tx.objectStore('tasks').clear()
  tx.objectStore('docs').clear()
  tx.objectStore('scenes').clear()
  tx.objectStore('models').clear()
  tx.objectStore('projects').clear()
  tx.objectStore('works').clear()
  tx.objectStore('versions').clear()
  tx.objectStore('keys').clear()
  await done(tx)
}

export async function getKeys(): Promise<Partial<Record<Provider, string>>> {
  const db = await open()
  const all = await wrap<KeyRec[]>(db.transaction('keys').objectStore('keys').getAll())
  return Object.fromEntries(all.filter((k) => (k.provider as string) !== FIGMA_SLOT).map((k) => [k.provider, k.key]))
}

/** Figma 개인 토큰. AI 키와 같은 keys 칸에 따로 두고(getKeys 에는 안 나옴), 백업에는 담기지 않는다 */
const FIGMA_SLOT = 'figma'

export async function getFigmaToken(): Promise<string> {
  const db = await open()
  const r = await wrap<{ key?: string } | undefined>(db.transaction('keys').objectStore('keys').get(FIGMA_SLOT))
  return r?.key ?? ''
}

export async function setFigmaToken(token: string): Promise<void> {
  const db = await open()
  const tx = db.transaction('keys', 'readwrite')
  tx.objectStore('keys').put({ provider: FIGMA_SLOT, key: token.trim(), savedAt: Date.now() })
  await done(tx)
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

export async function listTasks(projectId: string): Promise<Task[]> {
  const db = await open()
  const all = await wrap<Task[]>(db.transaction('tasks').objectStore('tasks').index('projectId').getAll(projectId))
  return all.sort((a, b) => b.startedAt - a.startedAt)
}

export async function putTask(task: Task): Promise<void> {
  const db = await open()
  const tx = db.transaction('tasks', 'readwrite')
  tx.objectStore('tasks').put(task)
  await done(tx)
}

export async function listModels(projectId: string): Promise<ModelRec[]> {
  const db = await open()
  const all = await wrap<ModelRec[]>(db.transaction('models').objectStore('models').index('projectId').getAll(projectId))
  return all.sort((a, b) => a.createdAt - b.createdAt)
}

export interface AllData {
  projects: Project[]
  works: Work[]
  versions: Version[]
  scenes: SceneRec[]
  models: ModelRec[]
  docs: DocRec[]
  tasks: Task[]
}

const DATA_STORES = ['projects', 'works', 'versions', 'scenes', 'models', 'docs', 'tasks']

/** 백업용: 일곱 칸을 한 번에 읽는다(키는 읽지 않는다). 한 읽기 트랜잭션이라 중간에 바뀌지 않은 모습이다 */
export async function readAll(): Promise<AllData> {
  const db = await open()
  const tx = db.transaction(DATA_STORES)
  const all = <T>(name: string) => wrap<T[]>(tx.objectStore(name).getAll())
  const [projects, works, versions, scenes, models, docs, tasks] = await Promise.all([all<Project>('projects'), all<Work>('works'), all<Version>('versions'), all<SceneRec>('scenes'), all<ModelRec>('models'), all<DocRec>('docs'), all<Task>('tasks')])
  return { projects, works: works.map(benchOf), versions, scenes, models, docs, tasks }
}

/** 백업 가져오기: 일곱 칸에 한 트랜잭션으로 쓴다. 같은 번호는 덮어쓰고 나머지는 그대로 둔다. 하나라도 실패하면 아무것도 쓰이지 않는다. 키는 건드리지 않는다. 없는 칸은 건너뛴다 */
export async function writeAll(data: Partial<AllData>): Promise<void> {
  const db = await open()
  const tx = db.transaction(DATA_STORES, 'readwrite')
  const finished = done(tx)
  try {
    for (const [name, rows] of Object.entries(data)) for (const r of rows ?? []) tx.objectStore(name).put(r)
  } catch (e) {
    tx.abort()
    await finished.catch(() => {})
    throw e
  }
  await finished
}
