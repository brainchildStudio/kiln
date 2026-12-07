// 스타일 자동 읽기: 측정값(색, 모서리, 글자 크기, 간격)에서 다이얼 넷(hue, radius, scale, unit)을 추정한다.
// 순수 함수만 둔다. 측정은 미리보기 런타임(코드)이나 픽셀 군집(그림)이 맡고, 여기는 값만 받는다.
import { DIAL_RANGE, SPACE_MULT, type StyleOverrides } from './style'
import { TYPE_STEPS } from '../lint/vendor/src/tokens/engine.ts'
import { hexToOklch } from '../lint/vendor/src/tokens/color.ts'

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
  code: 'hue.found' | 'hue.none' | 'radius.found' | 'radius.square' | 'radius.none' | 'radius.clamped' | 'scale.found' | 'scale.clamped' | 'scale.none' | 'scale.bodyIn' | 'scale.bodyOff' | 'unit.found' | 'unit.none' | 'hue.ai' | 'radius.ai' | 'scale.ai' | 'unit.ai'
  vars: Record<string, number | string>
  /** AI 가 덧붙인 짧은 이유(AI 추정일 때만) */
  note?: string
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

const hx = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
const oklchHue = ([r, g, b]: [number, number, number]) => hexToOklch(`#${hx(r)}${hx(g)}${hx(b)}`).h

function readHue(colors: ColorSample[], max: Confidence): Part {
  const pts = colors
    .map((c) => ({ c, hsl: toHsl(c.rgb) }))
    .filter(({ hsl: [, s, l], c }) => c.weight > 0 && s >= SAT_MIN && l >= LIGHT_MIN && l <= LIGHT_MAX)
    // 거르기는 HSL 채도·밝기로 하고, 각도는 다이얼과 같은 OKLCH 색상각으로 잰다(HSL 각도는 최대 30도 넘게 어긋남)
    .map(({ c, hsl: [, s] }) => ({ h: oklchHue(c.rgb), w: c.weight * s }))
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

/** 글자 다이얼은 엔진에서 큰 숫자 단계만 키우고 줄인다(본문·제목 단계는 고정). 화면에서 그 값을 믿을 만하게 읽을 길이 없어
 *  값은 내지 않고, 본문 크기가 내 글자 단계 안인지만 근거로 남긴다(확신 낮음이라 적용되지 않음) */
function readScale(fonts: FontSample[]): Part {
  const ok = fonts.filter((f) => f.px >= 8 && f.px <= 40 && f.weight > 0).map((f) => ({ v: Math.round(f.px), w: f.weight }))
  const mode = weightedMode(ok)
  if (!mode) return { evidence: { code: 'scale.none', vars: {} }, confidence: 'low' }
  const inStep = TYPE_STEPS.some((s) => s.px === mode.v)
  return { evidence: { code: inStep ? 'scale.bodyIn' : 'scale.bodyOff', vars: { px: mode.v, steps: TYPE_STEPS.map((s) => s.px).join(' ') } }, confidence: 'low' }
}

const UNIT_TOLERANCE = 0.05
const MIN_SPACING = 4

function readUnit(spacing: number[]): Part {
  const vs = spacing.filter((v) => Number.isFinite(v) && v >= 2 && v <= 64).map(Math.round)
  if (vs.length < MIN_SPACING) return { evidence: { code: 'unit.none', vars: {} }, confidence: 'low' }
  const [lo, hi] = DIAL_RANGE.unit
  const scores: { u: number; s: number }[] = []
  // 단위의 배수가 아니라 실제 간격 단계(단위 x 1 2 3 4 6 8 12 16 24 32)에 드는 비율로 잰다
  for (let u = lo; u <= hi; u++) {
    const steps = new Set(SPACE_MULT.map((m) => m * u))
    scores.push({ u, s: vs.filter((v) => steps.has(v)).length / vs.length })
  }
  const top = Math.max(...scores.map((x) => x.s))
  // 거의 같으면 8(8 그리드만 쓰는 화면), 다음은 흔한 4, 그 밖은 큰 단위
  const ties = scores.filter((x) => x.s >= top - UNIT_TOLERANCE)
  const pick = ties.find((x) => x.u === 8) ?? ties.find((x) => x.u === 4) ?? ties.reduce((a, b) => (b.u > a.u ? b : a))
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

/** AI 비전이 돌려준 추정. 범위를 벗어난 값은 parseVision 이 버린다 */
export interface VisionEstimate {
  radiusPx?: number
  bodyFontPx?: number
  spacingPx?: number[]
  accentHex?: string
  reasons: { radius?: string; font?: string; spacing?: string; accent?: string }
}

export const VISION_SYSTEM =
  'You measure UI screenshots. Reply with one JSON object only, no prose, no code fence. Keys: radiusPx (most common corner radius of cards and buttons in px, 0 if square), bodyFontPx (body text size in px), spacingPx (array of 4 to 12 typical padding and gap values in px), accentHex (main accent color as #rrggbb, omit if there is none), reasons (object with optional short strings radius, font, spacing, accent, each under 60 characters). Estimate in CSS px at 1x scale. If unsure about a key, omit it.'
export const VISION_PROMPT = 'Return the JSON for this screenshot.'

const clean = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined)
const reason = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, 80) : undefined)

/** 모델 응답 글에서 JSON 을 꺼내 검사한다. 쓸 수 있는 값이 하나도 없으면 null */
export function parseVision(text: string): VisionEstimate | null {
  const a = text.indexOf('{')
  const b = text.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  let o: Record<string, unknown>
  try {
    const j: unknown = JSON.parse(text.slice(a, b + 1))
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null
    o = j as Record<string, unknown>
  } catch {
    return null
  }
  const r = (o.reasons && typeof o.reasons === 'object' ? o.reasons : {}) as Record<string, unknown>
  const spacing = Array.isArray(o.spacingPx) ? o.spacingPx.slice(0, 16).map((n) => clean(n, 2, 64)).filter((n): n is number => n !== undefined) : []
  const hex = typeof o.accentHex === 'string' && /^#[0-9a-f]{6}$/i.test(o.accentHex.trim()) ? o.accentHex.trim().toLowerCase() : undefined
  const v: VisionEstimate = {
    radiusPx: clean(o.radiusPx, 0, 200),
    bodyFontPx: clean(o.bodyFontPx, 8, 40),
    spacingPx: spacing.length ? spacing : undefined,
    accentHex: hex,
    reasons: { radius: reason(r.radius), font: reason(r.font), spacing: reason(r.spacing), accent: reason(r.accent) },
  }
  return v.radiusPx === undefined && v.bodyFontPx === undefined && !v.spacingPx && !hex ? null : v
}

const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const hueGap = (a: number, b: number) => Math.abs((((a - b + 540) % 360) + 360) % 360 - 180)
/** 픽셀 색상각과 AI 강조색이 이만큼(도) 넘게 다르면 AI 쪽이 맞다고 본다 */
const HUE_DIFF = 40

/** 픽셀에서 읽은 결과에 AI 추정을 합친다. 모서리, 글자, 간격은 AI 값(확신 보통), 색상각은 픽셀 값을 두고 AI 강조색이 뚜렷이 다를 때만 바꾼다 */
export function mergeVision(base: StyleRead, v: VisionEstimate): StyleRead {
  const out: StyleRead = { overrides: { ...base.overrides }, evidence: { ...base.evidence }, confidence: { ...base.confidence } }
  // 값이 나오면 AI 근거(ai)를, 못 읽었으면 읽기 함수의 근거를 남긴다. AI 추정은 확신을 보통까지만
  const put = (k: ReadKey, part: Part, ai: Evidence) => {
    const conf = cap(part.confidence, 'medium')
    out.evidence[k] = part.value === undefined ? part.evidence : ai
    out.confidence[k] = conf
    if (part.value !== undefined && conf !== 'low') out.overrides[k] = part.value
    else delete out.overrides[k]
  }
  if (v.radiusPx !== undefined) {
    const px = Math.round(v.radiusPx)
    const part: Part = px === 0 ? { value: 0, evidence: { code: 'radius.none', vars: {} }, confidence: 'medium' } : readRadius([px])
    put('radius', part, { code: 'radius.ai', vars: { px, value: part.value ?? px }, note: v.reasons.radius })
  }
  if (v.bodyFontPx !== undefined) {
    const part = readScale([{ px: v.bodyFontPx, weight: 1 }])
    put('scale', part, { code: 'scale.ai', vars: { px: Math.round(v.bodyFontPx), value: part.value ?? 0 }, note: v.reasons.font })
  }
  if (v.spacingPx) {
    const part = readUnit(v.spacingPx)
    put('unit', part, { code: 'unit.ai', vars: { unit: part.value ?? 0, n: v.spacingPx.length }, note: v.reasons.spacing })
  }
  if (v.accentHex) {
    // 거르기는 HSL 채도·밝기, 각도는 다이얼과 같은 OKLCH(픽셀 읽기와 같은 기준)
    const rgb = hexRgb(v.accentHex)
    const [, s, l] = toHsl(rgb)
    const h = Math.round(oklchHue(rgb))
    const have = out.overrides.hue
    if (s >= SAT_MIN && l >= LIGHT_MIN && l <= LIGHT_MAX && (have === undefined || hueGap(h, have) > HUE_DIFF)) {
      out.overrides.hue = h
      out.evidence.hue = { code: 'hue.ai', vars: { hue: h }, note: v.reasons.accent }
      out.confidence.hue = 'medium'
    }
  }
  return out
}
