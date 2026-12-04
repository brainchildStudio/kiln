import { describe, expect, it } from 'vitest'
import { clusterPins, MERGE_PX, pinSize, placePins, type PinInput, type Rect } from './pins'

const f = (n: number, el: number, severity = 'error', ruleId = 'r'): PinInput => ({ n, el, severity, ruleId })

describe('clusterPins', () => {
  const rects: Record<string, Rect> = { 1: [0, 100, 200, 30], 2: [50, 104, 156, 30], 3: [0, 300, 100, 20] }
  it('같은 요소 위반은 한 무더기, 모서리가 12px 안인 요소도 합친다', () => {
    const cs = clusterPins([f(1, 1), f(2, 1), f(3, 2), f(4, 3)], rects, null)
    expect(cs).toHaveLength(2)
    expect(cs[0].members.map((m) => m.n)).toEqual([1, 2, 3])
    expect(MERGE_PX).toBe(12)
  })
  it('대표는 초점, 없으면 열린 규칙, 없으면 오류 먼저 번호 순', () => {
    const fs = [f(1, 1, 'warn'), f(2, 1, 'error', 'a'), f(3, 1, 'error', 'b')]
    expect(clusterPins(fs, rects, null)[0].rep.n).toBe(2)
    expect(clusterPins(fs, rects, null, 'b')[0].rep.n).toBe(3)
    expect(clusterPins(fs, rects, 1, 'b')[0].rep.n).toBe(1)
  })
  it('사각형이 없는 요소와 el 이 없는 위반은 뺀다', () => {
    expect(clusterPins([f(1, 9), { n: 2, el: null, severity: 'error', ruleId: 'r' }], rects, null)).toEqual([])
  })
})

describe('placePins', () => {
  it('핀은 요소 위쪽 바깥에 놓이고 프레임 안에 든다', () => {
    const rects: Record<string, Rect> = { 1: [20, 100, 300, 40], 2: [20, 0, 390, 20] }
    const ps = placePins(clusterPins([f(1, 1), f(2, 2)], rects, null), 390, 500)
    for (const p of ps) {
      expect(p.x).toBeGreaterThanOrEqual(2)
      expect(p.x + p.w).toBeLessThanOrEqual(388)
      expect(p.y).toBeGreaterThanOrEqual(2)
    }
    expect(ps[0].y + ps[0].h).toBeLessThanOrEqual(104)
  })
  it('무더기끼리 겹치지 않는다', () => {
    const rects: Record<string, Rect> = {}
    const fs: PinInput[] = []
    for (let i = 1; i <= 8; i++) {
      rects[i] = [20, 30 + i * 14, 340 - (i % 3) * 20, 12]
      fs.push(f(i, i), f(i + 20, i))
    }
    const ps = placePins(clusterPins(fs, rects, null, undefined, -1), 390, 400)
    for (let a = 0; a < ps.length; a++)
      for (let b = a + 1; b < ps.length; b++) {
        const A = ps[a], B = ps[b]
        const overlap = A.x < B.x + B.w && B.x < A.x + A.w && A.y < B.y + B.h && B.y < A.y + A.h
        expect(overlap, `${A.key}/${B.key}`).toBe(false)
      }
  })
  it('오른쪽 자리가 막히면 같은 변을 따라 왼쪽으로 민다', () => {
    const rects: Record<string, Rect> = { 1: [20, 100, 300, 40], 2: [20, 100, 300, 40] }
    const ps = placePins(clusterPins([f(1, 1), f(2, 2)], rects, null, undefined, -1), 390, 400)
    expect(ps[1].x).toBeLessThan(ps[0].x)
  })
  it('무더기 크기에 +n 꼬리가 반영된다', () => {
    const one = clusterPins([f(1, 1)], { 1: [0, 50, 10, 10] }, null)[0]
    const many = clusterPins([f(1, 1), f(2, 1), f(3, 1)], { 1: [0, 50, 10, 10] }, null)[0]
    expect(pinSize(many)[0]).toBeGreaterThan(pinSize(one)[0])
  })
})
