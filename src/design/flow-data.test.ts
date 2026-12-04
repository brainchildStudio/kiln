import { describe, expect, test } from 'vitest'
import { FLOWS, SPINE } from './flow-data'

describe('Flow 데이터', () => {
  test('흐름 10개, 단계 합계 49', () => {
    expect(FLOWS).toHaveLength(10)
    expect(FLOWS.reduce((a, f) => a + f.steps.length, 0)).toBe(49)
  })

  test('흐름 목록 표의 단계 수와 실제 단계 수가 같고 번호가 1부터 이어진다', () => {
    for (const f of FLOWS) {
      expect(f.steps.length, f.id).toBe(f.stepCount)
      expect(f.steps.map((x) => x.n), f.id).toEqual(f.steps.map((_, i) => i + 1))
    }
  })

  test('칩의 「→ Fn」 대상 흐름과 단계가 존재한다', () => {
    const byId = new Map(FLOWS.map((f) => [f.id, f]))
    const chips = FLOWS.flatMap((f) => f.steps.flatMap((st) => st.chips.filter((c) => c.k === 'flow').map((c) => ({ at: `${f.id}-${st.n}`, c }))))
    expect(chips.length).toBeGreaterThan(5)
    for (const { at, c } of chips) {
      const target = byId.get(c.to ?? '')
      expect(target, `${at} -> ${c.to}`).toBeTruthy()
      if (c.step) expect(c.step <= target!.steps.length, `${at} -> ${c.to} ${c.step}`).toBe(true)
      expect(c.text, at).toContain(`${c.to}`)
    }
  })

  test('척추 흐름은 F2 F3 F4 F5 F7 F9', () => {
    expect(SPINE).toEqual(['F2', 'F3', 'F4', 'F5', 'F7', 'F9'])
    expect(FLOWS.filter((f) => f.spine).map((f) => f.id)).toEqual(SPINE)
  })

  test('화면 이름은 화면 ID 로 시작하고 캡처 칸은 비어 있다', () => {
    for (const f of FLOWS) for (const st of f.steps) {
      expect(st.screen.startsWith(st.sid), `${f.id}-${st.n}`).toBe(true)
      expect(st.shot).toBeUndefined()
    }
  })
})
