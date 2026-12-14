// 점검 위반의 고칠 값 후보. 순수 계산만 둔다(화면은 Panels.tsx, 코드 반영은 workbench/editActions.ts).
// 엔진의 자동 고침은 한 값만 정해 주므로, 같은 위반에서 가까운 값 몇 개를 더 보여 주고 고르게 한다.
//   색      원래 헥스와 OKLab 거리(profile/compare.ts 의 계산)가 가까운 토큰 순. 거리가 엔진 한도를 넘으면 후보는 보이되 쓰지 못한다
//   글자 크기 엔진 메시지에 적힌 타입 단계 중 숫자가 가까운 순
//   간격    간격 단위의 배수 중 숫자가 가까운 순
// 코드를 고치는 꼴은 이 셋(색 헥스, px 숫자)만 다룬다. 다른 규칙은 후보가 없다.
import type { Finding } from '../lint/analyze'
import { dist, lab } from '../profile/compare'

export const MAX_CANDIDATES = 3
export const PICK_RULES = ['color/token-only', 'type/scale', 'space/scale'] as const

export interface PaletteTok {
  token: string
  hex: string
  lab: number[]
}

export interface Cand {
  /** 원래 값 자리에 들어갈 글자(예: var(--surface-sunken), 16px) */
  text: string
  /** 사람이 읽는 값(토큰 이름 또는 숫자) */
  label: string
  /** 색이면 견본 헥스 */
  swatch?: string
  /** 정렬 기준: 색은 OKLab 거리, 숫자는 값 차이 */
  dist: number
  /** 코드에 적용할 수 있는가. 색이 엔진 한도(maxDist)보다 멀면 false */
  ok: boolean
}

export interface PickCtx {
  /** 밝은 모드의 헥스 토큰 */
  palette: PaletteTok[]
  maxDist: number
}

const HEX = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i
const NUM = /^(\d+(?:\.\d+)?)(px)?$/

const full = (hex: string) => (hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex)

export const isPickRule = (id: string) => (PICK_RULES as readonly string[]).includes(id)

export function candidatesOf(f: Finding, ctx: PickCtx): Cand[] {
  const s = f.snippet.trim()
  if (f.ruleId === 'color/token-only' && HEX.test(s)) {
    const me = lab(full(s))
    const seen = new Set<string>()
    return ctx.palette
      .map((p) => ({ p, d: dist(me, p.lab) }))
      .sort((a, b) => a.d - b.d)
      .filter(({ p }) => !seen.has(p.token) && !!seen.add(p.token))
      .slice(0, MAX_CANDIDATES)
      .map(({ p, d }) => ({ text: `var(--${p.token})`, label: `--${p.token}`, swatch: p.hex, dist: Math.round(d * 1000) / 1000, ok: d <= ctx.maxDist }))
  }
  const m = NUM.exec(s)
  if (!m) return []
  const n = Number(m[1])
  const num = (v: number): Cand => ({ text: s.replace(/[\d.]+/, String(v)), label: `${v}px`, dist: Math.abs(v - n), ok: true })
  if (f.ruleId === 'type/scale') {
    const steps = [...f.message.matchAll(/\d+/g)].map((x) => Number(x[0]))
    // 메시지는 「글자 크기 13px 는 타입 단계(12, 14, ...)에 없어요」 꼴이라 첫 숫자(13)는 값, 나머지가 단계
    return [...new Set(steps.slice(1))]
      .filter((v) => v !== n)
      .sort((a, b) => Math.abs(a - n) - Math.abs(b - n) || b - a)
      .slice(0, MAX_CANDIDATES)
      .map(num)
  }
  if (f.ruleId === 'space/scale') {
    const step = Number(/(\d+)의 배수/.exec(f.message)?.[1])
    if (!step) return []
    const base = Math.round(n / step)
    const out: number[] = []
    for (let k = 0; k <= 4; k++) for (const v of [(base + k) * step, (base - k) * step]) if (v > 0 && v !== n && !out.includes(v)) out.push(v)
    return out.sort((a, b) => Math.abs(a - n) - Math.abs(b - n) || b - a).slice(0, MAX_CANDIDATES).map(num)
  }
  return []
}

const lineStarts = (code: string) => {
  const s = [0]
  for (let i = 0; i < code.length; i++) if (code[i] === '\n') s.push(i + 1)
  return s
}

/** 위반 값의 코드 속 자리. 코드가 달라져 값이 그 자리에 없으면 null */
export function spanOf(code: string, f: Finding): { start: number; end: number } | null {
  const start = (lineStarts(code)[f.line - 1] ?? -1) + f.col - 1
  if (start < 0 || !f.snippet) return null
  const end = start + f.snippet.length
  return code.slice(start, end) === f.snippet ? { start, end } : null
}

/** 겹치지 않는 자리들을 뒤에서부터 바꿔 새 코드를 만든다 */
export function applyEdits(code: string, edits: { start: number; end: number; text: string }[]): string {
  let out = code
  let floor = Infinity
  for (const e of [...edits].sort((a, b) => b.start - a.start)) {
    if (e.end > floor) continue
    out = out.slice(0, e.start) + e.text + out.slice(e.end)
    floor = e.start
  }
  return out
}

/** 같은 값 모두: 같은 규칙에서 같은 원래 값을 쓰는 열린 위반 */
export const sameValueOf = (open: Finding[], f: Finding) => open.filter((x) => x.ruleId === f.ruleId && x.snippet === f.snippet)

/** 이 위반 하나(all 이면 같은 값 전부)를 text 로 바꾼 코드. 자리를 못 찾으면 null */
export function fixedCode(code: string, open: Finding[], f: Finding, text: string, all: boolean): { code: string; count: number } | null {
  const spans = (all ? sameValueOf(open, f) : [f]).map((x) => spanOf(code, x)).filter((x): x is { start: number; end: number } => !!x)
  if (!spans.length) return null
  return { code: applyEdits(code, spans.map((s) => ({ ...s, text }))), count: spans.length }
}

export interface TryEdit {
  el: number
  /** CSS 속성 이름(kebab) */
  prop: string
  value: string
}

const kebab = (p: string) => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

/**
 * 미리보기에 잠깐 덮을 CSS. 값이 적힌 줄에서 속성 이름과 값 전체를 찾는다(예: color: "#9d9d9d", border: "1px solid #121212", fontSize: 13).
 * 찾지 못하면 null(후보는 보이되 미리보기는 없음)
 */
export function previewOf(code: string, f: Finding, text: string): TryEdit | null {
  const span = spanOf(code, f)
  if (!span || f.el === null) return null
  const ls = code.lastIndexOf('\n', span.start - 1) + 1
  const le = code.indexOf('\n', span.end)
  const before = code.slice(ls, span.start)
  const m = /([A-Za-z][\w-]*)\s*:\s*(["'`]?)([^"'`:{},;]*)$/.exec(before)
  if (!m) return null
  const rest = code.slice(span.end, le < 0 ? code.length : le)
  const quoted = m[2] !== ''
  const tail = quoted ? /^[^"'`]*/.exec(rest)![0] : /^[^,;}"'`\n]*/.exec(rest)![0]
  const bare = !quoted && m[3] === '' && /^\d/.test(text)
  const value = `${m[3]}${bare && !/px$/.test(text) ? `${text}px` : text}${tail}`.trim()
  return { el: f.el, prop: kebab(m[1]), value }
}
