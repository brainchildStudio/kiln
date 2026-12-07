// 사이트 값과 내 스타일 기준의 비교. 순수 계산만 둔다(측정은 미리보기 런타임, 화면은 app/Cmp.tsx).
// 맞춤 판정:
//   색       밝기(L)·채도(C)·색상각(ΔH) 차이를 칸마다 따로 본다(한 거리로 합치면 크림색이 회색에 묶임).
//            사이트 색은 세 차이가 모두 CLUSTER 안이면 묶고(면적 가중), 내 팔레트(밝은 모드와 어두운 모드의 헥스 토큰) 중
//            세 차이가 모두 COLOR_TOL 안인 것이 있으면 맞음. 가까운 토큰은 그 안에서, 없으면 OKLab 거리로 고른다
//   모서리   값이 내 모서리 단계(0, 반경 절반, 반경, 1.5배, 2배, 알약)에 반올림해서 들어가면 맞음
//   글자 크기 값이 내 글자 단계(TYPE_STEPS, 큰 숫자 단계는 내 크기 다이얼 배율)에 들어가면 맞음
//   간격     값이 내 간격 단계(단위 x 1 2 3 4 6 8 12 16 24 32)에 들어가면 맞음(배수라도 단계에 없는 20·40 은 다름)
// 한 칸의 비율 = 맞는 값의 비중 합 / 전체 비중 합(비중 MIN_SHARE 미만인 값은 줄과 계산에서 뺀다).
//   표본   칸마다 표본 수를 센다(색은 서로 다른 색 수, 나머지는 요소 값 개수). MIN_SAMPLES 미만인 칸은 비율은 내되 「표본 부족」으로 점수 평균에서 뺀다.
//   모서리 0(각진 요소)은 0 아닌 값이 있으면 비중 ZERO_WEIGHT 만 센다(꽉 찬 띠가 많아 둥근 요소의 어긋남을 가리는 일을 막음).
// 전체 점수 = 표본이 충분한 칸들의 비율 평균(반올림). 모든 칸이 부족하면 점수 없음(sparse). 맞음, 다름 개수는 줄 수.
import { hexToOklch } from '../lint/vendor/src/tokens/color.ts'
import { NUMBER_STEPS, TYPE_STEPS } from '../lint/vendor/src/tokens/engine.ts'
import type { StyleSamples } from './read'
import { SPACE_MULT, exportsOf, resolve, type StyleDials } from './style'

/** 칸별 허용 폭: l 밝기, c 채도, h 색상각 차이(ΔH, 채도를 곱한 길이라 무채색 근처에선 저절로 작다) */
export interface ColorTol { l: number; c: number; h: number }
export const CLUSTER: ColorTol = { l: 0.015, c: 0.006, h: 0.006 }
export const COLOR_TOL: ColorTol = { l: 0.02, c: 0.008, h: 0.008 }
export const MIN_SHARE = 0.02
export const MAX_ROWS = 8
/** 칸마다 점수에 넣는 데 필요한 최소 표본 수 */
export const MIN_SAMPLES: Record<'color' | 'radius' | 'font' | 'space', number> = { color: 3, radius: 3, font: 5, space: 5 }
/** 0 아닌 모서리가 있을 때 0 의 비중 */
export const ZERO_WEIGHT = 0.25

export type CatKey = 'color' | 'radius' | 'font' | 'space'
export const CATS: CatKey[] = ['color', 'radius', 'font', 'space']

export interface ColorRow {
  hex: string
  share: number
  match: boolean
  /** 가장 가까운 내 토큰(이름은 -- 없이)과 그 헥스 */
  token: string
  tokenHex: string
  dist: number
  theme: 'light' | 'dark'
}
export interface NumRow {
  value: number
  share: number
  match: boolean
  /** 가장 가까운 내 단계(맞으면 자기 자신) */
  snap: number
}
export interface Cat<R> {
  rows: R[]
  /** 맞는 비중 0..1. 값이 없으면 null */
  ratio: number | null
  ok: number
  off: number
  /** 표본 수와 기준. enough 가 false 면 점수 평균에서 빠진다 */
  count: number
  min: number
  enough: boolean
}
export interface Compare {
  color: Cat<ColorRow>
  radius: Cat<NumRow>
  font: Cat<NumRow>
  space: Cat<NumRow>
  /** 0..100, 표본이 충분한 칸이 없으면 null */
  score: number | null
  /** 값은 있으나 모든 칸이 표본 부족 */
  sparse: boolean
  ok: number
  off: number
  steps: { radius: number[]; font: number[]; unit: number }
}

const hex2 = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
export const hexOf = ([r, g, b]: [number, number, number]) => `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase()

export const lab = (hex: string): [number, number, number] => {
  const o = hexToOklch(hex)
  const h = (o.h * Math.PI) / 180
  return [o.l, o.c * Math.cos(h), o.c * Math.sin(h)]
}
export const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** 두 OKLab 색의 밝기·채도·색상각 차이가 모두 허용 폭 안인지 */
export function within(a: number[], b: number[], tol: ColorTol): boolean {
  const dl = Math.abs(a[0] - b[0])
  const dc = Math.abs(Math.hypot(a[1], a[2]) - Math.hypot(b[1], b[2]))
  const dh = Math.sqrt(Math.max(0, (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 - dc * dc))
  return dl <= tol.l && dc <= tol.c && dh <= tol.h
}
export const sameColor = (x: string, y: string, tol: ColorTol = COLOR_TOL) => within(lab(x), lab(y), tol)

/** 내 팔레트: 밝은 모드와 어두운 모드의 헥스 토큰 */
export function paletteOf(d: StyleDials, accent: string): { token: string; hex: string; theme: 'light' | 'dark'; lab: number[] }[] {
  const r = resolve(d, accent)
  const out: { token: string; hex: string; theme: 'light' | 'dark'; lab: number[] }[] = []
  for (const theme of ['light', 'dark'] as const) {
    const seen = new Set<string>()
    for (const [k, v] of Object.entries(theme === 'light' ? r.light : r.dark)) {
      if (!/^#[0-9a-f]{6}$/i.test(v)) continue
      const hex = v.toUpperCase()
      // 같은 헥스는 첫 이름(원시 토큰)만
      if (seen.has(hex)) continue
      seen.add(hex)
      out.push({ token: k.replace(/^--/, ''), hex, theme, lab: lab(hex) })
    }
  }
  return out
}

/** 사이트 색을 가까운 것끼리 묶는다(면적 가중 평균). 무거운 것부터 */
export function clusterColors(colors: StyleSamples['colors']): { rgb: [number, number, number]; weight: number }[] {
  const cs: { lab: number[]; sum: [number, number, number]; weight: number }[] = []
  for (const c of [...colors].filter((x) => x.weight > 0).sort((a, b) => b.weight - a.weight)) {
    const l = lab(hexOf(c.rgb))
    const hit = cs.find((k) => within(k.lab, l, CLUSTER))
    if (hit) {
      hit.weight += c.weight
      for (let i = 0; i < 3; i++) hit.sum[i] += c.rgb[i] * c.weight
    } else cs.push({ lab: l, sum: [c.rgb[0] * c.weight, c.rgb[1] * c.weight, c.rgb[2] * c.weight], weight: c.weight })
  }
  return cs.map((k) => ({ rgb: [k.sum[0] / k.weight, k.sum[1] / k.weight, k.sum[2] / k.weight] as [number, number, number], weight: k.weight })).sort((a, b) => b.weight - a.weight)
}

const nearest = (v: number, steps: number[]) => steps.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a))

/** 값 목록(비중 포함)을 같은 값끼리 모아 비중 큰 순으로 */
function groupNums(items: { v: number; w: number }[]): { value: number; w: number }[] {
  const m = new Map<number, number>()
  for (const { v, w } of items) if (Number.isFinite(v) && w > 0) m.set(v, (m.get(v) ?? 0) + w)
  return [...m].map(([value, w]) => ({ value, w })).sort((a, b) => b.w - a.w || a.value - b.value)
}

function catOf<R extends { share: number; match: boolean }>(raw: { w: number; make: (share: number) => R }[], count: number, min: number): Cat<R> {
  const total = raw.reduce((a, r) => a + r.w, 0)
  const kept = raw.filter((r) => total > 0 && r.w / total >= MIN_SHARE)
  const sum = kept.reduce((a, r) => a + r.w, 0)
  const rows = kept.map((r) => r.make(r.w / sum))
  if (!rows.length) return { rows: [], ratio: null, ok: 0, off: 0, count, min, enough: false }
  const ratio = rows.reduce((a, r) => a + (r.match ? r.share : 0), 0)
  const ok = rows.filter((r) => r.match).length
  return { rows, ratio, ok, off: rows.length - ok, count, min, enough: count >= min }
}

export function radiusSteps(d: StyleDials): number[] {
  const r = d.radius
  return [...new Set([0, Math.round(r * 0.5), r, Math.round(r * 1.5), r * 2, 999])].sort((a, b) => a - b)
}
export const spaceSteps = (d: StyleDials): number[] => SPACE_MULT.map((m) => m * d.unit)
export function fontSteps(d: StyleDials): number[] {
  return [...new Set([...TYPE_STEPS.map((s) => s.px as number), ...NUMBER_STEPS.map((s) => Math.round((s.px * d.scale) / 100))])].sort((a, b) => a - b)
}

export function compareStyle(samples: StyleSamples, d: StyleDials, accent: string): Compare {
  const pal = paletteOf(d, accent)
  const clusters = clusterColors(samples.colors)
  const color = catOf(
    clusters.map((c) => {
      const hex = hexOf(c.rgb)
      const l = lab(hex)
      const near = (ps: typeof pal) => ps.reduce((a, p) => (dist(p.lab, l) < dist(a.lab, l) ? p : a), ps[0])
      const fits = pal.filter((p) => within(p.lab, l, COLOR_TOL))
      const best = near(fits.length ? fits : pal)
      const dd = dist(best.lab, l)
      return { w: c.weight, make: (share: number): ColorRow => ({ hex, share, match: fits.length > 0, token: best.token, tokenHex: best.hex, dist: dd, theme: best.theme }) }
    }),
    clusters.length,
    MIN_SAMPLES.color,
  )
  const rs = radiusSteps(d)
  const radii = samples.radii.map((v) => (v >= 999 ? 999 : Math.round(v)))
  const zeroW = radii.some((v) => v > 0) ? ZERO_WEIGHT : 1
  const radius = catOf(
    groupNums(radii.map((v) => ({ v, w: v === 0 ? zeroW : 1 }))).map((g) => {
      const snap = nearest(g.value, rs)
      return { w: g.w, make: (share: number): NumRow => ({ value: g.value, share, match: snap === g.value, snap }) }
    }),
    radii.length,
    MIN_SAMPLES.radius,
  )
  const fs = fontSteps(d)
  const font = catOf(
    groupNums(samples.fonts.map((f) => ({ v: Math.round(f.px), w: f.weight }))).map((g) => {
      const snap = nearest(g.value, fs)
      return { w: g.w, make: (share: number): NumRow => ({ value: g.value, share, match: snap === g.value, snap }) }
    }),
    samples.fonts.length,
    MIN_SAMPLES.font,
  )
  const u = d.unit
  const ss = spaceSteps(d)
  const space = catOf(
    groupNums(samples.spacing.map((v) => ({ v: Math.round(v), w: 1 }))).map((g) => {
      const snap = nearest(g.value, ss)
      return { w: g.w, make: (share: number): NumRow => ({ value: g.value, share, match: snap === g.value, snap }) }
    }),
    samples.spacing.length,
    MIN_SAMPLES.space,
  )
  const cats = [color, radius, font, space]
  const have = cats.filter((c) => c.ratio !== null && c.enough)
  return {
    color,
    radius,
    font,
    space,
    sparse: !have.length && cats.some((c) => c.ratio !== null),
    score: have.length ? Math.round((have.reduce((a, c) => a + c.ratio!, 0) / have.length) * 100) : null,
    ok: cats.reduce((a, c) => a + c.ok, 0),
    off: cats.reduce((a, c) => a + c.off, 0),
    steps: { radius: rs, font: fs, unit: u },
  }
}

export const pct = (ratio: number | null) => (ratio === null ? null : Math.round(ratio * 100))

export interface FixMap {
  version: 1
  source: string
  base: { hue: number; radius: number; scale: number; unit: number }
  colors: { from: string; to: string; toHex: string; share: number }[]
  radius: { from: number; to: number; token: string | null; share: number }[]
  fontSize: { from: number; to: number; token: string | null; share: number }[]
  spacing: { from: number; to: number; token: string | null; share: number }[]
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** 다른 값만 모은 대응표와, 내 토큰을 쓰는 CSS 제안. css 는 토큰 CSS 뒤에 붙는 꼴이라 var() 가 풀린다 */
export function fixesOf(c: Compare, d: StyleDials, accent: string, source: string): { map: FixMap; json: string; css: string } {
  const vars = resolve(d, accent).light
  const tokenOf = (names: string[], px: number) => names.find((n) => vars[n] === `${px}px`) ?? null
  const radiusNames = ['--radius-1', '--radius-2', '--radius-3', '--radius-4', '--radius-full']
  const textNames = TYPE_STEPS.map((s) => `--text-${s.name}`).concat(NUMBER_STEPS.map((s) => `--number-${s.name}`))
  const spaceNames = Object.keys(vars).filter((k) => /^--space-\d+$/.test(k))
  const map: FixMap = {
    version: 1,
    source,
    base: { hue: d.hue, radius: d.radius, scale: d.scale, unit: d.unit },
    colors: c.color.rows.filter((r) => !r.match).map((r) => ({ from: r.hex, to: r.token, toHex: r.tokenHex, share: round2(r.share) })),
    radius: c.radius.rows.filter((r) => !r.match).map((r) => ({ from: r.value, to: r.snap, token: tokenOf(radiusNames, r.snap), share: round2(r.share) })),
    fontSize: c.font.rows.filter((r) => !r.match).map((r) => ({ from: r.value, to: r.snap, token: tokenOf(textNames, r.snap), share: round2(r.share) })),
    spacing: c.space.rows.filter((r) => !r.match).map((r) => ({ from: r.value, to: r.snap, token: tokenOf(spaceNames, r.snap), share: round2(r.share) })),
  }
  const line = (name: string, token: string | null, px: string, from: string) => `  ${name}: ${token ? `var(${token})` : px}; /* ${from} */`
  const body = [
    ...map.colors.map((r) => line(`--fix-color-${r.from.slice(1).toLowerCase()}`, r.to.startsWith('--') ? r.to : `--${r.to}`, r.toHex, r.from)),
    ...map.radius.map((r) => line(`--fix-radius-${r.from}`, r.token, `${r.to}px`, `${r.from}px`)),
    ...map.fontSize.map((r) => line(`--fix-font-${r.from}`, r.token, `${r.to}px`, `${r.from}px`)),
    ...map.spacing.map((r) => line(`--fix-space-${r.from}`, r.token, `${r.to}px`, `${r.from}px`)),
  ]
  const css = `${exportsOf(d, accent).css.trimEnd()}\n\n/* ${source} : site value -> my token. Names are --fix-<kind>-<site value>. */\n:root {\n${body.join('\n')}\n}\n`
  return { map, json: JSON.stringify(map, null, 2) + '\n', css }
}

export interface CatDiff {
  prev: number | null
  cur: number | null
  /** 일치율 변화(점). 어느 한쪽이 없으면 null */
  delta: number | null
  /** 지금 새로 생긴 다른 값, 이제 없어진 다른 값(색은 헥스, 나머지는 px 값) */
  added: (string | number)[]
  removed: (string | number)[]
}
export interface CompareDiff {
  score: { prev: number | null; cur: number | null; delta: number | null }
  cats: Record<CatKey, CatDiff>
  /** 점수, 칸별 비율, 값 중 하나라도 달라짐 */
  changed: boolean
}

const deltaOf = (a: number | null, b: number | null) => (a === null || b === null ? null : b - a)

/** 두 번의 측정(같은 기준 다이얼로 계산한 Compare)의 차이. 다른 값(맞지 않는 줄)만 새로 생김, 사라짐으로 센다 */
export function diffCompare(prev: Compare, cur: Compare): CompareDiff {
  const cats = {} as Record<CatKey, CatDiff>
  for (const k of CATS) {
    const p = pct(prev[k].ratio)
    const c = pct(cur[k].ratio)
    let added: (string | number)[]
    let removed: (string | number)[]
    if (k === 'color') {
      const offs = (x: Compare) => x.color.rows.filter((r) => !r.match).map((r) => r.hex)
      const pa = offs(prev)
      const ca = offs(cur)
      added = ca.filter((h) => !pa.some((o) => sameColor(h, o, CLUSTER)))
      removed = pa.filter((h) => !ca.some((o) => sameColor(h, o, CLUSTER)))
    } else {
      const offs = (x: Compare) => (x[k] as Cat<NumRow>).rows.filter((r) => !r.match).map((r) => r.value)
      const pa = offs(prev)
      const ca = offs(cur)
      added = ca.filter((v) => !pa.includes(v))
      removed = pa.filter((v) => !ca.includes(v))
    }
    cats[k] = { prev: p, cur: c, delta: deltaOf(p, c), added, removed }
  }
  const score = { prev: prev.score, cur: cur.score, delta: deltaOf(prev.score, cur.score) }
  const changed = (score.delta ?? 0) !== 0 || CATS.some((k) => (cats[k].delta ?? 0) !== 0 || cats[k].added.length > 0 || cats[k].removed.length > 0)
  return { score, cats, changed }
}
