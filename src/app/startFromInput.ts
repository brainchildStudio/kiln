import { t } from '../i18n'
import { removeProject } from '../store/db'
import { createProject } from '../store/projects'
import { guessName } from '../store/works'
import type { DeepEntry } from './deeplink'
import { importInto } from './example'
import { importFromUrl } from './urlImport'
import { parseFigmaUrl } from '../figma/rest'
import { readDesignMd } from '../profile/designMd'

/** 입력 하나로 시작하는 길. 홈의 붙여넣기 상자와 주소줄 시작(deeplink)이 같이 쓴다 */
export type StartInput =
  | { kind: 'code'; lang: 'react' | 'html'; code: string; name?: string }
  | { kind: 'url'; url: string }
  | { kind: 'image'; image: string; name?: string }
  | { kind: 'paste' }
  | { kind: 'style' }
  /** DESIGN.md 글. 프로젝트를 만들고 읽은 스타일 카드를 띄운다 */
  | { kind: 'design'; text: string }

/** 시작한 뒤 갈 곳. entry 는 프로젝트 첫 화면이 가져오기 시트를 어떻게 열지 */
export interface StartRoute {
  to: string
  entry?: DeepEntry
  /** 주소를 받지 못함. 프로젝트를 만들지 않았고, 부른 쪽이 입력칸 아래에 알린다 */
  error?: string
}

const stripExt = (s: string) => s.replace(/\.[^.]+$/, '')

/** 프로젝트 이름: 주소는 호스트, 파일은 파일 이름, 그 밖은 비움(만들 때 「이름 없는 프로젝트」) */
export function projectNameFor(i: StartInput): string {
  if (i.kind === 'url') {
    if (parseFigmaUrl(i.url)) return 'Figma'
    try {
      return new URL(i.url).hostname
    } catch {
      return ''
    }
  }
  if (i.kind === 'design') return readDesignMd(i.text)?.name.replace(/[-_ ]?design[-_ ]?analysis$/i, '').trim() ?? ''
  if ((i.kind === 'code' || i.kind === 'image') && i.name) return stripExt(i.name).trim()
  return ''
}

/** 가져오기를 마친 뒤 갈 곳을 정한다. 프로젝트 만들기와 가져오기는 하지 않는다 */
export function routeFor(i: StartInput, projectId: string, result?: { workId?: string; urlError?: string }): StartRoute {
  const home = `/p/${projectId}`
  switch (i.kind) {
    case 'style':
      return { to: `${home}/style` }
    case 'design':
      return { to: home, entry: { kind: 'design', text: i.text } }
    case 'paste':
      return { to: home, entry: { kind: 'paste' } }
    case 'image':
      return { to: home, entry: { kind: 'image', image: i.image } }
    case 'url':
      // Figma 주소는 토큰이 필요해 Figma 가져오기 시트로 넘긴다
      if (parseFigmaUrl(i.url)) return { to: home, entry: { kind: 'figma', url: i.url } }
      return result?.workId ? { to: `/w/${result.workId}` } : { to: home, entry: { kind: 'url', url: i.url, error: result?.urlError ?? '' } }
    case 'code':
      return { to: `/w/${result?.workId}` }
  }
}

/** 방금 만든 프로젝트에 가져오기를 하다 실패하면 그 프로젝트를 지우고(시안 없는 프로젝트를 남기지 않음) 오류를 그대로 던진다. startExample 과 같은 방식 */
async function importOrRemove<T>(projectId: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (e) {
    await removeProject(projectId).catch(() => {})
    throw e
  }
}

/** 입력을 가져와 갈 곳을 돌려준다. 주소는 먼저 받아 보고 성공했을 때만 프로젝트를 만든다(실패하면 error 만 돌려줌). 코드와 주소는 결과 화면으로, 그림은 가져오기 시트로 간다 */
export async function startFromInput(i: StartInput): Promise<StartRoute> {
  if (i.kind === 'url' && !parseFigmaUrl(i.url)) {
    const r = await importFromUrl(i.url)
    if (!r.ok) return { to: '/', error: r.error }
    const p = await createProject(projectNameFor(i))
    const w = await importOrRemove(p.id, () => importInto(p.id, r.input))
    return routeFor(i, p.id, { workId: w.id })
  }
  const p = await createProject(projectNameFor(i))
  if (i.kind === 'code') {
    const w = await importOrRemove(p.id, () => importInto(p.id, { lang: i.lang, code: i.code, name: i.name ? stripExt(i.name) : guessName(i.lang, i.code) || t('im.untitled') }))
    return routeFor(i, p.id, { workId: w.id })
  }
  return routeFor(i, p.id)
}
