// 작업과 판을 만드는 규칙. 검사 결과(Analysis)는 호출하는 쪽이 만들어 넘긴다.
import type { Analysis, Lang } from '../lint/analyze'
import { t } from '../i18n'
import { carryNumbers } from '../lint/numbering'
import type { StyleSamples } from '../profile/read'
import { listVersions, newId, save, type Bench, type ExceptionRec, type LaneMeta, type Source, type Version, type Work } from './db'
import { carryExceptions, scoreWith } from './exceptions'

/** AI 레인이 만든 판의 출처 */
export const SOURCE_OF = { anthropic: 'lane:claude', openai: 'lane:gpt' } as const

export function versionFrom(work: Pick<Work, 'id'>, a: Analysis, o: { parentId: string | null; source: Source; lang: Lang; code: string; parentFindings?: Analysis['findings'] }): Version {
  return {
    id: newId(),
    workId: work.id,
    parentId: o.parentId,
    source: o.source,
    lang: o.lang,
    code: o.code,
    violations: o.parentFindings ? carryNumbers(o.parentFindings, a.findings) : a.findings,
    score: a.score,
    exceptions: [],
    createdAt: Date.now(),
  }
}

export async function createWork(o: { projectId: string; bench?: Bench; name: string; lang: Lang; code: string; analysis: Analysis; example?: boolean; sourceUrl?: string; samples?: StyleSamples }): Promise<{ work: Work; version: Version }> {
  const now = Date.now()
  const work: Work = { id: newId(), projectId: o.projectId, bench: o.bench ?? 'screen', name: o.name, lang: o.lang, currentId: '', example: !!o.example, ...(o.sourceUrl ? { sourceUrl: o.sourceUrl } : {}), createdAt: now, updatedAt: now }
  const version = { ...versionFrom(work, o.analysis, { parentId: null, source: 'original', lang: o.lang, code: o.code }), ...(o.samples ? { samples: o.samples } : {}) }
  work.currentId = version.id
  await save(work, [version])
  return { work, version }
}

/** 지금 판에서 고친 새 판을 만든다. 번호는 부모 판과 같게 유지 */
export async function addVersion(work: Work, parent: Version, source: Source, code: string, analysis: Analysis, meta?: LaneMeta, samples?: StyleSamples): Promise<{ work: Work; version: Version }> {
  const made = versionFrom(work, analysis, { parentId: parent.id, source, lang: parent.lang, code, parentFindings: parent.violations })
  const exceptions = carryExceptions(parent, made.violations)
  const version = { ...made, exceptions, score: scoreWith({ violations: made.violations, exceptions }), ...(meta ? { meta } : {}), ...(samples ? { samples } : {}) }
  const next = { ...work, currentId: version.id, updatedAt: Date.now() }
  await save(next, [version])
  return { work: next, version }
}

export async function renameWork(work: Work, name: string): Promise<Work> {
  const next = { ...work, name, updatedAt: Date.now() }
  await save(next)
  return next
}

/** 지금 판을 바꾼다. 이 작업에 없는 판 번호면(이미 지운 판 등) 바꾸지 않고 그대로 돌려준다 */
export async function setCurrent(work: Work, versionId: string): Promise<Work> {
  if (versionId !== work.currentId && !(await listVersions(work.id)).some((v) => v.id === versionId)) return work
  const next = { ...work, currentId: versionId }
  await save(next)
  return next
}

/** 이름이 비었으면 첫 제목에서 정한다 */
export function guessName(lang: Lang, code: string): string {
  const html = code.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ?? code.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  if (html) {
    const t = html[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
    if (t) return t.slice(0, 40)
  }
  if (lang === 'react') {
    const h = code.match(/<h[1-3][^>]*>\s*([^<{]+?)\s*<\/h[1-3]>/)
    if (h) return h[1].slice(0, 40)
    const fn = code.match(/export\s+(?:default\s+)?function\s+([A-Z]\w*)/)
    if (fn) return fn[1].replace(/([a-z])([A-Z])/g, '$1 $2')
  }
  return t('im.untitled')
}

/** 붙여 넣은 코드가 HTML 인지 React 인지 */
export function detectLang(code: string): Lang | null {
  const t = code.trim()
  if (!t) return null
  if (/^<!doctype html|^<html[\s>]/i.test(t)) return 'html'
  if (/\b(import|export)\b/.test(t) || /\bclassName=/.test(t) || /\breturn\s*\(?\s*</.test(t) || /=>\s*\(?\s*</.test(t)) return 'react'
  if (/^<[a-z][\s\S]*>$/i.test(t)) return 'html'
  return 'react'
}

/** 판의 예외 목록을 바꾼다(점수는 예외를 빼고 다시 센다). 구운 판은 고칠 수 없다 */
export async function setExceptions(work: Work, version: Version, exceptions: ExceptionRec[]): Promise<{ work: Work; version: Version }> {
  if (version.source === 'fired') throw new Error(t('wks.fixedEdit'))
  const next = { ...version, exceptions, score: scoreWith({ violations: version.violations, exceptions }) }
  const w = { ...work, updatedAt: Date.now() }
  await save(w, [next])
  return { work: w, version: next }
}

/** 굽기: 지금 판을 그대로 복사한 「구운 판」을 만들고 지금 판으로 삼는다 */
export async function fireVersion(work: Work, parent: Version): Promise<{ work: Work; version: Version }> {
  if (parent.source === 'fired') throw new Error(t('wks.already'))
  const version: Version = { ...parent, id: newId(), parentId: parent.id, source: 'fired', createdAt: Date.now() }
  const next = { ...work, currentId: version.id, updatedAt: Date.now() }
  await save(next, [version])
  return { work: next, version }
}

/** 구운 판에서 새 판: 같은 코드로 「직접 고침」 판을 하나 더 만든다 */
export async function forkVersion(work: Work, from: Version): Promise<{ work: Work; version: Version }> {
  const version: Version = { ...from, id: newId(), parentId: from.id, source: 'manual', createdAt: Date.now() }
  const next = { ...work, currentId: version.id, updatedAt: Date.now() }
  await save(next, [version])
  return { work: next, version }
}

/** 작업의 첫 판. 가져온 작업은 원본, 일로 만든 작업은 맨 처음 만든 판(부모 없는 판). 「원본과 비교」의 기준이다 */
export const originOf = (versions: Version[]): Version | undefined =>
  versions.find((v) => v.source === 'original') ?? versions.filter((v) => v.parentId === null).sort((a, b) => a.createdAt - b.createdAt)[0]

/** 주소에서 받아 온 가장 최근 판(원본 또는 다시 가져온 판). 다시 확인은 이것과 견주고 그 아래에 붙인다 */
export const latestFetchOf = (versions: Version[]): Version | undefined =>
  versions.filter((v) => v.source === 'original' || v.source === 'site').sort((a, b) => b.createdAt - a.createdAt)[0] ?? originOf(versions)

/** 지울 수 없는 판: 첫 판(원본 포함)과 구운 판 */
export const isProtected = (v: Version, versions: Version[]) => v.source === 'original' || v.source === 'fired' || originOf(versions)?.id === v.id

/** 판 삭제. 원본과 구운 판은 지우지 않는다. 자식 판은 부모에 이어 붙이고, 지금 판이었으면 부모가 지금 판이 된다 */
export async function removeVersion(work: Work, versions: Version[], id: string): Promise<{ work: Work; versions: Version[] }> {
  const v = versions.find((x) => x.id === id)
  if (!v) return { work, versions }
  if (isProtected(v, versions) || versions.length <= 1) throw new Error(t('wks.protected'))
  const moved = versions.filter((x) => x.parentId === id).map((x) => ({ ...x, parentId: v.parentId }))
  const next = { ...work, currentId: work.currentId === id ? (v.parentId ?? originOf(versions)?.id ?? versions.find((x) => x.id !== id)!.id) : work.currentId, updatedAt: Date.now() }
  if (next.baselineId === id) delete next.baselineId
  await save(next, moved, [id])
  const rest = versions.filter((x) => x.id !== id).map((x) => moved.find((m) => m.id === x.id) ?? x)
  return { work: next, versions: rest }
}

/** 측정값이 없는 판에 측정값을 저장한다. 이미 있으면 그대로 둔다 */
export async function saveSamples(work: Work, version: Version, samples: StyleSamples): Promise<Version> {
  if (version.samples) return version
  const next = { ...version, samples }
  await save(work, [next])
  return next
}

/** 기준선 판을 정한다. null 이면 푸는 것. 이 작업에 없는 판 번호는 무시 */
export async function setBaseline(work: Work, versionId: string | null): Promise<Work> {
  if (versionId !== null && !(await listVersions(work.id)).some((v) => v.id === versionId)) return work
  const next = { ...work }
  if (versionId === null) delete next.baselineId
  else next.baselineId = versionId
  await save(next)
  return next
}
