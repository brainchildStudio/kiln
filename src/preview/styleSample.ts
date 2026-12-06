// 미리보기 안에서 그려진 값(getComputedStyle)을 모아 스타일 읽기용 측정값으로 돌려준다. 미리보기 iframe 안에서만 돈다.
import type { StyleSamples } from '../profile/read'
import type { Rgba } from './measure'

const MAX_ELEMENTS = 1500
const MAX_SPACING = 4000
const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'SVG', 'PATH'])
const px = (v: string) => (v.endsWith('px') ? parseFloat(v) : NaN)

export function sampleStyle(doc: Document, resolve: (css: string) => Rgba | null): StyleSamples {
  const out: StyleSamples = { colors: [], radii: [], fonts: [], spacing: [] }
  const view = doc.defaultView!
  const cap = Math.max(1, view.innerWidth * view.innerHeight)
  const els = doc.body.querySelectorAll<HTMLElement>('*')
  const n = Math.min(els.length, MAX_ELEMENTS)
  for (let i = 0; i < n; i++) {
    const el = els[i]
    if (SKIP.has(el.tagName.toUpperCase())) continue
    const cs = view.getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') continue
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) continue
    const area = Math.min(r.width * r.height, cap)
    const add = (css: string, weight: number) => {
      const c = resolve(css)
      if (c && c[3] >= 0.5 && weight > 0) out.colors.push({ rgb: [c[0], c[1], c[2]], weight })
    }
    let painted = false
    const bg = resolve(cs.backgroundColor)
    if (bg && bg[3] >= 0.5) {
      painted = true
      add(cs.backgroundColor, area)
    }
    const bw = px(cs.borderTopWidth)
    if (bw > 0 && cs.borderTopStyle !== 'none') {
      painted = true
      add(cs.borderTopColor, 2 * (r.width + r.height) * bw)
    }
    let chars = 0
    for (const c of el.childNodes) if (c.nodeType === 3) chars += (c.textContent ?? '').trim().length
    if (chars) {
      const fs = parseFloat(cs.fontSize)
      if (fs > 0) out.fonts.push({ px: fs, weight: chars })
      add(cs.color, chars * fs * fs * 0.5)
    }
    if (painted) {
      const rad = cs.borderTopLeftRadius.split(' ')[0]
      const v = rad.endsWith('%') ? (parseFloat(rad) >= 50 ? 999 : NaN) : px(rad)
      if (!Number.isNaN(v)) out.radii.push(v)
    }
    if (out.spacing.length < MAX_SPACING) {
      for (const p of [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft, cs.marginTop, cs.marginBottom, cs.rowGap, cs.columnGap]) {
        const v = px(p)
        if (v > 0) out.spacing.push(v)
      }
    }
  }
  return out
}
