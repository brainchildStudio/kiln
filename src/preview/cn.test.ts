import { describe, expect, test } from 'vitest'
import { clsx, cn, twMerge } from './cn'

describe('clsx', () => {
  test('문자열, 배열, 객체, 거짓 값', () => {
    expect(clsx('a', ['b', ['c']], { d: true, e: false }, null, undefined, false, 0, 'f')).toBe('a b c d f')
  })
})
describe('twMerge', () => {
  test('같은 그룹은 뒤 것이 이긴다', () => {
    expect(twMerge('p-2 p-4')).toBe('p-4')
    expect(twMerge('px-2 py-1 px-6')).toBe('py-1 px-6')
    expect(twMerge('bg-red-500 hover:bg-red-600 bg-blue-500')).toBe('hover:bg-red-600 bg-blue-500')
  })
  test('글자 크기와 색은 서로 다른 그룹', () => {
    expect(twMerge('text-sm text-red-500')).toBe('text-sm text-red-500')
    expect(twMerge('text-sm text-lg text-red-500 text-blue-500')).toBe('text-lg text-blue-500')
  })
  test('변형이 다르면 따로', () => {
    expect(twMerge('md:p-2 p-4 md:p-6')).toBe('p-4 md:p-6')
    expect(twMerge('data-[a:b]:p-2 p-4')).toBe('data-[a:b]:p-2 p-4')
  })
  test('모르는 클래스는 그대로 둔다', () => {
    expect(twMerge('foo bar foo')).toBe('foo bar foo')
    expect(cn('flex', false && 'x', ['gap-2', 'gap-4'], { hidden: false })).toBe('flex gap-4')
  })
  test('gap-x 와 gap 은 다른 그룹', () => {
    expect(twMerge('gap-2 gap-x-4')).toBe('gap-2 gap-x-4')
  })
})
