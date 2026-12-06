import { describe, expect, test } from 'vitest'
import { parseSync } from 'oxc-parser'
import { host } from '../lint/vendor/tools/ds-lint/host.ts'
import { analyze, autofix } from '../lint/analyze'
import en from './examples/run-summary.en.tsx?raw'
import ko from './examples/run-summary.ko.tsx?raw'

host.parse = parseSync as never

describe('화면 예시 두 판', () => {
  test.each([['en', en, 40, 22], ['ko', ko, 42, 23]] as const)('%s 핀 %i, 자동 고침 %i', (_l, code, pins, fixed) => {
    const a = analyze('react', code)
    expect(a.parseError).toBeUndefined()
    expect(a.findings).toHaveLength(pins)
    expect(a.errors).toBeGreaterThan(0)
    expect(a.warnings).toBeGreaterThan(0)
    const f = autofix('react', code)
    expect(f.fixed).toBe(fixed)
    expect(f.remaining).toBe(pins - fixed)
  })
})
