import { describe, expect, test } from 'vitest'
import { CVD_KINDS, cvdFilter, cvdFilterId, cvdMatrix } from './cvd'

describe('색약 필터', () => {
  test('없음은 필터를 씌우지 않는다', () => {
    expect(cvdMatrix('none')).toBeNull()
    expect(cvdFilter('none')).toBeUndefined()
  })
  test('나머지는 5 x 4 행렬(값 20개)과 필터 이름을 준다', () => {
    for (const k of CVD_KINDS.filter((x) => x !== 'none')) {
      expect(cvdMatrix(k)!.split(' ')).toHaveLength(20)
      expect(cvdFilter(k)).toBe(`url(#${cvdFilterId(k)})`)
    }
  })
  test('종류마다 행렬이 다르고 알파 줄은 그대로', () => {
    const all = new Set(CVD_KINDS.filter((x) => x !== 'none').map((k) => cvdMatrix(k)))
    expect(all.size).toBe(4)
    expect(cvdMatrix('protan')!.endsWith('0 0 0 1 0')).toBe(true)
  })
  test('흰색은 흰색으로 남는다(행마다 합 1 근처)', () => {
    for (const k of ['protan', 'deutan', 'tritan', 'gray'] as const) {
      const v = cvdMatrix(k)!.split(' ').map(Number)
      for (const r of [0, 5, 10]) expect(v[r] + v[r + 1] + v[r + 2]).toBeCloseTo(1, 2)
    }
  })
})
