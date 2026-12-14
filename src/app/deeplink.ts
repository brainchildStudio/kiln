import { normalizeUrl } from './urlImport'

/** 주소줄로 들어오는 시작 신호. 아래 두 가지 말고는 따르지 않는다 */
export type DeepLink = { kind: 'url'; url: string } | { kind: 'paste' }

/** `?url=<주소>` 는 그 주소 가져오기, `?start=paste` 는 붙여넣기 준비. 그 밖은 null */
export function parseDeepLink(search: string): DeepLink | null {
  const q = new URLSearchParams(search)
  const raw = q.get('url')
  if (raw !== null) {
    const url = normalizeUrl(raw)
    return url ? { kind: 'url', url } : null
  }
  return q.get('start') === 'paste' ? { kind: 'paste' } : null
}

/** 주소줄 신호 중 사용자가 한 번 확인해야 하는 것. 링크 하나로 서버가 남의 주소를 받아 오게 되는 url 만 해당 */
export const needsConfirm = (link: DeepLink): boolean => link.kind === 'url'

/** 프로젝트 첫 화면으로 넘기는 신호. 가져오기 시트를 어떻게 열지 */
export type DeepEntry = { kind: 'paste' } | { kind: 'image'; image: string } | { kind: 'url'; url: string; error: string } | { kind: 'figma'; url?: string } | { kind: 'design'; text: string }
