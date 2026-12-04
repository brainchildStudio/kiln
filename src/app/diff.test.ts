import { expect, test } from 'vitest'
import { lineDiff } from './diff'
import { ago } from './time'

test('줄 비교', () => {
  const d = lineDiff(['a', 'b', 'c'], ['a', 'x', 'c'])
  expect(d.map((l) => l.k + l.s)).toEqual(['ctxa', 'delb', 'addx', 'ctxc'])
})

test('고친 때 표기', () => {
  const now = new Date(2026, 11, 4, 12, 0).getTime()
  expect(ago(now - 30_000, now)).toBe('방금')
  expect(ago(now - 12 * 60_000, now)).toBe('12분 전')
  expect(ago(now - 3 * 3600_000, now)).toBe('3시간 전')
  expect(ago(new Date(2026, 11, 3, 9, 0).getTime(), now)).toBe('어제')
  expect(ago(new Date(2026, 10, 29, 9, 0).getTime(), now)).toBe('11월 29일')
})
