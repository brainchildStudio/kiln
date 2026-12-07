// 미리보기 안에서 그려진 값(getComputedStyle)을 모아 스타일 읽기용 측정값으로 돌려준다. 미리보기 iframe 안에서만 돈다.
import type { StyleSamples } from '../profile/read'
import { backdropColor, over, type Rgba } from './measure'

const MAX_ELEMENTS = 1500
const MAX_SPACING = 4000
const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'SVG', 'PATH'])
const px = (v: string) => (v.endsWith('px') ? parseFloat(v) : NaN)
/** 이보다 옅은 색은 바탕과 구별되지 않아 뺀다 */
const MIN_ALPHA = 0.05
/** 그라데이션 전체가 차지하는 넓이의 비중(정지점 수로 다시 나눔) */
const GRADIENT_SHARE = 0.25
const STOP = /rgba?\([^)]*\)|color\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|lab\([^)]*\)|lch\([^)]*\)/gi
/** 합성할 바탕을 알 수 없을 때(이미지 위, 어두운 모드의 투명 끝) 쓰는 밝은 캔버스 */
const CANVAS: [number, number, number] = [255, 255, 255]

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
    // 반투명 색은 실제로 그려진 색(바탕 위에 합친 값)으로 넣는다
    const styleOf = (e: Element) => view.getComputedStyle(e)
    const under = (e: Element | null) => (e ? (backdropColor(e, styleOf, resolve, CANVAS, true) ?? CANVAS) : CANVAS)
    const add = (css: string, weight: number, base: () => [number, number, number]) => {
      const c = resolve(css)
      if (!c || c[3] < MIN_ALPHA || !(weight > 0)) return false
      const rgb = c[3] >= 0.99 ? ([c[0], c[1], c[2]] as [number, number, number]) : over(c, base())
      out.colors.push({ rgb, weight })
      return true
    }
    const parentBase = () => under(el.parentElement)
    const ownBase = () => under(el)
    let painted = false
    if (add(cs.backgroundColor, area, parentBase)) painted = true
    if (cs.backgroundImage && /gradient\(/i.test(cs.backgroundImage)) {
      const stops = cs.backgroundImage.match(STOP) ?? []
      let any = false
      for (const st of stops) if (add(st, (area * GRADIENT_SHARE) / stops.length, parentBase)) any = true
      if (any) painted = true
    }
    const bw = px(cs.borderTopWidth)
    if (bw > 0 && cs.borderTopStyle !== 'none') {
      if (add(cs.borderTopColor, 2 * (r.width + r.height) * bw, ownBase)) painted = true
    }
    let chars = 0
    for (const c of el.childNodes) if (c.nodeType === 3) chars += (c.textContent ?? '').trim().length
    if (chars) {
      const fs = parseFloat(cs.fontSize)
      if (fs > 0) out.fonts.push({ px: fs, weight: chars })
      add(cs.color, chars * fs * fs * 0.5, ownBase)
    }
    if (painted) {
      const rad = cs.borderTopLeftRadius.split(' ')[0]
      const raw = rad.endsWith('%') ? (parseFloat(rad) >= 50 ? 999 : NaN) : px(rad)
      // 짧은 변의 절반 이상이면 알약(Figma 쪽 규칙과 같음)
      const v = raw > 0 && raw < 999 && raw >= Math.min(r.width, r.height) / 2 ? 999 : raw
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
