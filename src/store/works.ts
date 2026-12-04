// 작업과 판을 만드는 규칙. 검사 결과(Analysis)는 호출하는 쪽이 만들어 넘긴다.
import type { Analysis, Lang } from '../lint/analyze'
import { carryNumbers } from '../lint/numbering'
import { newId, save, type Source, type Version, type Work } from './db'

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

export async function createWork(o: { name: string; lang: Lang; code: string; analysis: Analysis; example?: boolean }): Promise<{ work: Work; version: Version }> {
  const now = Date.now()
  const work: Work = { id: newId(), name: o.name, lang: o.lang, currentId: '', example: !!o.example, createdAt: now, updatedAt: now }
  const version = versionFrom(work, o.analysis, { parentId: null, source: 'original', lang: o.lang, code: o.code })
  work.currentId = version.id
  await save(work, [version])
  return { work, version }
}

/** 지금 판에서 고친 새 판을 만든다. 번호는 부모 판과 같게 유지 */
export async function addVersion(work: Work, parent: Version, source: Source, code: string, analysis: Analysis): Promise<{ work: Work; version: Version }> {
  const version = versionFrom(work, analysis, { parentId: parent.id, source, lang: parent.lang, code, parentFindings: parent.violations })
  const next = { ...work, currentId: version.id, updatedAt: Date.now() }
  await save(next, [version])
  return { work: next, version }
}

export async function renameWork(work: Work, name: string): Promise<Work> {
  const next = { ...work, name, updatedAt: Date.now() }
  await save(next)
  return next
}

export async function setCurrent(work: Work, versionId: string): Promise<Work> {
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
  return '이름 없는 작업'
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
