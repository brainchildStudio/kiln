import { describe, expect, test } from 'vitest'
import { parseSync } from 'oxc-parser'
import { host } from '../lint/vendor/tools/ds-lint/host.ts'
import { analyze, type Finding } from '../lint/analyze'
import { lab } from '../profile/compare'
import { applyEdits, candidatesOf, fixedCode, previewOf, sameValueOf, spanOf } from './fixPick'
import example from './examples/run-summary.ko.tsx?raw'

host.parse = parseSync as never

const palette = [
  { token: 'surface-inverse', hex: '#0E0E0E' },
  { token: 'text-default', hex: '#171717' },
  { token: 'surface-raised', hex: '#FFFFFF' },
  { token: 'accent-on', hex: '#FFFFFF' },
  { token: 'line-default', hex: '#E5E5E5' },
].map((p) => ({ ...p, lab: lab(p.hex) }))
const ctx = { palette, maxDist: 0.14 }

const found = analyze('react', example).findings
const one = (rule: string, snip: string) => found.find((f) => f.ruleId === rule && f.snippet === snip)!

describe('고칠 값 후보', () => {
  test('색: 가까운 토큰 순으로 최대 3개, 거리 오름차순, 같은 이름은 한 번', () => {
    const c = candidatesOf(one('color/token-only', '#050505'), ctx)
    expect(c).toHaveLength(3)
    expect(c[0].text).toBe('var(--surface-inverse)')
    expect(c[0].swatch).toBe('#0E0E0E')
    expect(c.map((x) => x.dist)).toEqual([...c.map((x) => x.dist)].sort((a, b) => a - b))
    expect(new Set(c.map((x) => x.text)).size).toBe(3)
  })
  test('색: 한도 밖이면 후보는 있되 ok 가 false', () => {
    const c = candidatesOf(one('color/token-only', '#c6ff3d'), ctx)
    expect(c.length).toBeGreaterThan(0)
    expect(c.every((x) => !x.ok)).toBe(true)
  })
  test('글자 크기: 메시지의 타입 단계에서 가까운 순, 값 자신은 뺀다', () => {
    const c = candidatesOf(one('type/scale', '13'), ctx)
    expect(c.map((x) => x.text)).toEqual(['14', '12', '16'])
    expect(c.every((x) => x.ok)).toBe(true)
    expect(candidatesOf(one('type/scale', '54'), ctx)[0].text).toBe('36')
  })
  test('간격: 단위 배수에서 가까운 순, px 는 그대로 붙는다', () => {
    const c = candidatesOf(one('space/scale', '15px'), ctx)
    expect(c.map((x) => x.text)).toEqual(['16px', '12px', '20px'])
    expect(candidatesOf(one('space/scale', '5'), ctx)[0].text).toBe('4')
  })
  test('지원하지 않는 규칙은 후보가 없다', () => {
    expect(candidatesOf(one('contrast/aa', found.find((f) => f.ruleId === 'contrast/aa')!.snippet), ctx)).toEqual([])
    expect(candidatesOf(found.find((f) => f.ruleId === 'touch/min-44')!, ctx)).toEqual([])
  })
})

describe('코드에 반영', () => {
  test('자리는 줄과 칸으로 찾고, 값이 달라졌으면 null', () => {
    const f = one('type/scale', '13')
    const sp = spanOf(example, f)!
    expect(example.slice(sp.start, sp.end)).toBe('13')
    expect(spanOf(example.replace('fontSize: 13', 'fontSize: 99'), f)).toBeNull()
  })
  test('이 값으로: 그 위반 하나만 바뀐다', () => {
    const open = found
    const f = one('color/token-only', '#050505')
    const r = fixedCode(example, open, f, 'var(--surface-inverse)', false)!
    expect(r.count).toBe(1)
    expect(r.code).not.toContain('#050505')
    expect(r.code.length).toBe(example.length - '#050505'.length + 'var(--surface-inverse)'.length)
  })
  test('같은 값 모두: 같은 규칙, 같은 원래 값을 한 번에', () => {
    const f = one('type/scale', '11')
    const same = sameValueOf(found, f)
    expect(same.length).toBeGreaterThan(1)
    const r = fixedCode(example, found, f, '12', true)!
    expect(r.count).toBe(same.length)
    const after = analyze('react', r.code).findings
    expect(after.filter((x) => x.ruleId === 'type/scale' && x.snippet === '11')).toHaveLength(0)
    expect(after.length).toBe(found.length - same.length)
  })
  test('겹치는 자리는 건너뛴다', () => {
    expect(applyEdits('abcdef', [{ start: 1, end: 4, text: 'X' }, { start: 3, end: 5, text: 'Y' }])).toBe('abcYf')
  })
})

describe('미리보기 덮어쓰기', () => {
  test('색: 속성과 값이 그대로', () => {
    const f = one('color/token-only', '#9d9d9d')
    expect(previewOf(example, f, 'var(--text-subtle)')).toMatchObject({ prop: 'color', value: 'var(--text-subtle)' })
  })
  test('숫자: 따옴표 없는 JSX 숫자는 px 를 붙인다', () => {
    expect(previewOf(example, one('type/scale', '13'), '14')).toMatchObject({ prop: 'font-size', value: '14px' })
  })
  test('여러 값이 든 문자열은 값 전체를 만든다', () => {
    const code = 'const a = <div style={{ border: "1px solid #121212", color: "red" }} />'
    const f = { ...(found[0] as Finding), ruleId: 'color/token-only', line: 1, col: code.indexOf('#121212') + 1, snippet: '#121212', el: 0 }
    expect(previewOf(code, f, 'var(--line-default)')).toEqual({ el: 0, prop: 'border', value: '1px solid var(--line-default)' })
  })
  test('요소를 모르면 null', () => {
    expect(previewOf(example, { ...one('type/scale', '13'), el: null }, '14')).toBeNull()
  })
})
