// 렌더 실측 점검. 미리보기 iframe 안에서 돌고, 실제로 그려진 값(getComputedStyle, 요소 크기)을 잰다.
// 정적 점검(코드를 읽는 규칙)과 달리 토큰, 클래스, 폭이 풀린 결과를 본다. 순수 계산은 시험하고, DOM 을 읽는 auditDom 은 브라우저에서 확인한다.

export type Rgba = [number, number, number, number]
export type Rect = [number, number, number, number]

export type AuditKind = 'contrast' | 'target' | 'overflow'
export interface AuditItem {
  kind: AuditKind
  /** 미리보기 요소 번호(data-kiln-el). 요소 자신에게 번호가 없으면 null */
  el: number | null
  rect: Rect
  tag: string
  /** contrast: 실측 대비와 기준(4.5, 큰 글자는 3) */
  ratio?: number
  need?: number
  /** target: 실제 렌더 크기 */
  size?: [number, number]
}
export interface AuditReport {
  items: AuditItem[]
  /** 요소가 상한을 넘어 앞쪽만 쟀음 */
  truncated: boolean
  /** 바탕이 그라데이션, 이미지, 또는 알 수 없어 건너뛴 글자 요소 수 */
  skipped: number
  /** 잰 때의 폭과 테마와 대비 기준 단계 */
  width: number
  theme: 'light' | 'dark'
  /** 없으면 AA(단계가 생기기 전 측정) */
  level?: ContrastLevel
}

export const MAX_ELEMENTS = 1500
export const TARGET_MIN = 44

const lin = (v: number) => {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
export const luminance = ([r, g, b]: Rgba | [number, number, number]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)

export function contrastRatio(fg: [number, number, number], bg: [number, number, number]): number {
  const a = luminance(fg)
  const b = luminance(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** rgb(), rgba() 꼴(쉼표, 공백 모두). 다른 색 표기(oklch 등)는 null 이라 호출하는 쪽이 따로 푼다 */
export function parseRgb(css: string): Rgba | null {
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i.exec(css.trim())
  if (!m) return null
  const a = m[4] === undefined ? 1 : m[5] ? Number(m[4]) / 100 : Number(m[4])
  return [Number(m[1]), Number(m[2]), Number(m[3]), a]
}

/** 투명한 색 fg 를 불투명한 바탕 위에 올린 색 */
export function over(fg: Rgba, bg: [number, number, number]): [number, number, number] {
  const a = fg[3]
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)]
}

/** WCAG 의 큰 글자: 24px 이상, 또는 굵은 18.66px(14pt) 이상 */
export const isLargeText = (px: number, weight: number) => px >= 24 || (px >= 18.66 && weight >= 700)

/** 대비 기준 단계: AA(본문 4.5, 큰 글자 3)와 AAA(본문 7, 큰 글자 4.5) */
export type ContrastLevel = 'AA' | 'AAA'
export const CONTRAST_LEVELS: ContrastLevel[] = ['AA', 'AAA']
export const contrastNeed = (px: number, weight: number, level: ContrastLevel = 'AA') => {
  const large = isLargeText(px, weight)
  return level === 'AAA' ? (large ? 4.5 : 7) : large ? 3 : 4.5
}
/** 실측 대비가 기준에 모자란가(소수 둘째 자리 반올림 오차 0.005 는 봐줌) */
export const contrastShort = (ratio: number, need: number) => ratio + 0.005 < need

/** 바탕 층(위에서 아래 순서의 반투명 층들)과 맨 아래 불투명 색을 합친 바탕색 */
export function flatten(layers: Rgba[], base: [number, number, number]): [number, number, number] {
  let c = base
  for (let i = layers.length - 1; i >= 0; i--) c = over(layers[i], c)
  return c
}

/** 바탕색: 조상으로 올라가며 첫 불투명 배경까지 합친다. 중간에 이미지, 그라데이션이 있으면(ignoreImage 가 아닐 때) 판단 불가 null */
export function backdropColor(el: Element, style: (e: Element) => CSSStyleDeclaration, resolve: (css: string) => Rgba | null, canvas: [number, number, number] | null, ignoreImage = false): [number, number, number] | null {
  const layers: Rgba[] = []
  for (let n: Element | null = el; n; n = n.parentElement) {
    const cs = style(n)
    if (!ignoreImage && cs.backgroundImage !== 'none') return null
    const c = resolve(cs.backgroundColor)
    if (c && c[3] >= 0.99) return flatten(layers, [c[0], c[1], c[2]])
    if (c && c[3] > 0) layers.push(c)
  }
  return canvas ? flatten(layers, canvas) : null
}

/** 넘치는 요소 중 원인으로 볼 것: 부모는 폭 안에 있는데 자기는 벗어난 것 */
export function overflowCulprits<T extends { rect: Rect; parentRight: number }>(items: T[], clientWidth: number, limit = 6): T[] {
  return items.filter((i) => i.rect[0] + i.rect[2] > clientWidth + 1 && i.parentRight <= clientWidth + 1).slice(0, limit)
}

/** 정적 점검에서 이미 잡힌 요소의 실측은 뺀다: 같은 요소(el)에 같은 종류의 열린 위반이 있을 때 */
export const STATIC_RULE_OF: Record<AuditKind, string | null> = { contrast: 'contrast/aa', target: 'touch/min-44', overflow: null }
export function withoutStatic(items: AuditItem[], open: { ruleId: string; el: number | null }[]): AuditItem[] {
  return items.filter((i) => {
    const rule = STATIC_RULE_OF[i.kind]
    return !(rule && i.el !== null && open.some((f) => f.ruleId === rule && f.el === i.el))
  })
}

const INTERACTIVE = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=checkbox],[role=switch],[role=tab],[role=menuitem],[role=radio],[tabindex]:not([tabindex="-1"])'

export interface AuditEnv {
  /** CSS 색 문자열을 sRGB 로. 못 풀면 null */
  resolve: (css: string) => Rgba | null
  /** 바탕이 투명하게 끝날 때 쓸 캔버스 색. null 이면 판단 불가로 건너뜀 */
  canvas: [number, number, number] | null
  theme: 'light' | 'dark'
  /** 대비 기준 단계. 없으면 AA */
  level?: ContrastLevel
}

const isHidden = (cs: CSSStyleDeclaration) => {
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || Number(cs.opacity) === 0) return true
  return false
}

/** 문서 안을 재서 어긋남 목록을 만든다. 요소 수가 MAX_ELEMENTS 를 넘으면 앞쪽만 잰다 */
export function auditDom(doc: Document, env: AuditEnv): AuditReport {
  const win = doc.defaultView!
  const styles = new Map<Element, CSSStyleDeclaration>()
  const style = (el: Element) => {
    let s = styles.get(el)
    if (!s) styles.set(el, (s = win.getComputedStyle(el)))
    return s
  }
  const all = Array.from(doc.body.querySelectorAll('*')).filter((e) => e.namespaceURI === 'http://www.w3.org/1999/xhtml' && !/^(SCRIPT|STYLE|LINK|META|NOSCRIPT)$/.test(e.tagName))
  const truncated = all.length > MAX_ELEMENTS
  const els = truncated ? all.slice(0, MAX_ELEMENTS) : all
  const items: AuditItem[] = []
  let skipped = 0
  const sx = win.scrollX
  const sy = win.scrollY
  const rectOf = (el: Element): Rect => {
    const r = el.getBoundingClientRect()
    return [Math.round(r.left + sx), Math.round(r.top + sy), Math.round(r.width), Math.round(r.height)]
  }
  const elNo = (el: Element) => {
    const v = (el as HTMLElement).dataset?.kilnEl
    return v === undefined ? null : Number(v)
  }

  const backdrop = (el: Element) => backdropColor(el, style, env.resolve, env.canvas)

  const seenTarget = new Set<Element>()
  const rects: { el: Element; rect: Rect; parentRight: number }[] = []
  for (const el of els) {
    const cs = style(el)
    if (isHidden(cs)) continue
    const rect = rectOf(el)
    if (rect[2] === 0 || rect[3] === 0) continue
    const parent = el.parentElement
    rects.push({ el, rect, parentRight: parent && parent !== doc.body ? rectOf(parent)[0] + rectOf(parent)[2] : 0 })

    // (a) 글자색 대 바탕색
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && /\S/.test(n.textContent ?? ''))
    if (own && !el.closest(':disabled,[aria-disabled=true]') && cs.backgroundClip !== 'text' && cs.getPropertyValue('-webkit-background-clip') !== 'text') {
      const fg = env.resolve(cs.color)
      const bg = backdrop(el)
      if (!fg || !bg) skipped++
      else {
        const px = parseFloat(cs.fontSize)
        const need = contrastNeed(px, Number(cs.fontWeight) || 400, env.level)
        const ratio = contrastRatio(fg[3] < 1 ? over(fg, bg) : [fg[0], fg[1], fg[2]], bg)
        if (contrastShort(ratio, need)) items.push({ kind: 'contrast', el: elNo(el), rect, tag: el.tagName.toLowerCase(), ratio: Math.round(ratio * 100) / 100, need })
      }
    }

    // (b) 누르는 요소의 렌더 크기
    if (el.matches(INTERACTIVE) && !seenTarget.has(el) && !(el.tagName === 'A' && cs.display === 'inline') && !el.closest(':disabled')) {
      seenTarget.add(el)
      // 체크칸, 라디오는 그것을 감싼 label 이 누르는 영역이다
      const box = el.matches('input[type=checkbox],input[type=radio]') ? (el.closest('label') ?? el) : el
      const r = box === el ? rect : rectOf(box)
      if (Math.round(r[2]) < TARGET_MIN || Math.round(r[3]) < TARGET_MIN) items.push({ kind: 'target', el: elNo(el), rect: r, tag: el.tagName.toLowerCase(), size: [r[2], r[3]] })
    }
  }

  // (c) 지금 폭에서 가로 넘침
  const root = doc.documentElement
  if (root.scrollWidth > root.clientWidth + 1) {
    const found = overflowCulprits(rects, root.clientWidth)
    if (found.length) for (const f of found) items.push({ kind: 'overflow', el: elNo(f.el), rect: f.rect, tag: f.el.tagName.toLowerCase(), size: [f.rect[2], f.rect[3]] })
    else items.push({ kind: 'overflow', el: null, rect: [0, 0, root.scrollWidth, 0], tag: 'html', size: [root.scrollWidth, root.clientWidth] })
  }
  return { items, truncated, skipped, width: root.clientWidth, theme: env.theme, level: env.level ?? 'AA' }
}
