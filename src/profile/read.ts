// 스타일 자동 읽기: 측정값(색, 모서리, 글자 크기, 간격)에서 다이얼 넷(hue, radius, scale, unit)을 추정한다.
// 순수 함수만 둔다. 측정은 미리보기 런타임(코드)이나 픽셀 군집(그림)이 맡고, 여기는 값만 받는다.
import { DIAL_RANGE, type StyleOverrides } from './style'

export type Confidence = 'high' | 'medium' | 'low'
export type ReadKey = 'hue' | 'radius' | 'scale' | 'unit'
export const READ_KEYS: readonly ReadKey[] = ['hue', 'radius', 'scale', 'unit']

export interface ColorSample {
  rgb: [number, number, number]
  /** 면적에 비례하는 무게 */
  weight: number
}
export interface FontSample {
  px: number
  /** 글자 수 */
  weight: number
}
/** 측정값. 없는 칸은 빈 배열 */
export interface StyleSamples {
  colors: ColorSample[]
  /** border-radius 의 px 값. 0 은 각진 요소, 999 이상은 알약, 원형이라 건너뜀 */
  radii: number[]
  fonts: FontSample[]
  /** padding, margin, gap 의 px 값 */
  spacing: number[]
}
export const emptySamples = (): StyleSamples => ({ colors: [], radii: [], fonts: [], spacing: [] })

/** 근거. 화면 문구는 code 로 고르고 vars 를 채운다 */
export interface Evidence {
  code: 'hue.found' | 'hue.none' | 'radius.found' | 'radius.square' | 'radius.none' | 'radius.clamped' | 'scale.found' | 'scale.clamped' | 'scale.none' | 'unit.found' | 'unit.none'
  vars: Record<string, number>
}
export interface StyleRead {
  /** 믿을 만한(높음, 보통) 값만 든다. validateOverrides 를 통과하는 꼴 */
  overrides: StyleOverrides
  evidence: Partial<Record<ReadKey, Evidence>>
  confidence: Partial<Record<ReadKey, Confidence>>
}

export interface ReadOptions {
  /** 그림에서 읽은 색은 안티앨리어싱 섞임이 있어 확신을 이 단계까지만 */
  maxConfidence?: Confidence
}

type Part = { value?: number; evidence: Evidence; confidence: Confidence }

const ORDER: Confidence[] = ['low', 'medium', 'high']
const cap = (c: Confidence, max: Confidence): Confidence => (ORDER.indexOf(c) > ORDER.indexOf(max) ? max : c)
const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, n))

/** rgb(0..255) → [색상각 0..360, 채도 0..1, 밝기 0..1] */
export function toHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const R = r / 255
  const G = g / 255
  const B = b / 255
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return [Math.round((((h * 60) % 360) + 360) % 360), s, l]
}

const SAT_MIN = 0.28
const LIGHT_MIN = 0.1
const LIGHT_MAX = 0.92

function readHue(colors: ColorSample[], max: Confidence): Part {
  const pts = colors
    .map((c) => ({ c, hsl: toHsl(c.rgb) }))
    .filter(({ hsl: [, s, l], c }) => c.weight > 0 && s >= SAT_MIN && l >= LIGHT_MIN && l <= LIGHT_MAX)
    .map(({ c, hsl: [h, s] }) => ({ h, w: c.weight * s }))
  const total = pts.reduce((a, p) => a + p.w, 0)
  if (!total) return { evidence: { code: 'hue.none', vars: {} }, confidence: 'low' }
  // 30도 폭 칸에 모아 가장 무거운 곳(양옆 칸 포함)을 고르고, 그 둘레의 가중 평균을 색상각으로 삼는다
  const bins = Array.from({ length: 12 }, () => 0)
  for (const p of pts) bins[Math.floor(p.h / 30) % 12] += p.w
  let best = 0
  let bestW = -1
  for (let i = 0; i < 12; i++) {
    const w = bins[i] + bins[(i + 11) % 12] + bins[(i + 1) % 12]
    if (w > bestW) {
      bestW = w
      best = i
    }
  }
  const center = best * 30 + 15
  let x = 0
  let y = 0
  let near = 0
  for (const p of pts) {
    const diff = Math.abs((((p.h - center + 540) % 360) + 360) % 360 - 180)
    if (diff > 45) continue
    near += p.w
    x += Math.cos((p.h * Math.PI) / 180) * p.w
    y += Math.sin((p.h * Math.PI) / 180) * p.w
  }
  const hue = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360)
  const share = near / total
  const conf = cap(share >= 0.6 ? 'high' : share >= 0.4 ? 'medium' : 'low', max)
  return { value: hue, evidence: { code: 'hue.found', vars: { hue, share: Math.round(share * 100) } }, confidence: conf }
}

/** 값을 정수로 맞춰 센 최빈값. 무게가 같으면 먼저 나온 값 */
function weightedMode(items: { v: number; w: number }[]): { v: number; share: number } | null {
  const m = new Map<number, number>()
  let total = 0
  for (const { v, w } of items) {
    m.set(v, (m.get(v) ?? 0) + w)
    total += w
  }
  if (!total) return null
  let best = [...m][0]
  for (const e of m) if (e[1] > best[1]) best = e
  return { v: best[0], share: best[1] / total }
}

function readRadius(radii: number[]): Part {
  const real = radii.filter((r) => Number.isFinite(r) && r >= 0 && r < 999).map((r) => Math.round(r))
  const nonzero = real.filter((r) => r > 0)
  if (!nonzero.length) {
    if (real.length >= 5) return { value: 0, evidence: { code: 'radius.square', vars: { n: real.length } }, confidence: 'medium' }
    return { evidence: { code: 'radius.none', vars: {} }, confidence: 'low' }
  }
  const mode = weightedMode(nonzero.map((v) => ({ v, w: 1 })))!
  const value = clamp(mode.v, DIAL_RANGE.radius)
  const clamped = value !== mode.v
  const conf: Confidence = clamped ? (mode.share >= 0.5 ? 'medium' : 'low') : mode.share >= 0.5 ? 'high' : mode.share >= 0.3 ? 'medium' : 'low'
  return {
    value,
    evidence: clamped ? { code: 'radius.clamped', vars: { px: mode.v, value } } : { code: 'radius.found', vars: { px: value, share: Math.round(mode.share * 100) } },
    confidence: conf,
  }
}

function readScale(fonts: FontSample[]): Part {
  const ok = fonts.filter((f) => f.px >= 8 && f.px <= 40 && f.weight > 0).map((f) => ({ v: Math.round(f.px), w: f.weight }))
  const mode = weightedMode(ok)
  if (!mode) return { evidence: { code: 'scale.none', vars: {} }, confidence: 'low' }
  const raw = Math.round((mode.v / 16) * 100)
  const value = clamp(raw, DIAL_RANGE.scale)
  const clamped = value !== raw
  let conf: Confidence = mode.share >= 0.4 ? 'high' : mode.share >= 0.2 ? 'medium' : 'low'
  if (clamped) conf = cap(conf, 'medium')
  return { value, evidence: { code: clamped ? 'scale.clamped' : 'scale.found', vars: { px: mode.v, value } }, confidence: conf }
}

const UNIT_TOLERANCE = 0.05
const MIN_SPACING = 4

function readUnit(spacing: number[]): Part {
  const vs = spacing.filter((v) => Number.isFinite(v) && v >= 2 && v <= 64).map(Math.round)
  if (vs.length < MIN_SPACING) return { evidence: { code: 'unit.none', vars: {} }, confidence: 'low' }
  const [lo, hi] = DIAL_RANGE.unit
  const scores: { u: number; s: number }[] = []
  for (let u = lo; u <= hi; u++) scores.push({ u, s: vs.filter((v) => v % u === 0).length / vs.length })
  const top = Math.max(...scores.map((x) => x.s))
  // 점수가 거의 같으면 큰 단위(8 의 배수만 쓰는 화면은 4 가 아니라 8)
  const pick = scores.filter((x) => x.s >= top - UNIT_TOLERANCE).reduce((a, b) => (b.u > a.u ? b : a))
  const conf: Confidence = pick.s >= 0.85 && vs.length >= 8 ? 'high' : pick.s >= 0.7 ? 'medium' : 'low'
  return { value: pick.u, evidence: { code: 'unit.found', vars: { unit: pick.u, fit: Math.round(pick.s * 100), n: vs.length } }, confidence: conf }
}

/** 측정값 → 스타일 읽기. 확신이 낮은 칸은 overrides 에 넣지 않고 근거만 남긴다 */
export function readStyle(samples: StyleSamples, opts: ReadOptions = {}): StyleRead {
  const parts: Record<ReadKey, Part> = { hue: readHue(samples.colors, opts.maxConfidence ?? 'high'), radius: readRadius(samples.radii), scale: readScale(samples.fonts), unit: readUnit(samples.spacing) }
  const out: StyleRead = { overrides: {}, evidence: {}, confidence: {} }
  for (const k of READ_KEYS) {
    const p = parts[k]
    out.evidence[k] = p.evidence
    out.confidence[k] = p.confidence
    if (p.value !== undefined && p.confidence !== 'low') out.overrides[k] = p.value
  }
  return out
}
