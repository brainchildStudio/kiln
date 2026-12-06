// 판 코드를 샌드박스 iframe 에 넣을 문서(srcdoc)로 만든다.
// React: sucrase 로 TSX 를 JS 로 바꿔 번들한 React 로 렌더, Tailwind 는 번들한 브라우저 빌드. HTML 은 그대로 두고 핀 보고 코드만 붙인다.
import { t } from '../i18n'
import type { Analysis, Lang } from '../lint/analyze'
import { ALLOWED_TEXT } from './allow'
import { fetchLucide, lucideScript, type LucideData } from './lucide'
import defaultTokens from '../lint/vendor/default-tokens.css?raw'

export type Built = { ok: true; srcdoc: string } | { ok: false; message: string; line?: number }

const BASE_CSS = `*,*::before,*::after{box-sizing:border-box}body{margin:0;font-family:'Pretendard Variable',Pretendard,-apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif}`

// shadcn/ui 의 색 이름(bg-primary, text-muted-foreground ...)을 킬른 토큰에 잇고, dark: 변형이 미리보기의 어두운 모드를 따르게 한다.
// 토큰 CSS 가 갈아 끼워져도 var() 로 이어져 있어 따라 움직인다
const TW_THEME = `@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *, .dark, .dark *));
@theme inline{--color-background:var(--surface-canvas);--color-foreground:var(--text-default);--color-card:var(--surface-raised);--color-card-foreground:var(--text-default);--color-popover:var(--surface-raised);--color-popover-foreground:var(--text-default);--color-primary:var(--accent-default);--color-primary-foreground:var(--accent-on);--color-secondary:var(--surface-sunken);--color-secondary-foreground:var(--text-default);--color-muted:var(--surface-sunken);--color-muted-foreground:var(--text-muted);--color-accent:var(--accent-soft);--color-accent-foreground:var(--accent-text);--color-destructive:var(--status-negative);--color-border:var(--line-default);--color-input:var(--line-default);--color-ring:var(--focus-ring);--radius-sm:var(--radius-2);--radius-md:var(--radius-3);--radius-lg:var(--radius-4);--radius-xl:var(--radius-4)}`

// <script> 안에 JSON 을 넣을 때 </script> 가 문서를 닫지 않게 < 를 이스케이프한다
const safeJson = (s: string) => JSON.stringify(s).replace(/</g, '\\u003c').replace(new RegExp('\\u2028', 'g'), '\\u2028').replace(new RegExp('\\u2029', 'g'), '\\u2029')

const runtimeTag = (origin: string) => `<script src="${origin}/preview/runtime.js"></script>`

/** tokensCss: 프로젝트 스타일 기준의 토큰 CSS(React 판의 미리보기에 들어간다). 없으면 앱 기본 묶음 */
export async function buildPreview(lang: Lang, a: Analysis, origin = window.location.origin, tokensCss = defaultTokens, loadIcons: (origin: string) => Promise<LucideData | null> = fetchLucide): Promise<Built> {
  if (lang === 'html') {
    const html = a.instrumented
    const tag = runtimeTag(origin)
    return { ok: true, srcdoc: /<\/body>/i.test(html) ? html.replace(/<\/body>/i, () => `${tag}</body>`) : html + tag }
  }
  if (a.parseError) return { ok: false, message: t('pv.parse', { why: a.parseError.message }), line: a.parseError.line }
  if (a.badImports.length) {
    const b = a.badImports[0]
    return { ok: false, message: t('pv.import', { name: b.source, allowed: ALLOWED_TEXT }), line: b.line }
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
  const icons = await lucideScript(a.instrumented, origin, loadIcons)
  const srcdoc = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style id="kiln-tokens">${tokensCss}</style><style>${BASE_CSS}</style><script src="${origin}/preview/tailwind.js"></script><style type="text/tailwindcss">${TW_THEME}</style></head><body><div id="root"></div><script>window.__KILN_JS=${safeJson(js)}</script>${icons}${runtimeTag(origin)}</body></html>`
  return { ok: true, srcdoc }
}
