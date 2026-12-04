import { describe, expect, it } from 'vitest'
import { AUTO_COUNT, REMAIN_AFTER_AUTO, RULE_BY_ID, SCENES, STATES, VIOLATIONS, resolve } from './data'
import { screen } from './index'

describe('WK 와이어', () => {
  it('상태 키가 겹치지 않고 label 이 Flow 단계 번호로 시작한다', () => {
    const keys = STATES.map((s) => s.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const s of STATES) expect(s.label).toMatch(/^F\d+-\d+/)
    expect(screen.states).toBe(STATES)
    expect(SCENES.map((s) => s.key)).toEqual(keys)
  })
  it('예시 숫자 42 → 28 → 14 → 0 을 지킨다', () => {
    expect(VIOLATIONS.length).toBe(42)
    expect(AUTO_COUNT).toBe(28)
    expect(REMAIN_AFTER_AUTO.length).toBe(14)
    expect(resolve('manual', [VIOLATIONS.find((v) => v.rule === 'copy/haeyo')!.n]).open.length).toBe(0)
  })
  it('위반의 규칙 이름이 모두 등록된 하네스 규칙이다', () => {
    for (const v of VIOLATIONS) expect(RULE_BY_ID[v.rule]).toBeTruthy()
  })
})
