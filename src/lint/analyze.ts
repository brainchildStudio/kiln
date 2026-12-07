// 검사 한 번의 결과를 화면이 쓰기 좋은 모양으로 만든다. 파서는 host 에 꽂혀 있어야 한다
// (브라우저는 worker 가 browser.ts 로, Node 테스트는 oxc-parser 네이티브로 꽂는다).
import { DEFAULT_CONFIG, designScore, fixSource, lintSource, type LintConfig, type Violation } from './vendor/tools/ds-lint/core.ts'
import { parseSource } from './vendor/tools/ds-lint/host.ts'
import { isAllowedImport } from '../preview/allow'

export type Lang = 'react' | 'html'

export interface Finding {
  /** 판 안에서 위반을 가리키는 번호(핀 번호). 같은 판에서 1부터 */
  n: number
  ruleId: string
  severity: 'error' | 'warn'
  message: string
  how: string
  line: number
  col: number
  snippet: string
  /** 안전한 자동 고침이 있는가 */
  fixable: boolean
  /** 미리보기 요소 번호(data-kiln-el). 요소를 못 찾으면 null */
  el: number | null
}

export interface Analysis {
  findings: Finding[]
  errors: number
  warnings: number
  score: number
  /** 미리보기용: 요소마다 data-kiln-el 을 심은 코드 */
  instrumented: string
  /** 허용 목록(src/preview/allow.ts) 밖의 import. 미리보기 오류 상태가 된다. import type 은 지워지므로 세지 않는다 */
  badImports: { source: string; line: number }[]
  /** 코드를 읽지 못했을 때 */
  parseError?: { message: string; line: number }
}

export const fileOf = (lang: Lang) => (lang === 'react' ? 'work.tsx' : 'work.html')

interface El {
  start: number
  end: number
  insertAt: number
}

const lineStarts = (text: string) => {
  const s = [0]
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') s.push(i + 1)
  return s
}
const offsetOf = (starts: number[], line: number, col: number) => (starts[line - 1] ?? 0) + col - 1
const lineOf = (starts: number[], off: number) => {
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid] <= off) lo = mid
    else hi = mid - 1
  }
  return lo + 1
}

type N = any // oxc 의 ESTree 노드

function jsxElements(program: N): El[] {
  const out: El[] = []
  const walk = (n: N) => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) {
      for (const c of n) walk(c)
      return
    }
    if (n.type === 'JSXElement') {
      const nm = n.openingElement?.name
      if (nm?.type === 'JSXIdentifier' && /^[a-z]/.test(nm.name)) out.push({ start: n.start, end: n.end, insertAt: nm.end })
    }
    for (const k in n) if (k !== 'parent') walk(n[k])
  }
  walk(program)
  return out
}

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const SKIP = new Set(['html', 'head', 'meta', 'link', 'title', 'script', 'style', 'base'])

function htmlElements(text: string): El[] {
  const blank = (s: string) => s.replace(/[^\n]/g, ' ')
  const masked = text
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi, (all, name: string, attrs: string, body: string) => all.slice(0, 2 + name.length + attrs.length) + blank(body) + all.slice(2 + name.length + attrs.length + body.length))
  const all: (El & { name: string })[] = []
  const stack: number[] = []
  for (const m of masked.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g)) {
    const name = m[2].toLowerCase()
    if (m[1]) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (all[stack[i]].name === name) {
          all[stack[i]].end = m.index! + m[0].length
          stack.length = i
          break
        }
      }
    } else {
      all.push({ name, start: m.index!, end: text.length, insertAt: m.index! + 1 + m[2].length })
      if (!VOID.has(name) && !m[4]) stack.push(all.length - 1)
    }
  }
  // 번호는 문서에 나온 모든 태그 순서. SKIP 태그는 목표로 쓰지 않지만 번호는 차지한다
  return all.map((e, i) => (SKIP.has(e.name) ? { start: -1, end: -1, insertAt: -1 - i } : e))
}

const deepest = (els: El[], off: number) => {
  let hit: number | null = null
  els.forEach((e, i) => {
    if (e.start >= 0 && e.start <= off && off < e.end) hit = i
  })
  return hit
}

// 앞에서부터 조각을 모아 한 번에 잇는다(뒤에서 잘라 붙이면 표시마다 글 전체를 다시 만들어 큰 HTML 에서 수 초)
function instrument(code: string, els: El[]): string {
  const marks = els.map((e, id) => ({ at: e.insertAt, id })).filter((m) => m.at >= 0).sort((a, b) => a.at - b.at || a.id - b.id)
  const parts: string[] = []
  let prev = 0
  for (const m of marks) {
    parts.push(code.slice(prev, m.at), ` data-kiln-el="${m.id}"`)
    prev = m.at
  }
  parts.push(code.slice(prev))
  return parts.join('')
}

const toFinding = (v: Violation, n: number, el: number | null): Finding => ({
  n,
  ruleId: v.ruleId,
  severity: v.severity,
  message: v.message,
  how: v.how,
  line: v.line,
  col: v.col,
  snippet: v.snippet ?? '',
  fixable: !!v.fix,
  el,
})

/** cfg 는 스타일 기준에서 만든 검사 설정. 없으면 앱의 기본 검사 */
export function analyze(lang: Lang, code: string, cfg: LintConfig = DEFAULT_CONFIG): Analysis {
  const file = fileOf(lang)
  const vs = lintSource(file, code, cfg).filter((v) => !v.suppressed)
  const starts = lineStarts(code)
  let els: El[] = []
  const badImports: Analysis['badImports'] = []
  let parseError: Analysis['parseError']
  if (lang === 'react') {
    const res = parseSource(file, code, 'tsx') as { program: N; errors?: { message: string; labels?: { start: number }[] }[] }
    const err = res.errors?.[0]
    if (err) parseError = { message: err.message, line: lineOf(starts, err.labels?.[0]?.start ?? 0) }
    else {
      els = jsxElements(res.program)
      for (const st of res.program.body as N[]) {
        const src = st.source?.value
        if (typeof src === 'string' && st.importKind !== 'type' && st.exportKind !== 'type' && !isAllowedImport(src)) badImports.push({ source: src, line: lineOf(starts, st.start) })
      }
    }
  } else els = htmlElements(code)

  const findings = vs.map((v, i) => toFinding(v, i + 1, deepest(els, offsetOf(starts, v.line, v.col))))
  const errors = findings.filter((f) => f.severity === 'error').length
  const warnings = findings.length - errors
  return { findings, errors, warnings, score: designScore(errors, warnings), instrumented: parseError ? code : instrument(code, els), badImports, parseError }
}

export interface FixResult {
  text: string
  /** 줄어든 위반 수(고치기 전 - 고친 뒤 남은 것) */
  fixed: number
  remaining: number
}

export function autofix(lang: Lang, code: string, cfg: LintConfig = DEFAULT_CONFIG): FixResult {
  const file = fileOf(lang)
  const before = lintSource(file, code, cfg).filter((v) => !v.suppressed).length
  const r = fixSource(file, code, cfg)
  const remaining = r.remaining.filter((v) => !v.suppressed).length
  return { text: r.text, fixed: before - remaining, remaining }
}
