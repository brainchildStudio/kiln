// 받은 HTML 이 자바스크립트로만 그리는 페이지의 뼈대인지 판정한다. 서버(page.ts)와 화면(Cmp)이 같은 규칙을 쓴다. 순수 함수만 둔다.
// 서버가 script 를 걷어 낸 뒤라 본문은 비고, 빈 마운트 지점(#root, #app, #__next 등)만 남는다.

/** 본문 글자가 이보다 적으면 뼈대로 본다 */
export const SPA_MAX_TEXT = 80
const MOUNT = /<(div|main|section)\b[^>]*\bid\s*=\s*["']?(?:root|app|__next|__nuxt|___gatsby|svelte|q-app)["']?[^>]*>\s*<\/\1\s*>/i

export function looksClientRendered(html: string): boolean {
  const body = /<body\b[\s\S]*$/i.exec(html)?.[0] ?? html
  if (!MOUNT.test(body)) return false
  const text = body
    .replace(/<(style|script|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|\s+/g, ' ')
    .trim()
  return text.length <= SPA_MAX_TEXT
}
