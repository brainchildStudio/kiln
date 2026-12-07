// DESIGN.md(머리말에 YAML 토큰을 둔 꼴, Google Stitch 형식)를 스타일 측정값으로 바꾼다.
// 머리말의 colors, typography, rounded, spacing 을 읽고, components 가 토큰을 가리키는 횟수를 비중으로 더한다
// (많이 쓰는 값이 기준이 되도록). YAML 묶음을 들이지 않고, 이 꼴에 필요한 만큼만 읽는다.
import { readStyle, type StyleRead, type StyleSamples } from './read'
import { DIAL_RANGE } from './style'

type Tree = Record<string, Record<string, string | Record<string, string>>>

/** 머리말(--- 사이) 글. 없으면 null */
function frontmatter(text: string): string | null {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(text)
  return m ? m[1] : null
}

const unquote = (v: string) => v.trim().replace(/^(['"])(.*)\1$/, '$2')

/** 들여쓰기 세 단계(0, 2, 4칸)까지의 지도만 읽는다. 목록과 여러 줄 값은 건너뛴다 */
function parse(fm: string): Tree {
  const out: Tree = {}
  let top = ''
  let mid = ''
  for (const raw of fm.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue
    const m = /^( *)([^:#]+?):(?:\s+(.*))?$/.exec(raw)
    if (!m) continue
    const depth = m[1].length
    const key = m[2].trim()
    const val = m[3] === undefined ? '' : unquote(m[3])
    if (depth === 0) {
      top = key
      mid = ''
      out[top] = {}
    } else if (depth <= 3 && top) {
      mid = key
      out[top][mid] = val === '' ? {} : val
    } else if (top && mid) {
      const cur = out[top][mid]
      if (typeof cur === 'object') cur[key] = val
    }
  }
  return out
}

/** 12px, 0.75rem, 1.5em, 14 을 px 로. 못 읽으면 NaN */
export function toPx(v: string): number {
  const m = /^(-?\d*\.?\d+)\s*(px|rem|em)?$/i.exec(v.trim())
  if (!m) return NaN
  const n = Number(m[1])
  return m[2] && m[2].toLowerCase() !== 'px' ? n * 16 : n
}

const hexRgb = (v: string): [number, number, number] | null => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim())
  if (!m) return null
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1]
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

/** 머리말이 없는 옛 꼴: 제목(##) 아래 문장 속 값. 색 제목이 있고 헥스 색이 셋 이상이면 DESIGN.md 로 본다 */
const SEC = { color: /colou?r|palette|색/i, font: /typograph|type|font|글자|서체/i, radius: /radius|shape|corner|border|모서리/i, space: /spacing|layout|grid|간격|여백/i }
function sections(text: string): { head: string; body: string }[] {
  const out: { head: string; body: string }[] = []
  for (const part of text.split(/^(?=#{2,3}\s)/m)) {
    const m = /^#{2,3}\s+(.+)\n([\s\S]*)$/.exec(part)
    if (m) out.push({ head: m[1], body: m[2] })
  }
  return out
}
const looksProse = (text: string) => sections(text).some((s) => SEC.color.test(s.head)) && (text.match(/#[0-9a-f]{6}\b/gi) ?? []).length >= 3

/** 머리말에 colors 와 typography 나 rounded 가 있거나, 옛 꼴(제목과 문장 속 값)이면 DESIGN.md 로 본다 */
export function isDesignMd(text: string): boolean {
  const fm = frontmatter(text)
  if (!fm) return looksProse(text)
  const t = parse(fm)
  return !!t.colors && !!(t.typography || t.rounded || t.spacing)
}

export interface DesignMdRead {
  /** yaml: 머리말 토큰, prose: 문장에서 추린 값(덜 믿음) */
  kind: 'yaml' | 'prose'
  name: string
  samples: StyleSamples
  /** 읽은 토큰 수 */
  counts: { colors: number; fonts: number; radii: number; spacing: number }
}

const KEY_COLOR = /primary|brand|accent|action|cta/i
const KEY_BODY = /^(body|text|paragraph|base|default)(-md|-base)?$/i

function readProse(text: string): DesignMdRead | null {
  if (!looksProse(text)) return null
  const samples: StyleSamples = { colors: [], radii: [], fonts: [], spacing: [] }
  const pxs = (line: string) => [...line.matchAll(/(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]))
  let radiusLines = 0
  for (const { head, body } of sections(text)) {
    for (const line of body.split('\n')) {
      if (SEC.color.test(head)) for (const m of line.matchAll(/#[0-9a-f]{6}\b/gi)) samples.colors.push({ rgb: hexRgb(m[0])!, weight: KEY_COLOR.test(line) ? 4 : 1 })
      if (SEC.font.test(head) && /size|크기|px/i.test(line)) for (const v of pxs(line)) if (v >= 8 && v <= 120) samples.fonts.push({ px: v, weight: /body|본문|base/i.test(line) ? 3 : 1 })
      if (/radius|모서리/i.test(line)) {
        radiusLines++
        for (const v of pxs(line)) samples.radii.push(v >= 500 ? 999 : v)
      }
      if (SEC.space.test(head) && !/radius|모서리/i.test(line)) for (const v of pxs(line)) if (v > 0 && v <= 64) samples.spacing.push(v)
    }
  }
  const name = /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? ''
  return { kind: 'prose', name, samples, counts: { colors: samples.colors.length, fonts: samples.fonts.length, radii: radiusLines, spacing: samples.spacing.length } }
}

export function readDesignMd(text: string): DesignMdRead | null {
  const fm = frontmatter(text)
  if (!fm) return readProse(text)
  const t = parse(fm)
  if (!t.colors) return null
  // components 가 {group.key} 로 가리킨 횟수
  const refs = new Map<string, number>()
  for (const c of Object.values(t.components ?? {})) {
    if (typeof c !== 'object') continue
    for (const v of Object.values(c)) {
      const m = /^\{(\w+)\.([\w.-]+)\}$/.exec(v.trim())
      if (m) refs.set(`${m[1]}.${m[2]}`, (refs.get(`${m[1]}.${m[2]}`) ?? 0) + 1)
    }
  }
  const used = (group: string, key: string) => refs.get(`${group}.${key}`) ?? 0
  const samples: StyleSamples = { colors: [], radii: [], fonts: [], spacing: [] }

  for (const [k, v] of Object.entries(t.colors)) {
    const rgb = typeof v === 'string' ? hexRgb(v) : null
    if (rgb) samples.colors.push({ rgb, weight: (1 + used('colors', k)) * (KEY_COLOR.test(k) ? 4 : 1) })
  }
  for (const [k, v] of Object.entries(t.typography ?? {})) {
    const size = typeof v === 'object' ? toPx(v.fontSize ?? '') : NaN
    if (size > 0) samples.fonts.push({ px: size, weight: (1 + used('typography', k)) * (KEY_BODY.test(k) ? 3 : 1) })
  }
  for (const [k, v] of Object.entries(t.rounded ?? {})) {
    const px = typeof v === 'string' ? toPx(v) : NaN
    if (!(px >= 0)) continue
    const r = px >= 999 || /pill|full|round/i.test(k) ? 999 : px
    for (let i = 0; i < 1 + used('rounded', k); i++) samples.radii.push(r)
  }
  for (const v of Object.values(t.spacing ?? {})) {
    const px = typeof v === 'string' ? toPx(v) : NaN
    if (px > 0) samples.spacing.push(px)
  }
  // 컴포넌트 안쪽 여백(padding: 11px 22px)도 간격으로 센다
  for (const c of Object.values(t.components ?? {})) {
    if (typeof c !== 'object' || !c.padding) continue
    for (const part of c.padding.split(/\s+/)) {
      const px = toPx(part)
      if (px > 0) samples.spacing.push(px)
    }
  }
  const nm = /^name:\s*(.+)$/m.exec(fm)?.[1]
  return {
    kind: 'yaml',
    name: nm ? unquote(nm) : '',
    samples,
    counts: { colors: samples.colors.length, fonts: samples.fonts.length, radii: Object.keys(t.rounded ?? {}).length, spacing: Object.keys(t.spacing ?? {}).length },
  }
}

/** DESIGN.md 를 스타일 읽기로. 화면에서는 못 읽는 글자 다이얼은, 킬른이 내보낸 파일이면 설명 줄의 값(type scale N%)을 되살린다 */
export function readDesignStyle(text: string): { read: StyleRead; kind: 'yaml' | 'prose' } | null {
  const r = readDesignMd(text)
  if (!r) return null
  const read = readStyle(r.samples, r.kind === 'prose' ? { maxConfidence: 'medium' } : {})
  const m = /type scale (\d+)%/i.exec(frontmatter(text) ?? '')
  const n = m ? Number(m[1]) : NaN
  if (n >= DIAL_RANGE.scale[0] && n <= DIAL_RANGE.scale[1]) {
    read.overrides.scale = n
    read.evidence.scale = { code: 'scale.found', vars: { px: 16, value: n } }
    read.confidence.scale = 'high'
  }
  return { read, kind: r.kind }
}
