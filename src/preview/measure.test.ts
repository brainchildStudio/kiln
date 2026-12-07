import { describe, expect, test } from 'vitest'
import { contrastNeed, contrastRatio, contrastShort, flatten, isLargeText, over, overflowCulprits, parseRgb, withoutStatic, type AuditItem } from './measure'

describe('실측 계산', () => {
  test('rgb 를 읽는다', () => {
    expect(parseRgb('rgb(10, 20, 30)')).toEqual([10, 20, 30, 1])
    expect(parseRgb('rgba(10, 20, 30, 0.5)')).toEqual([10, 20, 30, 0.5])
    expect(parseRgb('rgb(10 20 30 / 50%)')).toEqual([10, 20, 30, 0.5])
    expect(parseRgb('oklch(0.5 0.1 200)')).toBeNull()
  })
  test('대비: 검정 대 흰색 21, 같은 색 1, #777 대 흰색은 4.5 아래', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 1)
    expect(contrastRatio([9, 9, 9], [9, 9, 9])).toBe(1)
    expect(contrastRatio([119, 119, 119], [255, 255, 255])).toBeLessThan(4.5)
    expect(contrastRatio([118, 118, 118], [255, 255, 255])).toBeGreaterThanOrEqual(4.5)
  })
  test('반투명 글자는 바탕 위에서 섞은 색으로 잰다', () => {
    const c = over([0, 0, 0, 0.5], [255, 255, 255])
    expect(c.map(Math.round)).toEqual([128, 128, 128])
    expect(flatten([[0, 0, 0, 0.5]], [255, 255, 255]).map(Math.round)).toEqual([128, 128, 128])
  })
  test('큰 글자는 24px, 굵은 18.66px 부터 3:1', () => {
    expect(isLargeText(24, 400)).toBe(true)
    expect(isLargeText(19, 700)).toBe(true)
    expect(isLargeText(19, 400)).toBe(false)
    expect(contrastNeed(16, 400)).toBe(4.5)
    expect(contrastNeed(30, 400)).toBe(3)
  })
  test('가로 넘침의 원인은 부모는 폭 안, 자기는 밖인 요소', () => {
    const r = overflowCulprits(
      [
        { rect: [0, 0, 500, 40], parentRight: 0 },
        { rect: [10, 0, 600, 40], parentRight: 500 },
        { rect: [10, 0, 100, 40], parentRight: 300 },
      ],
      390,
    )
    expect(r).toHaveLength(1)
    expect(r[0].rect[2]).toBe(500)
  })
  test('정적 점검이 이미 잡은 요소의 실측은 뺀다', () => {
    const items: AuditItem[] = [
      { kind: 'contrast', el: 3, rect: [0, 0, 1, 1], tag: 'p', ratio: 2, need: 4.5 },
      { kind: 'contrast', el: 4, rect: [0, 0, 1, 1], tag: 'p', ratio: 2, need: 4.5 },
      { kind: 'target', el: 3, rect: [0, 0, 1, 1], tag: 'button', size: [20, 20] },
      { kind: 'overflow', el: 3, rect: [0, 0, 1, 1], tag: 'div' },
    ]
    const left = withoutStatic(items, [{ ruleId: 'contrast/aa', el: 3 }])
    expect(left.map((i) => `${i.kind}:${i.el}`)).toEqual(['contrast:4', 'target:3', 'overflow:3'])
  })
})

describe('대비 기준 단계 AA, AAA', () => {
  test('본문과 큰 글자의 기준', () => {
    expect(contrastNeed(16, 400)).toBe(4.5)
    expect(contrastNeed(16, 400, 'AA')).toBe(4.5)
    expect(contrastNeed(24, 400)).toBe(3)
    expect(contrastNeed(16, 400, 'AAA')).toBe(7)
    expect(contrastNeed(24, 400, 'AAA')).toBe(4.5)
    expect(contrastNeed(18.66, 700, 'AAA')).toBe(4.5)
  })
  test('경계값: 기준과 같으면 통과, 0.01 모자라면 걸린다', () => {
    expect(contrastShort(4.5, 4.5)).toBe(false)
    expect(contrastShort(4.49, 4.5)).toBe(true)
    expect(contrastShort(7, 7)).toBe(false)
    expect(contrastShort(6.99, 7)).toBe(true)
  })
  test('같은 대비가 AA 는 통과하고 AAA 는 걸린다', () => {
    const r = contrastRatio([118, 118, 118], [255, 255, 255]) // 약 4.54
    expect(contrastShort(r, contrastNeed(16, 400, 'AA'))).toBe(false)
    expect(contrastShort(r, contrastNeed(16, 400, 'AAA'))).toBe(true)
  })
})
