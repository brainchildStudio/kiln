// 백업 JSON 의 형식과 검사. React, DOM, IndexedDB 를 쓰지 않는다. 이전 사이드 프로젝트의 backup-parse 를 킬른 저장소에 맞게 옮겼다.
// 가져오기는 먼저 전부 검사한다. 하나라도 틀리면 던지고, 아무것도 쓰이지 않는다.
import { migrateProfile, validateProfile } from '../profile/model'
import { validateOverrides } from '../profile/style'
import { t } from '../i18n'
import type { Bench, DocRec, Project, SceneRec, Source, Task, TaskNote, TaskStatus, Version, Work } from './db'

export const BACKUP_FORMAT = 'kiln-backup'
/** 형식 버전. 읽지 못하는 판은 거절한다 */
export const BACKUP_VERSION = 4
/** 읽을 수 있는 옛 형식. 1 은 문서(docs) 칸이 없고, 2 는 문서가 스튜디오 것뿐이다(아이콘 문서는 3 부터), 3 까지는 맡긴 일(tasks) 칸이 없다(4 부터. 없으면 빈 목록으로 읽는다) */
export const BACKUP_READABLE = [1, 2, 3, 4]
export const ID_RE = /^[A-Za-z0-9_-]{1,80}$/

/** 3D 파일 한 개. 파일은 base64 글로 담는다 */
export interface ModelBackup {
  id: string
  projectId: string
  name: string
  kind: 'character' | 'icon'
  createdAt: number
  blob: { type: string; base64: string }
  thumb?: { type: string; base64: string }
}

/** 검사를 통과한 백업. 키(keys)는 담지 않는다 */
export interface Backup {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: string
  projects: Project[]
  works: Work[]
  versions: Version[]
  scenes: SceneRec[]
  models: ModelBackup[]
  docs: DocRec[]
  tasks: Task[]
}

export class BackupError extends Error {}
const fail = (m: string): never => {
  throw new BackupError(m)
}

const nth = (label: string, i: number) => t('bk.nth', { label, n: i + 1 })

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const str = (v: unknown) => typeof v === 'string'
const list = (v: unknown, label: string): unknown[] => (Array.isArray(v) ? v : fail(t('bk.badList', { label })))
const only = (o: Obj, keys: string[], label: string) => {
  const stray = Object.keys(o).find((k) => !keys.includes(k))
  if (stray) fail(t('bk.stray', { label, k: stray }))
}

const BENCHES: Bench[] = ['screen', '3d', 'icon', 'studio']
const SOURCES: Source[] = ['original', 'autofix', 'lane:claude', 'lane:gpt', 'manual', 'fired', 'image', 'site']
const TASK_STATUSES: TaskStatus[] = ['run', 'needs', 'ready', 'fired']
const TASK_NOTES: TaskNote[] = ['below', 'interrupted', 'failed', 'stopped']
const PROVIDER_IDS = ['anthropic', 'openai']
const B64 = /^[A-Za-z0-9+/]*={0,2}$/

const ids = (label: string, items: Obj[], key: string): Set<string> => {
  const seen = new Set<string>()
  items.forEach((o, i) => {
    const id = o[key]
    if (typeof id !== 'string' || !ID_RE.test(id)) fail(`${nth(label, i)}: ${t('bk.badId')}`)
    if (seen.has(id as string)) fail(`${nth(label, i)}: ${t('bk.dupId', { id: String(id) })}`)
    seen.add(id as string)
  })
  return seen
}

const items = (v: unknown, label: string): Obj[] => list(v, label).map((o, i) => (isObj(o) ? o : fail(t('bk.badItem', { item: nth(label, i) }))))

function readProject(o: Obj, i: number): Project {
  const L = nth(t('bk.proj'), i)
  only(o, ['id', 'name', 'style', 'profile', 'dials', 'contrast', 'createdAt', 'updatedAt'], L)
  if (!str(o.name) || !num(o.createdAt) || !num(o.updatedAt)) fail(`${L}: ${t('bk.nameTime')}`)
  if (!isObj(o.style) || o.style.kind !== 'default') fail(`${L}: ${t('bk.style')}`)
  if (o.dials !== undefined) {
    const bad = validateOverrides(o.dials)
    if (bad) fail(`${L}: ${bad}`)
  }
  if (o.contrast !== undefined && o.contrast !== 'AA' && o.contrast !== 'AAA') fail(`${L}: ${t('bk.badValue')}`)
  if (o.profile !== undefined) {
    // 형식 1 백업에는 1판 프로필이 들어 있다. 올린 뒤 검사한다
    const up = migrateProfile(o.profile)
    const bad = validateProfile(up)
    if (bad) fail(`${L}: ${bad}`)
    return { ...o, profile: up } as unknown as Project
  }
  return o as unknown as Project
}

function readWork(o: Obj, i: number, projects: Set<string>): Work {
  const L = nth(t('bk.work'), i)
  only(o, ['id', 'projectId', 'bench', 'name', 'lang', 'currentId', 'example', 'sourceUrl', 'baselineId', 'createdAt', 'updatedAt'], L)
  if (o.sourceUrl !== undefined && (typeof o.sourceUrl !== 'string' || o.sourceUrl.length > 2048)) fail(`${L}: ${t('bk.badValue')}`)
  if (o.baselineId !== undefined && !str(o.baselineId)) fail(`${L}: ${t('bk.badValue')}`)
  if (!str(o.name) || !num(o.createdAt) || !num(o.updatedAt) || typeof o.example !== 'boolean') fail(`${L}: ${t('bk.badValue')}`)
  if (!BENCHES.includes(o.bench as Bench)) fail(`${L}: ${t('bk.benchKind')}`)
  if (o.lang !== 'react' && o.lang !== 'html') fail(`${L}: ${t('bk.codeKind')}`)
  if (!projects.has(o.projectId as string)) fail(`${L}: ${t('bk.noProject')}`)
  return o as unknown as Work
}

function readVersion(o: Obj, i: number, works: Set<string>): Version {
  const L = nth(t('bk.ver'), i)
  only(o, ['id', 'workId', 'parentId', 'source', 'lang', 'code', 'violations', 'score', 'exceptions', 'createdAt', 'meta', 'samples'], L)
  if (!works.has(o.workId as string)) fail(`${L}: ${t('bk.noWork')}`)
  if (!SOURCES.includes(o.source as Source)) fail(`${L}: ${t('bk.verKind')}`)
  if (o.lang !== 'react' && o.lang !== 'html') fail(`${L}: ${t('bk.codeKind')}`)
  if (!str(o.code) || !num(o.score) || !num(o.createdAt)) fail(`${L}: ${t('bk.badValue')}`)
  if (o.parentId !== null && !str(o.parentId)) fail(`${L}: ${t('bk.parent')}`)
  for (const f of list(o.violations, `${L} ${t('bk.findings')}`)) {
    if (!isObj(f) || !str(f.ruleId) || !num(f.line) || !num(f.col) || (f.severity !== 'error' && f.severity !== 'warn')) fail(`${L}: ${t('bk.finding')}`)
  }
  for (const e of list(o.exceptions, `${L} ${t('wk.exceptions')}`)) {
    if (!isObj(e) || !str(e.ruleId) || !num(e.line) || !num(e.col) || !str(e.reason)) fail(`${L}: ${t('bk.exception')}`)
  }
  if (o.meta !== undefined) {
    const m = o.meta
    if (!isObj(m) || !str(m.model) || !num(m.ms) || !num(m.tokens)) fail(`${L}: ${t('bk.ai')}`)
  }
  if (o.samples !== undefined) {
    const m = o.samples
    const arr = (k: string, ok: (r: unknown) => boolean) => isObj(m) && Array.isArray(m[k]) && (m[k] as unknown[]).every(ok)
    const rec = (r: unknown) => isObj(r) && num(r.px) && num(r.weight)
    const ok =
      arr('colors', (r) => isObj(r) && Array.isArray(r.rgb) && r.rgb.length === 3 && r.rgb.every(num) && num(r.weight)) &&
      arr('radii', num) &&
      arr('fonts', rec) &&
      arr('spacing', num)
    if (!ok) fail(`${L}: ${t('bk.badValue')}`)
  }
  return o as unknown as Version
}

function readScene(o: Obj, i: number, works: Set<string>): SceneRec {
  const L = nth(t('bk.scene'), i)
  only(o, ['workId', 'state', 'size', 'angles', 'firedSig', 'updatedAt'], L)
  if (!works.has(o.workId as string)) fail(`${L}: ${t('bk.noWork')}`)
  if (!isObj(o.state)) fail(`${L}: ${t('bk.sceneVal')}`)
  if (!num(o.size) || !num(o.updatedAt) || !list(o.angles, `${L} ${t('bk.angles')}`).every(str) || (o.firedSig !== null && !str(o.firedSig))) fail(`${L}: ${t('bk.badValue')}`)
  return o as unknown as SceneRec
}

function readDoc(o: Obj, i: number, works: Work[], version: number): DocRec {
  const L = nth(t('bk.doc'), i)
  only(o, ['workId', 'kind', 'body', 'firedSig', 'updatedAt'], L)
  const w = works.find((x) => x.id === o.workId)
  if (o.kind !== 'sns' && o.kind !== 'print' && o.kind !== 'brand') fail(`${L}: ${t('bk.docKind')}`)
  if (o.kind === 'brand' && version < 3) fail(`${L}: ${t('bk.brandOld', { v: version })}`)
  const bench = o.kind === 'brand' ? 'icon' : 'studio'
  if (!w || w.bench !== bench) fail(`${L}: ${t('bk.noBenchWork', { bench })}`)
  if (!isObj(o.body)) fail(`${L}: ${t('bk.body')}`)
  // 뺀 작업대(스튜디오, 아이콘)의 문서(sns, print, brand)는 본문을 읽지 않고 받아 두기만 한다
  if (!num(o.updatedAt) || (o.firedSig !== null && !str(o.firedSig))) fail(`${L}: ${t('bk.badValue')}`)
  return o as unknown as DocRec
}

/** 맡긴 일 한 건. 연결된 작업과 대표 판이 백업 안에 있어야 한다 */
function readTask(o: Obj, i: number, projects: Set<string>, works: Set<string>, versions: Map<string, Version>): Task {
  const L = nth(t('bk.task'), i)
  only(o, ['id', 'projectId', 'name', 'prompt', 'refs', 'agents', 'origin', 'target', 'status', 'note', 'errorKind', 'workId', 'repId', 'score', 'left', 'laneScores', 'rounds', 'fixes', 'startedAt', 'createdAt', 'updatedAt'], L)
  if (!projects.has(o.projectId as string)) fail(`${L}: ${t('bk.noProject')}`)
  if (!str(o.name) || !str(o.prompt) || !num(o.target) || !num(o.score) || (o.left !== undefined && !num(o.left)) || !num(o.startedAt) || !num(o.createdAt) || !num(o.updatedAt)) fail(`${L}: ${t('bk.badValue')}`)
  if (!TASK_STATUSES.includes(o.status as TaskStatus) || (o.note !== undefined && !TASK_NOTES.includes(o.note as TaskNote)) || (o.errorKind !== undefined && !str(o.errorKind)) || (o.origin !== undefined && o.origin !== 'image')) fail(`${L}: ${t('bk.taskVal')}`)
  if (!list(o.refs, `${L} ${t('bk.refs')}`).every(str)) fail(`${L}: ${t('bk.taskVal')}`)
  const agents = list(o.agents, `${L} ${t('bk.agents')}`)
  if (!agents.length || !agents.every((a) => PROVIDER_IDS.includes(a as string))) fail(`${L}: ${t('bk.taskVal')}`)
  for (const k of ['laneScores', 'rounds', 'fixes'] as const) {
    const m = o[k]
    if (m === undefined && k !== 'laneScores') continue
    if (!isObj(m) || Object.entries(m).some(([p, n]) => !PROVIDER_IDS.includes(p) || !num(n))) fail(`${L}: ${t('bk.taskVal')}`)
  }
  if (o.workId !== null && !(str(o.workId) && works.has(o.workId as string))) fail(`${L}: ${t('bk.noWork')}`)
  if (o.repId !== null && !(str(o.repId) && o.workId !== null && versions.get(o.repId as string)?.workId === o.workId)) fail(`${L}: ${t('bk.taskRep')}`)
  return o as unknown as Task
}

const readBlob = (v: unknown, L: string): { type: string; base64: string } => {
  if (!isObj(v) || !str(v.type) || !str(v.base64) || !B64.test(v.base64 as string) || (v.base64 as string).length % 4 !== 0) fail(`${L}: ${t('bk.file')}`)
  return v as unknown as { type: string; base64: string }
}

/** 글을 바이트로 */
export function bytesOf(base64: string): Uint8Array {
  const bin = atob(base64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function readModel(o: Obj, i: number, projects: Set<string>): ModelBackup {
  const L = nth(t('bk.model'), i)
  only(o, ['id', 'projectId', 'name', 'kind', 'createdAt', 'blob', 'thumb'], L)
  if (!projects.has(o.projectId as string)) fail(`${L}: ${t('bk.noProject')}`)
  if (!str(o.name) || !num(o.createdAt) || (o.kind !== 'character' && o.kind !== 'icon')) fail(`${L}: ${t('bk.badValue')}`)
  const blob = readBlob(o.blob, L)
  // 3D 파일은 glb 만 받는다. 앞 네 글자(glTF)를 확인한다
  if (String.fromCharCode(...bytesOf(blob.base64.slice(0, 8)).slice(0, 4)) !== 'glTF') fail(`${L}: ${t('bk.glb')}`)
  if (o.thumb !== undefined) readBlob(o.thumb, L)
  return o as unknown as ModelBackup
}

/** 백업 JSON 글을 검사해 꼴을 맞춘 값으로 돌려준다. 문제가 있으면 BackupError */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return fail(t('bk.notJson'))
  }
  if (!isObj(raw) || raw.format !== BACKUP_FORMAT) return fail(t('bk.notKiln'))
  if (typeof raw.version !== 'number' || !BACKUP_READABLE.includes(raw.version)) return fail(t('bk.version', { v: String(raw.version) }))
  if ('keys' in raw) return fail(t('bk.noKeys'))
  only(raw, ['format', 'version', 'exportedAt', 'projects', 'works', 'versions', 'scenes', 'models', 'docs', 'tasks'], t('bk.backup'))
  if (raw.version === 1 && 'docs' in raw) return fail(t('bk.v1docs'))
  if (raw.version < 4 && 'tasks' in raw) return fail(t('bk.tasksOld', { v: raw.version }))

  const pObjs = items(raw.projects, t('bk.proj'))
  const projectIds = ids(t('bk.proj'), pObjs, 'id')
  const projects = pObjs.map(readProject)
  const wObjs = items(raw.works, t('bk.work'))
  const workIds = ids(t('bk.work'), wObjs, 'id')
  const works = wObjs.map((o, i) => readWork(o, i, projectIds))
  const vObjs = items(raw.versions, t('bk.ver'))
  ids(t('bk.ver'), vObjs, 'id')
  const versions = vObjs.map((o, i) => readVersion(o, i, workIds))
  const byId = new Map(versions.map((v) => [v.id, v]))
  versions.forEach((v, i) => {
    if (v.parentId !== null && byId.get(v.parentId)?.workId !== v.workId) fail(`${nth(t('bk.ver'), i)}: ${t('bk.parentWork')}`)
  })
  works.forEach((w, i) => {
    // 3D, 스튜디오, 아이콘 작업은 판 없이 장면이나 문서만 가져 currentId 가 빈 글이다
    const ok = w.currentId === '' ? w.bench === '3d' || w.bench === 'studio' || w.bench === 'icon' : byId.get(w.currentId)?.workId === w.id
    if (!ok) fail(`${nth(t('bk.work'), i)}: ${t('bk.noCurrent')}`)
  })
  const sObjs = items(raw.scenes, t('bk.scene'))
  ids(t('bk.scene'), sObjs, 'workId')
  const scenes = sObjs.map((o, i) => readScene(o, i, workIds))
  const mObjs = items(raw.models, t('bk.model'))
  ids(t('bk.model'), mObjs, 'id')
  const models = mObjs.map((o, i) => readModel(o, i, projectIds))
  const dObjs = raw.version === 1 ? [] : items(raw.docs, t('bk.doc'))
  ids(t('bk.doc'), dObjs, 'workId')
  const docs = dObjs.map((o, i) => readDoc(o, i, works, raw.version as number))
  // 형식 3 까지는 맡긴 일 칸이 없다
  const tObjs = raw.version < 4 ? [] : items(raw.tasks, t('bk.task'))
  ids(t('bk.task'), tObjs, 'id')
  const tasks = tObjs.map((o, i) => readTask(o, i, projectIds, workIds, byId))
  return { format: BACKUP_FORMAT, version: raw.version as number, exportedAt: str(raw.exportedAt) ? (raw.exportedAt as string) : '', projects, works, versions, scenes, models, docs, tasks }
}
