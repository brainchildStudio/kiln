import { describe, expect, test } from 'vitest'
import defaultTokens from '../lint/vendor/default-tokens.css?raw'
import { colorsOf, styleOf } from '../store/projects'
import { COLOR_PAIRS } from './pairs'
import { defaultProfile, profileOf, validateProfile } from './model'
import { dialsFor, tokensCssFor } from './tokens'

describe('프로필 검사', () => {
  test('기본값은 통과하고 프로필이 없거나 깨진 프로젝트는 기본값으로 읽는다', () => {
    expect(validateProfile(defaultProfile())).toBeNull()
    expect(profileOf(undefined)).toEqual(defaultProfile())
    expect(profileOf({ profile: { version: 9 } })).toEqual(defaultProfile())
  })
  test('색 짝 밖의 강조색, 긴 글, 모르는 칸은 거절한다', () => {
    expect(validateProfile({ ...defaultProfile(), accent: '#123456' })).toMatch('색 짝')
    expect(validateProfile({ ...defaultProfile(), tagline: 'a'.repeat(121) })).toMatch('120자')
    expect(validateProfile({ ...defaultProfile(), extra: 1 })).toMatch('알 수 없는')
    const story = { ...defaultProfile().story, problem: Array(9).fill('a') }
    expect(validateProfile({ ...defaultProfile(), story })).toMatch('8줄')
  })
})

describe('강조색에서 만드는 스타일 기준', () => {
  test('강조색이 비면 기본 CSS 그대로', () => {
    expect(tokensCssFor('')).toBe(defaultTokens)
  })
  test('기본 묶음의 초록을 넣으면 기본 CSS 와 같다(바꾸는 규칙이 기본을 어기지 않음)', () => {
    expect(tokensCssFor('#1f7a4d')).toBe(defaultTokens)
    expect(dialsFor('#1f7a4d').hue).toBeGreaterThan(0)
  })
  test('색 짝마다 강조색 램프와 둘째 색이 바뀌고, 어두운 블록도 바뀐다', () => {
    const blue = tokensCssFor('#2563eb')
    expect(blue).not.toBe(defaultTokens)
    expect(blue).toMatch(/--accent-secondary:\s*#2563eb/i)
    expect(blue.match(/--accent-500:\s*(#\w+)/)![1]).not.toBe(defaultTokens.match(/--accent-500:\s*(#\w+)/)![1])
    const darkOf = (css: string) => css.slice(css.indexOf(':root[data-theme="dark"]'))
    expect(darkOf(blue)).not.toBe(darkOf(defaultTokens))
    // 머리의 출처 줄은 그대로라 굽기 보고서의 검사기 출처가 남는다
    expect(blue.split('\n')[0]).toBe(defaultTokens.split('\n')[0])
  })
  test('styleOf: 프로필 강조색이 색 목록과 이름에 반영된다', () => {
    const base = styleOf({ style: { kind: 'default' } })
    expect(base.name).toBe('기본 스타일')
    const p = { style: { kind: 'default' as const }, profile: { ...defaultProfile(), name: '달빛', accent: '#ff6a00' } }
    const s = styleOf(p)
    expect(s.name).toBe('달빛 스타일')
    expect(s.tokensCss).toBe(tokensCssFor('#ff6a00'))
    expect(s.colors).toEqual(colorsOf(s.tokensCss))
    expect(s.colors).not.toEqual(base.colors)
  })
  test('색 짝 여덟 가지 모두 CSS 를 만들고 서로 다르다', () => {
    const outs = COLOR_PAIRS.filter((c) => c.accent).map((c) => tokensCssFor(c.accent))
    expect(new Set(outs).size).toBe(outs.length)
  })

  test('1판 프로필은 새 칸을 빈 값으로 더해 올려 읽는다', () => {
    const old = { version: 1, name: '달빛', industry: '빵집', tagline: '새벽 빵', accent: '#2563eb', story: { oneLiner: '한 줄', problem: ['a'], solution: [], traction: [], roadmap: [] } }
    const p = profileOf({ profile: old })
    expect(p.version).toBe(2)
    expect(p.name).toBe('달빛')
    expect(p.story.problem).toEqual(['a'])
    expect(p.story.market).toEqual([])
    expect(p.members).toEqual([])
    expect(validateProfile(p)).toBeNull()
  })
})
