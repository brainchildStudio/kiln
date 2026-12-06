// Figma 플러그인 본체(Figma 쪽 샌드박스). 고른 레이어를 평범한 객체(FNode)로 옮겨 패널에 넘기고,
// 패널이 고른 레이어 id 를 받아 캔버스에서 선택한다. 계산과 화면은 패널(ui.ts)이 맡는다.
// 빌드: `pnpm figma:build` -> figma-plugin/dist/code.js
import type { FNode, FPaint } from '../profile/figmaSamples'
import { MAX_NODES } from '../profile/figmaSamples'
import type { ToMain, ToUi } from './protocol'

// Figma 타입 묶음을 들이지 않고 쓰는 만큼만 둔다
declare const figma: any
declare const __html__: string

const STYLE_KEY = 'kiln-style-code'

figma.showUI(__html__, { width: 360, height: 620, themeColors: true })

const post = (m: ToUi) => figma.ui.postMessage(m)
const mixedOr = <T>(v: T): T | 'mixed' => (v === figma.mixed ? 'mixed' : v)

const paints = (ps: unknown): FPaint[] | 'mixed' | undefined => {
  if (ps === figma.mixed) return 'mixed'
  if (!Array.isArray(ps)) return undefined
  return ps.map((p: { type: string; visible?: boolean; opacity?: number; color?: { r: number; g: number; b: number } }) => ({ type: p.type, visible: p.visible, opacity: p.opacity, color: p.color ? { r: p.color.r, g: p.color.g, b: p.color.b } : undefined }))
}

function toF(n: any, budget: { left: number }): FNode | null {
  if (budget.left <= 0) return null
  budget.left--
  const o: FNode = { id: n.id, type: n.type, visible: n.visible }
  if ('width' in n) {
    o.width = n.width
    o.height = n.height
  }
  if ('fills' in n) o.fills = paints(n.fills)
  if ('strokes' in n) o.strokes = paints(n.strokes)
  if ('strokeWeight' in n) o.strokeWeight = mixedOr(n.strokeWeight)
  if ('cornerRadius' in n) o.cornerRadius = mixedOr(n.cornerRadius)
  if (n.type === 'TEXT') {
    o.characters = n.characters
    o.fontSize = mixedOr(n.fontSize)
  }
  if ('layoutMode' in n) {
    o.layoutMode = n.layoutMode
    o.paddingTop = n.paddingTop
    o.paddingRight = n.paddingRight
    o.paddingBottom = n.paddingBottom
    o.paddingLeft = n.paddingLeft
    o.itemSpacing = n.itemSpacing
    o.counterAxisSpacing = n.counterAxisSpacing
  }
  if ('children' in n && n.visible !== false) {
    const kids: FNode[] = []
    for (const c of n.children) {
      const k = toF(c, budget)
      if (k) kids.push(k)
      if (budget.left <= 0) break
    }
    o.children = kids
  }
  return o
}

let seq = 0
function sendSelection() {
  const sel = figma.currentPage.selection as { id: string; name: string }[]
  const id = ++seq
  if (!sel.length) return post({ type: 'selection', id, names: [], roots: [] })
  post({ type: 'reading', id, names: sel.map((s) => s.name) })
  // 큰 프레임에서 패널이 먼저 「읽는 중」을 그리도록 한 박자 쉰다
  setTimeout(() => {
    if (id !== seq) return
    const budget = { left: MAX_NODES + 1 }
    const roots = sel.map((s) => toF(s, budget)).filter((x): x is FNode => !!x)
    post({ type: 'selection', id, names: sel.map((s) => s.name), roots })
  }, 0)
}

// 패널이 레이어를 고르면 selectionchange 가 다시 돌아 결과가 바뀌므로, 그 한 번은 넘긴다
let ignoreNext = false
figma.on('selectionchange', () => {
  if (ignoreNext) {
    ignoreNext = false
    return
  }
  sendSelection()
})

// 고른 프레임을 고치는 동안에도 결과가 따라오게, 지금 페이지의 변경을 잠깐 모았다가 다시 읽는다
let timer = 0
const onNodeChange = () => {
  if (!(figma.currentPage.selection as unknown[]).length) return
  clearTimeout(timer)
  timer = setTimeout(sendSelection, 500) as unknown as number
}
let page = figma.currentPage
page.on('nodechange', onNodeChange)
figma.on('currentpagechange', () => {
  page.off('nodechange', onNodeChange)
  page = figma.currentPage
  page.on('nodechange', onNodeChange)
  sendSelection()
})

figma.ui.onmessage = async (m: ToMain) => {
  if (m.type === 'refresh') sendSelection()
  else if (m.type === 'ready') {
    post({ type: 'style', code: (await figma.clientStorage.getAsync(STYLE_KEY)) ?? '' })
    sendSelection()
  } else if (m.type === 'save-style') {
    await figma.clientStorage.setAsync(STYLE_KEY, m.code)
  } else if (m.type === 'select') {
    const nodes = (await Promise.all(m.ids.map((id) => figma.getNodeByIdAsync(id)))).filter((n) => n && n.type !== 'PAGE' && n.type !== 'DOCUMENT')
    if (!nodes.length) return
    ignoreNext = true
    figma.currentPage.selection = nodes
    figma.viewport.scrollAndZoomIntoView(nodes)
    post({ type: 'selected', count: nodes.length })
  } else if (m.type === 'notify') {
    figma.notify(m.text)
  }
}

