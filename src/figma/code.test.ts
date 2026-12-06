// 플러그인 본체(code.ts)를 가짜 figma 객체 위에서 돌려, 선택 읽기와 고치기를 확인한다
import { beforeAll, describe, expect, test } from 'vitest'
import type { ToUi } from './protocol'

const mixed = Symbol('mixed')
const rgb = (hex: string) => ({ r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 })
const solid = (hex: string, extra: object = {}) => [{ type: 'SOLID', visible: true, opacity: 1, color: rgb(hex), ...extra }]

type N = Record<string, unknown> & { id: string; children?: N[] }
const nodes = new Map<string, N>()
const add = (n: N): N => {
  nodes.set(n.id, n)
  n.children?.forEach(add)
  return n
}
const loaded: unknown[] = []
const sent: ToUi[] = []
const handlers: Record<string, (() => void)[]> = {}
let onmessage: (m: unknown) => Promise<void> = async () => {}
let undoCuts = 0

const text = add({ id: 't', type: 'TEXT', visible: true, width: 200, height: 20, characters: '로그인', fontSize: 13, fontName: { family: 'Inter', style: 'Regular' }, fills: solid('#8B93A1'), getRangeAllFontNames: () => [{ family: 'Inter', style: 'Regular' }] })
const bound = add({ id: 'v', type: 'RECTANGLE', visible: true, width: 100, height: 40, fills: solid('#4A7BE0', { boundVariables: { color: { id: 'x' } } }), cornerRadius: 10 })
const btn = add({ id: 'b', type: 'RECTANGLE', visible: true, width: 300, height: 44, fills: solid('#4A7BE0'), strokes: solid('#4A7BE0'), strokeWeight: 1, cornerRadius: 10 })
const root = add({ id: 'r', type: 'FRAME', name: '홈', visible: true, width: 390, height: 844, fills: solid('#FFFFFF'), cornerRadius: 0, layoutMode: 'VERTICAL', paddingTop: 24, paddingBottom: 24, paddingLeft: 18, paddingRight: 18, itemSpacing: 10, counterAxisSpacing: 0, children: [btn, bound, text] })

const page = { selection: [] as N[], on: (e: string, f: () => void) => (handlers['page:' + e] ??= []).push(f), off: () => {} }

beforeAll(async () => {
  ;(globalThis as Record<string, unknown>).__html__ = ''
  ;(globalThis as Record<string, unknown>).figma = {
    mixed,
    currentPage: page,
    showUI: () => {},
    ui: {
      postMessage: (m: ToUi) => sent.push(m),
      set onmessage(f: (m: unknown) => Promise<void>) {
        onmessage = f
      },
    },
    on: (e: string, f: () => void) => (handlers[e] ??= []).push(f),
    getNodeByIdAsync: async (id: string) => nodes.get(id) ?? null,
    clientStorage: { getAsync: async () => '', setAsync: async () => {} },
    viewport: { scrollAndZoomIntoView: () => {} },
    notify: () => {},
    commitUndo: () => undoCuts++,
    loadFontAsync: async (f: unknown) => loaded.push(f),
  }
  await import('./code')
})

const tick = () => new Promise((r) => setTimeout(r, 5))

describe('플러그인 본체', () => {
  test('고른 프레임을 읽어 넘긴다', async () => {
    page.selection = [root]
    handlers.selectionchange.forEach((f) => f())
    await tick()
    const last = sent.filter((m) => m.type === 'selection').pop()
    expect(last && last.type === 'selection' && last.roots[0].children?.length).toBe(3)
  })

  test('줄을 눌러 레이어를 골라도 확인 대상은 그대로', async () => {
    await onmessage({ type: 'select', ids: ['b'] })
    page.selection = [btn]
    handlers.selectionchange.forEach((f) => f())
    await onmessage({ type: 'refresh' })
    await tick()
    const last = sent.filter((m) => m.type === 'selection').pop()
    expect(last && last.type === 'selection' && last.names).toEqual(['홈'])
  })

  test('고치기: 색(칠과 선), 모서리, 글자, 간격. 변수에 묶인 칠은 그대로', async () => {
    sent.length = 0
    await onmessage({
      type: 'fix',
      done: '{n}',
      items: [
        { kind: 'color', ids: ['b', 'v'], from: ['#4A7BE0'], to: '#3F72D6' },
        { kind: 'radius', ids: ['b', 'v'], from: 10, to: 8 },
        { kind: 'font', ids: ['t'], from: 13, to: 14 },
        { kind: 'space', ids: ['r'], from: 18, to: 20 },
        { kind: 'space', ids: ['r'], from: 10, to: 12 },
      ],
    })
    const near = (c: { r: number; g: number; b: number }, hex: string) => Object.values(rgb(hex)).every((v, i) => Math.abs(v - [c.r, c.g, c.b][i]) < 1e-6)
    expect(near((btn.fills as { color: { r: number; g: number; b: number } }[])[0].color, '#3F72D6')).toBe(true)
    expect(near((btn.strokes as { color: { r: number; g: number; b: number } }[])[0].color, '#3F72D6')).toBe(true)
    expect(near((bound.fills as { color: { r: number; g: number; b: number } }[])[0].color, '#4A7BE0')).toBe(true)
    expect([btn.cornerRadius, bound.cornerRadius]).toEqual([8, 8])
    expect(text.fontSize).toBe(14)
    expect(loaded).toHaveLength(1)
    expect([root.paddingLeft, root.paddingRight, root.paddingTop, root.itemSpacing]).toEqual([20, 20, 24, 12])
    expect(undoCuts).toBe(1)
    // b 색, b·v 모서리, t 글자, r 간격 두 건 = 6 바꿈. v 색은 변수라 1 건 남김
    expect(sent.find((m) => m.type === 'fixed')).toEqual({ type: 'fixed', changed: 6, skipped: 1 })
  })
})
