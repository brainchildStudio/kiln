import { describe, expect, test } from 'vitest'
import { screen } from './index'

describe('HM 와이어', () => {
  test('상태 key 는 겹치지 않는다', () => {
    const keys = screen.states.map((s) => s.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
  test('등록 id 와 첫 상태', () => {
    expect(screen.id).toBe('hm')
    expect(screen.states[0]?.key).toBe('first')
  })
  test('label 은 Flow 단계 번호로 시작하거나 IA 표기를 쓴다', () => {
    for (const s of screen.states) expect(s.label).toMatch(/^(F\d+-\d+(·\d+)?|IA \d절) /)
  })
  test('em-dash 를 쓰지 않는다', () => {
    for (const s of screen.states) expect(s.label).not.toContain('—')
  })
})
