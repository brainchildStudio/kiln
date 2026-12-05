// 백업 JSON 의 형식과 검사. React, DOM, IndexedDB 를 쓰지 않는다. 팀 스튜디오(d13e689)의 backup-parse 를 킬른 저장소에 맞게 옮겼다.
// 가져오기는 먼저 전부 검사한다. 하나라도 틀리면 던지고, 아무것도 쓰이지 않는다.
import { validateIconBody } from '../icon/model'
import { validateDocBody } from '../studio/model'
import { migrateProfile, validateProfile } from '../profile/model'
import type { Bench, DocRec, Project, SceneRec, Source, Version, Work } from './db'

export const BACKUP_FORMAT = 'kiln-backup'
/** 형식 버전. 읽지 못하는 판은 거절한다 */
export const BACKUP_VERSION = 3
/** 읽을 수 있는 옛 형식. 1 은 문서(docs) 칸이 없고, 2 는 문서가 스튜디오 것뿐이다(아이콘 문서는 3 부터) */
export const BACKUP_READABLE = [1, 2, 3]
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
}

export class BackupError extends Error {}
const fail = (m: string): never => {
  throw new BackupError(m)
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const str = (v: unknown) => typeof v === 'string'
const list = (v: unknown, label: string): unknown[] => (Array.isArray(v) ? v : fail(`${label} 목록이 올바르지 않음.`))
const only = (o: Obj, keys: string[], label: string) => {
  const stray = Object.keys(o).find((k) => !keys.includes(k))
  if (stray) fail(`${label}에 알 수 없는 칸이 있음(${stray}).`)
}

const BENCHES: Bench[] = ['screen', '3d', 'icon', 'studio']
const SOURCES: Source[] = ['original', 'autofix', 'lane:claude', 'lane:gpt', 'manual', 'fired']
const B64 = /^[A-Za-z0-9+/]*={0,2}$/

const ids = (label: string, items: Obj[], key: string): Set<string> => {
  const seen = new Set<string>()
  items.forEach((o, i) => {
    const id = o[key]
    if (typeof id !== 'string' || !ID_RE.test(id)) fail(`${label} ${i + 1}번째: 번호 꼴이 올바르지 않음.`)
    if (seen.has(id as string)) fail(`${label} ${i + 1}번째: 번호(${String(id)})가 앞에 나온 것과 겹침.`)
    seen.add(id as string)
  })
  return seen
}

const items = (v: unknown, label: string): Obj[] => list(v, label).map((o, i) => (isObj(o) ? o : fail(`${label} ${i + 1}번째가 올바르지 않음.`)))

function readProject(o: Obj, i: number): Project {
  const L = `프로젝트 ${i + 1}번째`
  only(o, ['id', 'name', 'style', 'profile', 'createdAt', 'updatedAt'], L)
  if (!str(o.name) || !num(o.createdAt) || !num(o.updatedAt)) fail(`${L}: 이름이나 시각이 올바르지 않음.`)
  if (!isObj(o.style) || o.style.kind !== 'default') fail(`${L}: 스타일 기준을 읽지 못함.`)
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
  const L = `작업 ${i + 1}번째`
  only(o, ['id', 'projectId', 'bench', 'name', 'lang', 'currentId', 'example', 'createdAt', 'updatedAt'], L)
  if (!str(o.name) || !num(o.createdAt) || !num(o.updatedAt) || typeof o.example !== 'boolean') fail(`${L}: 값이 올바르지 않음.`)
  if (!BENCHES.includes(o.bench as Bench)) fail(`${L}: 작업대 종류를 읽지 못함.`)
  if (o.lang !== 'react' && o.lang !== 'html') fail(`${L}: 코드 종류를 읽지 못함.`)
  if (!projects.has(o.projectId as string)) fail(`${L}: 들어 있는 프로젝트가 백업에 없음.`)
  return o as unknown as Work
}

function readVersion(o: Obj, i: number, works: Set<string>): Version {
  const L = `판 ${i + 1}번째`
  only(o, ['id', 'workId', 'parentId', 'source', 'lang', 'code', 'violations', 'score', 'exceptions', 'createdAt', 'meta'], L)
  if (!works.has(o.workId as string)) fail(`${L}: 속한 작업이 백업에 없음.`)
  if (!SOURCES.includes(o.source as Source)) fail(`${L}: 판 종류를 읽지 못함.`)
  if (o.lang !== 'react' && o.lang !== 'html') fail(`${L}: 코드 종류를 읽지 못함.`)
  if (!str(o.code) || !num(o.score) || !num(o.createdAt)) fail(`${L}: 값이 올바르지 않음.`)
  if (o.parentId !== null && !str(o.parentId)) fail(`${L}: 부모 판을 읽지 못함.`)
  for (const f of list(o.violations, `${L} 어긋남`)) {
    if (!isObj(f) || !str(f.ruleId) || !num(f.line) || !num(f.col) || (f.severity !== 'error' && f.severity !== 'warn')) fail(`${L}: 어긋남 항목이 올바르지 않음.`)
  }
  for (const e of list(o.exceptions, `${L} 예외`)) {
    if (!isObj(e) || !str(e.ruleId) || !num(e.line) || !num(e.col) || !str(e.reason)) fail(`${L}: 예외 항목이 올바르지 않음.`)
  }
  if (o.meta !== undefined) {
    const m = o.meta
    if (!isObj(m) || !str(m.model) || !num(m.ms) || !num(m.tokens)) fail(`${L}: AI 정보가 올바르지 않음.`)
  }
  return o as unknown as Version
}

function readScene(o: Obj, i: number, works: Set<string>): SceneRec {
  const L = `3D 장면 ${i + 1}번째`
  only(o, ['workId', 'state', 'size', 'angles', 'firedSig', 'updatedAt'], L)
  if (!works.has(o.workId as string)) fail(`${L}: 속한 작업이 백업에 없음.`)
  if (!isObj(o.state)) fail(`${L}: 장면 값이 올바르지 않음.`)
  if (!num(o.size) || !num(o.updatedAt) || !list(o.angles, `${L} 각도`).every(str) || (o.firedSig !== null && !str(o.firedSig))) fail(`${L}: 값이 올바르지 않음.`)
  return o as unknown as SceneRec
}

function readDoc(o: Obj, i: number, works: Work[], version: number): DocRec {
  const L = `문서 ${i + 1}번째`
  only(o, ['workId', 'kind', 'body', 'firedSig', 'updatedAt'], L)
  const w = works.find((x) => x.id === o.workId)
  if (o.kind !== 'sns' && o.kind !== 'print' && o.kind !== 'brand') fail(`${L}: 문서 종류를 읽지 못함.`)
  if (o.kind === 'brand' && version < 3) fail(`${L}: 형식 ${version} 백업에는 아이콘 문서가 들어갈 수 없음.`)
  const bench = o.kind === 'brand' ? 'icon' : 'studio'
  if (!w || w.bench !== bench) fail(`${L}: 속한 ${bench === 'icon' ? '아이콘' : '스튜디오'} 작업이 백업에 없음.`)
  if (!isObj(o.body)) fail(`${L}: 본문이 올바르지 않음.`)
  const bad = o.kind === 'brand' ? validateIconBody(o.body) : validateDocBody(o.kind as 'sns' | 'print', o.body)
  if (bad) fail(`${L}: ${bad}`)
  if (!num(o.updatedAt) || (o.firedSig !== null && !str(o.firedSig))) fail(`${L}: 값이 올바르지 않음.`)
  return o as unknown as DocRec
}

const readBlob = (v: unknown, L: string): { type: string; base64: string } => {
  if (!isObj(v) || !str(v.type) || !str(v.base64) || !B64.test(v.base64 as string) || (v.base64 as string).length % 4 !== 0) fail(`${L}: 파일을 읽지 못함.`)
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
  const L = `3D 파일 ${i + 1}번째`
  only(o, ['id', 'projectId', 'name', 'kind', 'createdAt', 'blob', 'thumb'], L)
  if (!projects.has(o.projectId as string)) fail(`${L}: 들어 있는 프로젝트가 백업에 없음.`)
  if (!str(o.name) || !num(o.createdAt) || (o.kind !== 'character' && o.kind !== 'icon')) fail(`${L}: 값이 올바르지 않음.`)
  const blob = readBlob(o.blob, L)
  // 3D 파일은 glb 만 받는다. 앞 네 글자(glTF)를 확인한다
  if (String.fromCharCode(...bytesOf(blob.base64.slice(0, 8)).slice(0, 4)) !== 'glTF') fail(`${L}: 3D 파일(glb)이 아님.`)
  if (o.thumb !== undefined) readBlob(o.thumb, L)
  return o as unknown as ModelBackup
}

/** 백업 JSON 글을 검사해 꼴을 맞춘 값으로 돌려준다. 문제가 있으면 BackupError */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return fail('JSON 파일이 아님.')
  }
  if (!isObj(raw) || raw.format !== BACKUP_FORMAT) return fail('킬른에서 내보낸 백업 파일이 아님.')
  if (typeof raw.version !== 'number' || !BACKUP_READABLE.includes(raw.version)) return fail(`백업 형식 버전 ${String(raw.version)} 은(는) 이 앱이 읽지 못함.`)
  if ('keys' in raw) return fail('백업에는 키가 들어갈 수 없음.')
  only(raw, ['format', 'version', 'exportedAt', 'projects', 'works', 'versions', 'scenes', 'models', 'docs'], '백업')
  if (raw.version === 1 && 'docs' in raw) return fail('형식 1 백업에는 문서가 들어갈 수 없음.')

  const pObjs = items(raw.projects, '프로젝트')
  const projectIds = ids('프로젝트', pObjs, 'id')
  const projects = pObjs.map(readProject)
  const wObjs = items(raw.works, '작업')
  const workIds = ids('작업', wObjs, 'id')
  const works = wObjs.map((o, i) => readWork(o, i, projectIds))
  const vObjs = items(raw.versions, '판')
  ids('판', vObjs, 'id')
  const versions = vObjs.map((o, i) => readVersion(o, i, workIds))
  const byId = new Map(versions.map((v) => [v.id, v]))
  versions.forEach((v, i) => {
    if (v.parentId !== null && byId.get(v.parentId)?.workId !== v.workId) fail(`판 ${i + 1}번째: 부모 판이 같은 작업 안에 없음.`)
  })
  works.forEach((w, i) => {
    // 3D, 스튜디오, 아이콘 작업은 판 없이 장면이나 문서만 가져 currentId 가 빈 글이다
    const ok = w.currentId === '' ? w.bench === '3d' || w.bench === 'studio' || w.bench === 'icon' : byId.get(w.currentId)?.workId === w.id
    if (!ok) fail(`작업 ${i + 1}번째: 지금 판이 백업에 없음.`)
  })
  const sObjs = items(raw.scenes, '3D 장면')
  ids('3D 장면', sObjs, 'workId')
  const scenes = sObjs.map((o, i) => readScene(o, i, workIds))
  const mObjs = items(raw.models, '3D 파일')
  ids('3D 파일', mObjs, 'id')
  const models = mObjs.map((o, i) => readModel(o, i, projectIds))
  const dObjs = raw.version === 1 ? [] : items(raw.docs, '문서')
  ids('문서', dObjs, 'workId')
  const docs = dObjs.map((o, i) => readDoc(o, i, works, raw.version as number))
  return { format: BACKUP_FORMAT, version: raw.version as number, exportedAt: str(raw.exportedAt) ? (raw.exportedAt as string) : '', projects, works, versions, scenes, models, docs }
}
