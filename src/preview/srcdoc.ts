// 판 코드를 샌드박스 iframe 에 넣을 문서(srcdoc)로 만든다.
// React: sucrase 로 TSX 를 JS 로 바꿔 번들한 React 로 렌더, Tailwind 는 번들한 브라우저 빌드. HTML 은 그대로 두고 핀 보고 코드만 붙인다.
import { t } from '../i18n'
import type { Analysis, Lang } from '../lint/analyze'
import defaultTokens from '../lint/vendor/default-tokens.css?raw'

export type Built = { ok: true; srcdoc: string } | { ok: false; message: string; line?: number }

const BASE_CSS = `*,*::before,*::after{box-sizing:border-box}body{margin:0;font-family:'Pretendard Variable',Pretendard,-apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif}`

// <script> 안에 JSON 을 넣을 때 </script> 가 문서를 닫지 않게 < 를 이스케이프한다
const safeJson = (s: string) => JSON.stringify(s).replace(/</g, '\\u003c').replace(new RegExp('\\u2028', 'g'), '\\u2028').replace(new RegExp('\\u2029', 'g'), '\\u2029')

const runtimeTag = (origin: string) => `<script src="${origin}/preview/runtime.js"></script>`

/** tokensCss: 프로젝트 스타일 기준의 토큰 CSS(React 판의 미리보기에 들어간다). 없으면 앱 기본 묶음 */
export async function buildPreview(lang: Lang, a: Analysis, origin = window.location.origin, tokensCss = defaultTokens): Promise<Built> {
  if (lang === 'html') {
    const html = a.instrumented
    const tag = runtimeTag(origin)
    return { ok: true, srcdoc: /<\/body>/i.test(html) ? html.replace(/<\/body>/i, () => `${tag}</body>`) : html + tag }
  }
  if (a.parseError) return { ok: false, message: t('pv.parse', { why: a.parseError.message }), line: a.parseError.line }
  if (a.badImports.length) {
    const b = a.badImports[0]
    return { ok: false, message: t('pv.import', { name: b.source }), line: b.line }
  }
  let js: string
  try {
    const { transform } = await import('sucrase')
    js = transform(a.instrumented, { transforms: ['typescript', 'jsx', 'imports'], jsxRuntime: 'automatic', production: true, filePath: 'work.tsx' }).code
  } catch (err) {
    const m = String((err as Error).message)
    const line = Number(/\((\d+):\d+\)/.exec(m)?.[1]) || undefined
    return { ok: false, message: t('pv.parse', { why: m.replace(/\s*\(\d+:\d+\)$/, '') }), line }
  }
  const srcdoc = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style id="kiln-tokens">${tokensCss}</style><style>${BASE_CSS}</style><script src="${origin}/preview/tailwind.js"></script></head><body><div id="root"></div><script>window.__KILN_JS=${safeJson(js)}</script>${runtimeTag(origin)}</body></html>`
  return { ok: true, srcdoc }
}
