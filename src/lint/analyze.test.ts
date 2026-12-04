import { describe, expect, test } from 'vitest'
import { parseSync } from 'oxc-parser'
import { host } from './vendor/tools/ds-lint/host.ts'
import { analyze, autofix } from './analyze'
import example from './vendor/transfer-confirm.example.tsx?raw'

host.parse = parseSync as never

// 하네스 Node 결과(lint.ts): 예시 위반 42, 자동 고침 28, 남은 14
describe('예시 송금 확인 화면', () => {
  test('원본 위반 42', () => {
    const a = analyze('react', example)
    expect(a.findings).toHaveLength(42)
    expect(a.score).toBe(Math.max(0, 100 - a.errors * 5 - a.warnings * 2))
    expect(a.parseError).toBeUndefined()
    expect(a.badImports).toEqual([])
  })
  test('자동 고침 28, 남은 14', () => {
    const f = autofix('react', example)
    expect(f.fixed).toBe(28)
    expect(f.remaining).toBe(14)
    expect(analyze('react', f.text).findings).toHaveLength(14)
  })
  test('위반마다 미리보기 요소가 있고 요소 속성이 심긴다', () => {
    const a = analyze('react', example)
    expect(a.findings.every((f) => f.el !== null)).toBe(true)
    expect(a.instrumented).toContain('data-kiln-el="0"')
    expect(a.instrumented.match(/data-kiln-el=/g)!.length).toBe(15)
  })
})

describe('가져오기 검사', () => {
  test('react 밖 import 와 문법 오류', () => {
    const a = analyze('react', 'import x from "lodash"\nexport default function A(){ return <div/> }')
    expect(a.badImports).toEqual([{ source: 'lodash', line: 1 }])
    const b = analyze('react', 'export default function A(){ return <div><p>hi</div> }')
    expect(b.parseError?.line).toBe(1)
  })
  test('HTML 도 요소를 찾는다', () => {
    const html = '<!doctype html>\n<html><body>\n<button style="background:#2b6cff">송금하기</button>\n<p>끝</p></body></html>'
    const a = analyze('html', html)
    expect(a.findings.length).toBeGreaterThan(0)
    const btn = a.findings.find((f) => f.ruleId === 'color/token-only')!
    expect(btn.el).not.toBeNull()
    expect(a.instrumented).toContain('<button data-kiln-el=')
  })
})

describe('번호 유지', () => {
  test('자동 고침 판의 남은 14 는 원본 번호를 그대로 쓴다', async () => {
    const { carryNumbers } = await import('./numbering')
    const a = analyze('react', example)
    const b = analyze('react', autofix('react', example).text)
    const c = carryNumbers(a.findings, b.findings)
    const ns = c.map((f) => f.n)
    expect(new Set(ns).size).toBe(14)
    expect(ns.every((n) => n >= 1 && n <= 42)).toBe(true)
    const byN = new Map(a.findings.map((f) => [f.n, f]))
    expect(c.every((f) => byN.get(f.n)!.ruleId === f.ruleId)).toBe(true)
  })
})
