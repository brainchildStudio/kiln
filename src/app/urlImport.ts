import { t, type Key } from '../i18n'

const URL_ERRORS = ['bad-url', 'blocked', 'timeout', 'too-big', 'not-html', 'too-many-redirects', 'http-error', 'fetch-failed']

/** 주소 길이 상한 */
export const URL_MAX = 2048

/** http 또는 https 주소만 통과시킨다. 스킴이 없으면 https 를 붙이고, 아니면 null */
export function normalizeUrl(raw: string): string | null {
  const s = raw.trim()
  if (!s || s.length > URL_MAX) return null
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`)
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname ? u.href : null
  } catch {
    return null
  }
}

export type UrlImportResult = { ok: true; input: { name: string; lang: 'html'; code: string; sourceUrl: string } } | { ok: false; error: string }

/** 주소의 페이지를 서버가 대신 받아 와 HTML 작업 입력으로 만든다. 이름은 직접 쓴 것, 페이지 제목, 주소의 호스트 순. 실패는 안내 문구로 돌려준다 */
export async function importFromUrl(raw: string, name = ''): Promise<UrlImportResult> {
  const url = normalizeUrl(raw)
  if (!url) return { ok: false, error: t('im.urlErr.bad-url') }
  try {
    const res = await fetch(`/api/page?url=${encodeURIComponent(url)}`)
    const j = (await res.json().catch(() => null)) as { html?: string; finalUrl?: string; title?: string; error?: string } | null
    if (!res.ok || !j?.html) return { ok: false, error: t(`im.urlErr.${j?.error && URL_ERRORS.includes(j.error) ? j.error : 'fetch-failed'}` as Key) }
    const host = new URL(j.finalUrl ?? url).hostname
    return { ok: true, input: { lang: 'html', code: j.html, sourceUrl: url, name: name.trim() || j.title || host } }
  } catch {
    return { ok: false, error: t('im.urlErr.network') }
  }
}
