// Figma 레이어 값을 스타일 측정값(StyleSamples)으로 바꾼다. 미리보기의 sampleStyle 과 같은 무게 규칙을 쓴다.
// 플러그인 본체가 Figma 노드를 아래 FNode 꼴(평범한 객체)로 옮겨 주면, 계산과 테스트는 Figma 없이 돈다.
// refs 는 「비교 줄의 값 → 그 값을 쓰는 레이어 id」 로, 줄을 누르면 레이어를 고르는 데 쓴다.
import { CLUSTER, hexOf, within } from './compare'
import { hexToOklch } from '../lint/vendor/src/tokens/color.ts'
import type { StyleSamples } from './read'

export interface FPaint {
  type: string
  visible?: boolean
  opacity?: number
  /** 0..1 */
  color?: { r: number; g: number; b: number }
}
export interface FNode {
  id: string
  type: string
  visible?: boolean
  width?: number
  height?: number
  fills?: FPaint[] | 'mixed'
  strokes?: FPaint[] | 'mixed'
  strokeWeight?: number | 'mixed'
  cornerRadius?: number | 'mixed'
  characters?: string
  fontSize?: number | 'mixed'
  layoutMode?: 'NONE' | 'HORIZONTAL' | 'VERTICAL' | 'GRID'
  paddingTop?: number
  paddingRight?: number
  paddingBottom?: number
  paddingLeft?: number
  itemSpacing?: number
  counterAxisSpacing?: number | null
  children?: FNode[]
}

export interface Refs {
  colors: { hex: string; ids: string[] }[]
  radius: Record<number, string[]>
  font: Record<number, string[]>
  space: Record<number, string[]>
}

export const MAX_NODES = 5000
const MAX_SPACING = 4000
/** 색을 가진 레이어 종류(글자는 따로) */
const SHAPES = new Set(['FRAME', 'COMPONENT', 'INSTANCE', 'RECTANGLE', 'ELLIPSE', 'POLYGON', 'STAR', 'SECTION'])

const solidOf = (ps: FPaint[] | 'mixed' | undefined): [number, number, number] | null => {
  if (!Array.isArray(ps)) return null
  // 맨 위(배열 끝)에 보이는 단색 하나
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i]
    if (p.visible === false) continue
    if (p.type !== 'SOLID' || !p.color) return null
    if ((p.opacity ?? 1) < 0.5) continue
    return [p.color.r * 255, p.color.g * 255, p.color.b * 255]
  }
  return null
}

const push = <K extends string | number>(m: Record<K, string[]>, k: K, id: string) => {
  const a = (m[k] ??= [])
  if (a[a.length - 1] !== id) a.push(id)
}

export function samplesFromNodes(roots: FNode[]): { samples: StyleSamples; refs: Refs; count: number; capped: boolean } {
  const samples: StyleSamples = { colors: [], radii: [], fonts: [], spacing: [] }
  const refs: Refs = { colors: [], radius: {}, font: {}, space: {} }
  const colorIds = new Map<string, string[]>()
  let count = 0
  let capped = false
  const addColor = (rgb: [number, number, number], weight: number, id: string) => {
    if (!(weight > 0)) return
    samples.colors.push({ rgb, weight })
    const hex = hexOf(rgb)
    const a = colorIds.get(hex) ?? []
    if (a[a.length - 1] !== id) a.push(id)
    colorIds.set(hex, a)
  }
  const walk = (n: FNode) => {
    if (n.visible === false) return
    if (count >= MAX_NODES) {
      capped = true
      return
    }
    count++
    const w = n.width ?? 0
    const h = n.height ?? 0
    if (n.type === 'TEXT') {
      const chars = (n.characters ?? '').trim().length
      const fs = typeof n.fontSize === 'number' ? n.fontSize : 0
      if (chars && fs > 0) {
        samples.fonts.push({ px: fs, weight: chars })
        push(refs.font, Math.round(fs), n.id)
        const c = solidOf(n.fills)
        if (c) addColor(c, chars * fs * fs * 0.5, n.id)
      }
    } else if (SHAPES.has(n.type) && w >= 1 && h >= 1) {
      let painted = false
      const fill = solidOf(n.fills)
      if (fill) {
        painted = true
        addColor(fill, w * h, n.id)
      }
      const sw = typeof n.strokeWeight === 'number' ? n.strokeWeight : 0
      const stroke = sw > 0 ? solidOf(n.strokes) : null
      if (stroke) {
        painted = true
        addColor(stroke, 2 * (w + h) * sw, n.id)
      }
      if (painted && typeof n.cornerRadius === 'number') {
        // 짧은 변의 절반 이상이면 알약, 원(ELLIPSE)은 건너뜀
        const r = n.type === 'ELLIPSE' ? NaN : n.cornerRadius >= Math.min(w, h) / 2 && n.cornerRadius > 0 ? 999 : Math.round(n.cornerRadius)
        if (!Number.isNaN(r)) {
          samples.radii.push(r)
          push(refs.radius, r, n.id)
        }
      }
      if (n.layoutMode && n.layoutMode !== 'NONE' && samples.spacing.length < MAX_SPACING) {
        for (const v of [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft, n.itemSpacing, n.counterAxisSpacing ?? 0]) {
          if (typeof v === 'number' && v > 0) {
            samples.spacing.push(v)
            push(refs.space, Math.round(v), n.id)
          }
        }
      }
    }
    for (const c of n.children ?? []) walk(c)
  }
  for (const r of roots) walk(r)
  refs.colors = [...colorIds].map(([hex, ids]) => ({ hex, ids }))
  return { samples, refs, count, capped }
}

const labOf = (hex: string) => {
  const o = hexToOklch(hex)
  const h = (o.h * Math.PI) / 180
  return [o.l, o.c * Math.cos(h), o.c * Math.sin(h)]
}

/** 비교 줄의 색(묶음 평균)에 속한 원래 색과 레이어들. 각 원래 색을 가장 가까운 줄에 붙여 고른다 */
export function colorsOfRow(rowHex: string, rowHexes: string[], refs: Refs): { hexes: string[]; ids: string[] } {
  const rows = rowHexes.map((h) => ({ h, lab: labOf(h) }))
  const hexes: string[] = []
  const ids: string[] = []
  for (const c of refs.colors) {
    const l = labOf(c.hex)
    const near = rows.reduce((a, r) => (Math.hypot(r.lab[0] - l[0], r.lab[1] - l[1], r.lab[2] - l[2]) < Math.hypot(a.lab[0] - l[0], a.lab[1] - l[1], a.lab[2] - l[2]) ? r : a), rows[0])
    if (near && near.h === rowHex && within(near.lab, l, { l: CLUSTER.l * 2, c: CLUSTER.c * 2, h: CLUSTER.h * 2 })) {
      hexes.push(c.hex)
      ids.push(...c.ids)
    }
  }
  return { hexes, ids: [...new Set(ids)] }
}
export const idsForColor = (rowHex: string, rowHexes: string[], refs: Refs) => colorsOfRow(rowHex, rowHexes, refs).ids
