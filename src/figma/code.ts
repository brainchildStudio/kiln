// Figma 플러그인 본체(Figma 쪽 샌드박스). 고른 레이어를 평범한 객체(FNode)로 옮겨 패널에 넘기고,
// 패널이 고른 레이어 id 를 받아 캔버스에서 선택한다. 계산과 화면은 패널(ui.ts)이 맡는다.
// 빌드: `pnpm figma:build` -> figma-plugin/dist/code.js
import type { FNode, FPaint } from '../profile/figmaSamples'
import { MAX_NODES } from '../profile/figmaSamples'
import type { FixItem, ToMain, ToUi } from './protocol'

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

// 확인 대상(뿌리) 레이어. 사용자가 고른 것만 바꾼다. 패널이 줄을 눌러 레이어를 골라도 대상은 그대로 둔다
let rootIds: string[] = []
let seq = 0
async function sendSelection() {
  const id = ++seq
  const nodes = (await Promise.all(rootIds.map((r) => figma.getNodeByIdAsync(r)))).filter((n: { removed?: boolean } | null) => n && !n.removed) as { id: string; name: string }[]
  if (id !== seq) return
  if (!nodes.length) return post({ type: 'selection', id, names: [], roots: [] })
  post({ type: 'reading', id, names: nodes.map((s) => s.name) })
  // 큰 프레임에서 패널이 먼저 「읽는 중」을 그리도록 한 박자 쉰다
  setTimeout(() => {
    if (id !== seq) return
    const budget = { left: MAX_NODES + 1 }
    const roots = nodes.map((s) => toF(s, budget)).filter((x): x is FNode => !!x)
    post({ type: 'selection', id, names: nodes.map((s) => s.name), roots })
  }, 0)
}

// 패널이 레이어를 고르면 selectionchange 가 다시 돌므로, 그 한 번은 대상을 바꾸지 않는다
let ignoreNext = false
figma.on('selectionchange', () => {
  if (ignoreNext) {
    ignoreNext = false
    return
  }
  rootIds = (figma.currentPage.selection as { id: string }[]).map((n) => n.id)
  void sendSelection()
})

// 대상 레이어를 고치는 동안에도 결과가 따라오게, 지금 페이지의 변경을 잠깐 모았다가 다시 읽는다
let timer = 0
const onNodeChange = () => {
  if (!rootIds.length) return
  clearTimeout(timer)
  timer = setTimeout(() => void sendSelection(), 500) as unknown as number
}
let page = figma.currentPage
page.on('nodechange', onNodeChange)
figma.on('currentpagechange', () => {
  page.off('nodechange', onNodeChange)
  page = figma.currentPage
  page.on('nodechange', onNodeChange)
  rootIds = (figma.currentPage.selection as { id: string }[]).map((n) => n.id)
  void sendSelection()
})

// ── 고치기 ──
const hex2 = (n: number) => Math.round(Math.min(255, Math.max(0, n * 255))).toString(16).padStart(2, '0')
const hexOfPaint = (c: { r: number; g: number; b: number }) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`.toUpperCase()
const rgbOf = (hex: string) => ({ r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 })
const has = (o: object, k: string) => k in o

/** 레이어 하나에 고치기 한 건. 바꿨으면 true. 변수에 묶인 칠은 이미 토큰이라 건드리지 않는다(skip) */
async function fixOne(n: any, it: FixItem): Promise<'changed' | 'skip' | 'none'> {
  if (it.kind === 'color') {
    let changed = false
    let skipped = false
    for (const key of ['fills', 'strokes']) {
      if (!has(n, key) || n[key] === figma.mixed || !Array.isArray(n[key])) continue
      let touched = false
      const next = n[key].map((p: { type: string; color?: { r: number; g: number; b: number }; boundVariables?: { color?: unknown } }) => {
        if (p.type !== 'SOLID' || !p.color || !it.from.includes(hexOfPaint(p.color))) return p
        if (p.boundVariables?.color) {
          skipped = true
          return p
        }
        touched = true
        return { ...p, color: rgbOf(it.to) }
      })
      if (touched) {
        n[key] = next
        changed = true
      }
    }
    return changed ? 'changed' : skipped ? 'skip' : 'none'
  }
  if (it.kind === 'radius') {
    if (!has(n, 'cornerRadius') || typeof n.cornerRadius !== 'number' || Math.round(n.cornerRadius) !== it.from) return 'none'
    if (n.boundVariables?.topLeftRadius) return 'skip'
    n.cornerRadius = it.to
    return 'changed'
  }
  if (it.kind === 'font') {
    if (n.type !== 'TEXT' || typeof n.fontSize !== 'number' || Math.round(n.fontSize) !== it.from) return 'none'
    if (n.boundVariables?.fontSize || n.textStyleId) return 'skip'
    for (const f of n.getRangeAllFontNames(0, n.characters.length)) await figma.loadFontAsync(f)
    n.fontSize = it.to
    return 'changed'
  }
  if (!has(n, 'layoutMode') || n.layoutMode === 'NONE') return 'none'
  let done: 'changed' | 'skip' | 'none' = 'none'
  for (const key of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'itemSpacing', 'counterAxisSpacing']) {
    if (typeof n[key] !== 'number' || Math.round(n[key]) !== it.from) continue
    if (n.boundVariables?.[key]) {
      if (done === 'none') done = 'skip'
      continue
    }
    n[key] = it.to
    done = 'changed'
  }
  return done
}

async function fix(items: FixItem[], doneText: string) {
  let changed = 0
  let skipped = 0
  for (const it of items) {
    for (const id of it.ids) {
      const n = await figma.getNodeByIdAsync(id)
      if (!n || n.removed) continue
      try {
        const r = await fixOne(n, it)
        if (r === 'changed') changed++
        else if (r === 'skip') skipped++
      } catch {
        skipped++
      }
    }
  }
  // 한 번의 ⌘Z 로 되돌아가게 끊는다
  figma.commitUndo()
  if (changed) figma.notify(doneText.replace('{n}', String(changed)))
  post({ type: 'fixed', changed, skipped })
}

figma.ui.onmessage = async (m: ToMain) => {
  if (m.type === 'refresh') void sendSelection()
  else if (m.type === 'ready') {
    post({ type: 'style', code: (await figma.clientStorage.getAsync(STYLE_KEY)) ?? '' })
    rootIds = (figma.currentPage.selection as { id: string }[]).map((n) => n.id)
    void sendSelection()
  } else if (m.type === 'save-style') {
    await figma.clientStorage.setAsync(STYLE_KEY, m.code)
  } else if (m.type === 'select') {
    const nodes = (await Promise.all(m.ids.map((id) => figma.getNodeByIdAsync(id)))).filter((n) => n && n.type !== 'PAGE' && n.type !== 'DOCUMENT')
    if (!nodes.length) return
    ignoreNext = true
    figma.currentPage.selection = nodes
    figma.viewport.scrollAndZoomIntoView(nodes)
    post({ type: 'selected', count: nodes.length })
  } else if (m.type === 'fix') {
    await fix(m.items, m.done)
  } else if (m.type === 'notify') {
    figma.notify(m.text)
  }
}
