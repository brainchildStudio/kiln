import { describe, expect, test } from 'vitest'
import { cleanAudit, cleanError, cleanRects, cleanSamples, MAX_AUDIT_ITEMS, MAX_ERROR, MAX_FRAME_HEIGHT, MAX_RECTS, MAX_SAMPLES } from './frameMsg'

const item = { kind: 'contrast', el: 3, rect: [1, 2, 3, 4], tag: 'p', ratio: 2.5, need: 4.5 }
const report = { items: [item], truncated: false, skipped: 0, width: 390, theme: 'light', level: 'AA' }
const samples = { colors: [{ rgb: [10, 20, 30], weight: 5 }], radii: [8, 999], fonts: [{ px: 16, weight: 40 }], spacing: [4, 8] }

describe('cleanError', () => {
  test('글자만 받고 길이를 자른다', () => {
    expect(cleanError('boom')).toBe('boom')
    expect(cleanError('x'.repeat(MAX_ERROR + 500))).toHaveLength(MAX_ERROR)
  })
  test('글자가 아니거나 비면 버린다', () => {
    for (const v of [undefined, null, 5, {}, ['a'], '']) expect(cleanError(v)).toBeNull()
  })
})

describe('cleanRects', () => {
  const ok = { rects: { '0': [1, 2, 30, 40], '7': [0, 0, 5, 5] }, height: 640 }
  test('올바른 값은 그대로 받는다', () => {
    expect(cleanRects({ type: 'rects', ...ok })).toEqual(ok)
    expect(cleanRects({ rects: {}, height: 0 })).toEqual({ rects: {}, height: 0 })
  })
  test('rects 가 null, 배열, 글자, 숫자이면 버린다', () => {
    for (const v of [null, undefined, [], [[1, 2, 3, 4]], 'x', 5]) expect(cleanRects({ rects: v, height: 10 })).toBeNull()
  })
  test('메시지 자체가 객체가 아니면 버린다', () => {
    for (const v of [null, undefined, 3, 'x', []]) expect(cleanRects(v)).toBeNull()
  })
  test('값이 숫자 넷이 아니거나 숫자가 아니면 버린다', () => {
    expect(cleanRects({ ...ok, rects: { '0': [1, 2, 3] } })).toBeNull()
    expect(cleanRects({ ...ok, rects: { '0': [1, 2, 3, 4, 5] } })).toBeNull()
    expect(cleanRects({ ...ok, rects: { '0': ['1', 2, 3, 4] } })).toBeNull()
    expect(cleanRects({ ...ok, rects: { '0': null } })).toBeNull()
    expect(cleanRects({ ...ok, rects: { '0': { x: 1, y: 2, w: 3, h: 4 } } })).toBeNull()
  })
  test('NaN, Infinity 는 버린다', () => {
    expect(cleanRects({ ...ok, rects: { '0': [NaN, 2, 3, 4] } })).toBeNull()
    expect(cleanRects({ ...ok, rects: { '0': [1, 2, Infinity, 4] } })).toBeNull()
    expect(cleanRects({ ...ok, height: NaN })).toBeNull()
    expect(cleanRects({ ...ok, height: Infinity })).toBeNull()
  })
  test('높이는 유한수이고 0 이상 상한 이하여야 한다', () => {
    expect(cleanRects({ ...ok, height: -1 })).toBeNull()
    expect(cleanRects({ ...ok, height: '640' })).toBeNull()
    expect(cleanRects({ ...ok, height: undefined })).toBeNull()
    expect(cleanRects({ ...ok, height: MAX_FRAME_HEIGHT + 1 })).toBeNull()
    expect(cleanRects({ ...ok, height: MAX_FRAME_HEIGHT })?.height).toBe(MAX_FRAME_HEIGHT)
  })
  test('키가 너무 많으면 버린다', () => {
    const many = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i), [0, 0, 1, 1]]))
    expect(cleanRects({ rects: many(MAX_RECTS + 1), height: 10 })).toBeNull()
    expect(Object.keys(cleanRects({ rects: many(MAX_RECTS), height: 10 })!.rects)).toHaveLength(MAX_RECTS)
  })
  test('요소 번호가 아닌 키는 버린다', () => {
    expect(cleanRects({ ...ok, rects: JSON.parse('{"__proto__":[1,2,3,4]}') })).toBeNull()
    expect(cleanRects({ ...ok, rects: { a: [1, 2, 3, 4] } })).toBeNull()
  })
  test('모르는 칸과 배열 길이 밖은 복사하지 않는다', () => {
    const out = cleanRects({ ...ok, evil: '<img>', rects: { '1': [1, 2, 3, 4] } })
    expect(out).toEqual({ rects: { '1': [1, 2, 3, 4] }, height: 640 })
  })
})

describe('cleanSamples', () => {
  test('올바른 값은 그대로 받는다', () => {
    expect(cleanSamples(samples)).toEqual(samples)
  })
  test('숫자가 유한값이 아니면 버린다', () => {
    expect(cleanSamples({ ...samples, radii: [Infinity] })).toBeNull()
    expect(cleanSamples({ ...samples, spacing: [NaN] })).toBeNull()
    expect(cleanSamples({ ...samples, fonts: [{ px: 16, weight: Infinity }] })).toBeNull()
    expect(cleanSamples({ ...samples, colors: [{ rgb: [999, 0, 0], weight: 1 }] })).toBeNull()
    expect(cleanSamples({ ...samples, colors: [{ rgb: [1, 2], weight: 1 }] })).toBeNull()
  })
  test('숫자가 아닌 값과 모양이 다른 값은 버린다', () => {
    expect(cleanSamples({ ...samples, radii: ['8'] })).toBeNull()
    expect(cleanSamples({ ...samples, colors: 'x' })).toBeNull()
    expect(cleanSamples({ colors: [] })).toBeNull()
    for (const v of [null, undefined, 3, 'x', []]) expect(cleanSamples(v)).toBeNull()
  })
  test('배열은 상한까지만 받는다', () => {
    const out = cleanSamples({ ...samples, spacing: Array(MAX_SAMPLES + 1000).fill(4) })
    expect(out?.spacing).toHaveLength(MAX_SAMPLES)
  })
  test('모르는 칸은 버린다', () => {
    const out = cleanSamples({ ...samples, colors: [{ rgb: [1, 2, 3], weight: 1, evil: '<img>' }], extra: 1 })
    expect(out).toEqual({ ...samples, colors: [{ rgb: [1, 2, 3], weight: 1 }] })
  })
})

describe('cleanAudit', () => {
  test('올바른 보고는 받는다', () => {
    expect(cleanAudit(report)).toEqual(report)
    const noLevel = { ...report } as Record<string, unknown>
    delete noLevel.level
    expect(cleanAudit(noLevel)).toEqual(noLevel)
  })
  test('숫자는 유한값이어야 한다', () => {
    expect(cleanAudit({ ...report, width: Infinity })).toBeNull()
    expect(cleanAudit({ ...report, skipped: NaN })).toBeNull()
    expect(cleanAudit({ ...report, items: [{ ...item, rect: [1, 2, NaN, 4] }] })).toBeNull()
    expect(cleanAudit({ ...report, items: [{ ...item, ratio: Infinity }] })).toBeNull()
    expect(cleanAudit({ ...report, items: [{ ...item, el: 1.5 }] })).toBeNull()
  })
  test('종류, 테마, 단계가 목록 밖이면 버린다', () => {
    expect(cleanAudit({ ...report, items: [{ ...item, kind: 'x' }] })).toBeNull()
    expect(cleanAudit({ ...report, theme: 'blue' })).toBeNull()
    expect(cleanAudit({ ...report, level: 'AAAA' })).toBeNull()
    expect(cleanAudit({ ...report, items: 'x' })).toBeNull()
    for (const v of [null, undefined, 1, 'x', []]) expect(cleanAudit(v)).toBeNull()
  })
  test('항목은 상한까지만 받고 넘치면 잘렸다고 표시한다', () => {
    const out = cleanAudit({ ...report, items: Array(MAX_AUDIT_ITEMS + 10).fill(item) })
    expect(out?.items).toHaveLength(MAX_AUDIT_ITEMS)
    expect(out?.truncated).toBe(true)
  })
  test('태그 이름은 길이를 자르고 모르는 칸은 버린다', () => {
    const out = cleanAudit({ ...report, items: [{ ...item, tag: 'x'.repeat(500), evil: 1 }] })
    expect(out?.items[0].tag).toHaveLength(40)
    expect(out?.items[0]).not.toHaveProperty('evil')
  })
})
