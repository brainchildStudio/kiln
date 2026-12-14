// 미리보기 iframe 이 보낸 메시지의 형태 검사. iframe 안은 가져온 코드가 도는 곳이라 보내는 값을 믿지 않는다.
// 모양이 어긋나면 null 을 돌려 그 메시지는 버린다. 배열은 상한까지만 받는다.
import type { AuditItem, AuditKind, AuditReport, Rect } from '../preview/measure'
import { MAX_ELEMENTS } from '../preview/measure'
import type { StyleSamples } from '../profile/read'

/** 오류 글 길이 상한 */
export const MAX_ERROR = 300
/** 실측 항목 상한(요소마다 대비, 크기, 넘침이 하나씩 나올 수 있음) */
export const MAX_AUDIT_ITEMS = MAX_ELEMENTS * 3
/** 스타일 측정 배열 하나의 상한 */
export const MAX_SAMPLES = 8000
const MAX_TAG = 40
/** 핀 위치 보고에 담기는 요소 수 상한 */
export const MAX_RECTS = 20000
/** 미리보기 문서 높이 상한(px). 이보다 크면 보고를 버린다 */
export const MAX_FRAME_HEIGHT = 100000

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const nums = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every(num)

/** 오류 글. 글자가 아니거나 비면 null, 길면 자른다 */
export function cleanError(v: unknown): string | null {
  return typeof v === 'string' && v ? v.slice(0, MAX_ERROR) : null
}

/** 핀 위치 보고(요소 번호별 x, y, w, h 와 문서 높이). 키는 요소 번호(0 이상 정수), 값은 유한수 넷. 어긋나면 null */
export function cleanRects(v: unknown): { rects: Record<string, [number, number, number, number]>; height: number } | null {
  if (!obj(v) || !obj(v.rects) || !num(v.height) || v.height < 0 || v.height > MAX_FRAME_HEIGHT) return null
  const keys = Object.keys(v.rects)
  if (keys.length > MAX_RECTS) return null
  const rects: Record<string, [number, number, number, number]> = {}
  for (const k of keys) {
    const r = v.rects[k]
    if (!/^\d+$/.test(k) || !nums(r, 4)) return null
    rects[k] = [r[0], r[1], r[2], r[3]]
  }
  return { rects, height: v.height }
}

/** 스타일 측정값. 숫자는 유한값, 색은 0 에서 255 */
export function cleanSamples(v: unknown): StyleSamples | null {
  if (!obj(v) || !Array.isArray(v.colors) || !Array.isArray(v.radii) || !Array.isArray(v.fonts) || !Array.isArray(v.spacing)) return null
  const colors = v.colors.slice(0, MAX_SAMPLES)
  const fonts = v.fonts.slice(0, MAX_SAMPLES)
  const radii = v.radii.slice(0, MAX_SAMPLES)
  const spacing = v.spacing.slice(0, MAX_SAMPLES)
  if (!colors.every((c) => obj(c) && nums(c.rgb, 3) && c.rgb.every((x) => x >= 0 && x <= 255) && num(c.weight) && c.weight >= 0)) return null
  if (!fonts.every((f) => obj(f) && num(f.px) && num(f.weight))) return null
  if (!radii.every(num) || !spacing.every(num)) return null
  return {
    colors: colors.map((c) => ({ rgb: [c.rgb[0], c.rgb[1], c.rgb[2]], weight: c.weight })),
    radii,
    fonts: fonts.map((f) => ({ px: f.px, weight: f.weight })),
    spacing,
  }
}

const KINDS: AuditKind[] = ['contrast', 'target', 'overflow']

function cleanItem(v: unknown): AuditItem | null {
  if (!obj(v) || !KINDS.includes(v.kind as AuditKind) || !nums(v.rect, 4) || typeof v.tag !== 'string') return null
  if (v.el !== null && !(num(v.el) && Number.isInteger(v.el) && v.el >= 0)) return null
  if (v.ratio !== undefined && !num(v.ratio)) return null
  if (v.need !== undefined && !num(v.need)) return null
  if (v.size !== undefined && !nums(v.size, 2)) return null
  return {
    kind: v.kind as AuditKind,
    el: v.el as number | null,
    rect: [v.rect[0], v.rect[1], v.rect[2], v.rect[3]] as Rect,
    tag: v.tag.slice(0, MAX_TAG),
    ...(v.ratio !== undefined ? { ratio: v.ratio as number } : {}),
    ...(v.need !== undefined ? { need: v.need as number } : {}),
    ...(v.size !== undefined ? { size: [(v.size as number[])[0], (v.size as number[])[1]] as [number, number] } : {}),
  }
}

/** 렌더 실측 보고. 항목 하나라도 모양이 어긋나면 통째로 버린다 */
export function cleanAudit(v: unknown): AuditReport | null {
  if (!obj(v) || !Array.isArray(v.items) || typeof v.truncated !== 'boolean' || !num(v.skipped) || !num(v.width)) return null
  if (v.theme !== 'light' && v.theme !== 'dark') return null
  if (v.level !== undefined && v.level !== 'AA' && v.level !== 'AAA') return null
  const items = v.items.slice(0, MAX_AUDIT_ITEMS).map(cleanItem)
  if (items.some((i) => i === null)) return null
  return { items: items as AuditItem[], truncated: v.truncated || v.items.length > MAX_AUDIT_ITEMS, skipped: v.skipped, width: v.width, theme: v.theme, ...(v.level ? { level: v.level } : {}) }
}
