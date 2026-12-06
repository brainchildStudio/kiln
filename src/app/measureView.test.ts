import { describe, expect, it } from 'vitest'
import type { AuditItem, AuditReport } from '../preview/measure'
import { darkOnlyOf, itemKey, measureViewOf } from './measureView'

const c = (el: number | null, ratio = 2): AuditItem => ({ kind: 'contrast', el, rect: [el ?? 0, 0, 10, 10], tag: 'p', ratio, need: 4.5 })
const tg = (el: number): AuditItem => ({ kind: 'target', el, rect: [el, 0, 20, 20], tag: 'button', size: [20, 20] })
const rep = (theme: 'light' | 'dark', items: AuditItem[], extra: Partial<AuditReport> = {}): AuditReport => ({ items, truncated: false, skipped: 0, width: 390, theme, ...extra })

describe('darkOnlyOf', () => {
  it('어두운 모드에만 있는 대비 문제만 남긴다', () => {
    const light = rep('light', [c(1), tg(2)])
    const dark = rep('dark', [c(1), c(3), tg(2), tg(4)])
    expect(darkOnlyOf(light, dark).map((i) => i.el)).toEqual([3])
  })
  it('요소 번호가 없으면 자리로 가른다', () => {
    expect(darkOnlyOf(rep('light', [c(null)]), rep('dark', [c(null)]))).toEqual([])
  })
})

describe('measureViewOf', () => {
  it('측정이 하나도 없으면 null', () => {
    expect(measureViewOf(undefined, undefined, 'light', [])).toBeNull()
  })
  it('정적 점검이 이미 잡은 요소는 뺀다', () => {
    const v = measureViewOf(rep('light', [c(1), c(2), tg(3)]), undefined, 'light', [{ ruleId: 'contrast/aa', el: 1 }, { ruleId: 'touch/min-44', el: 9 }])!
    expect(v.items.map((i) => `${i.kind}${i.el}`)).toEqual(['contrast2', 'target3'])
    expect(v.darkOnly).toBeNull()
  })
  it('밝은 모드에서는 어두운 모드 전용을 따로 담고 캔버스 핀에는 넣지 않는다', () => {
    const v = measureViewOf(rep('light', [c(1)]), rep('dark', [c(1), c(3)]), 'light', [])!
    expect(v.items.map((i) => i.el)).toEqual([1])
    expect(v.darkOnly!.map((i) => i.el)).toEqual([3])
    expect(v.pins.map((i) => i.el)).toEqual([1])
  })
  it('어두운 모드에서는 전용 항목을 일반 목록에서 빼고 핀에는 넣는다', () => {
    const v = measureViewOf(rep('light', [c(1)]), rep('dark', [c(1), c(3), tg(5)]), 'dark', [])!
    expect(v.items.map((i) => `${i.kind}${i.el}`)).toEqual(['contrast1', 'target5'])
    expect(v.darkOnly!.map((i) => i.el)).toEqual([3])
    expect(v.pins.map(itemKey)).toHaveLength(3)
  })
  it('밝은 모드 실측이 없으면 비교하지 않는다', () => {
    const v = measureViewOf(undefined, rep('dark', [c(3)], { truncated: true, skipped: 2 }), 'dark', [])!
    expect(v.darkOnly).toBeNull()
    expect(v.items).toHaveLength(1)
    expect(v.truncated).toBe(true)
    expect(v.skipped).toBe(2)
  })
})
