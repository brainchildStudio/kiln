import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { parseSync } from 'oxc-parser'
import { host } from '../lint/vendor/tools/ds-lint/host.ts'
import defaultTokens from '../lint/vendor/default-tokens.css?raw'
import { analyze } from '../lint/analyze'
import { exampleCode } from '../app/example'
import { saveProject, type Project } from '../store/db'
import { saveDials, styleOf } from '../store/projects'
import { defaultProfile } from './model'
import { defaultDials, dialsOf, exportsOf, fixedCount, lintConfigOf, overridesOf, sameDials, tokensCssOf, validateOverrides } from './style'

host.parse = parseSync as never

const val = (css: string, name: string) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1]
const turned = { ...defaultDials(), hue: 124, radius: 16, unit: 8 }

describe('다이얼 값', () => {
  test('기본값이면 기본 CSS 와 검사 설정이 그대로다', () => {
    expect(tokensCssOf(defaultDials(), '')).toBe(defaultTokens)
    expect(lintConfigOf(defaultDials(), '')).toBeUndefined()
    expect(overridesOf(defaultDials(), '')).toEqual({})
  })
  test('다이얼을 돌리면 토큰이 엔진에서 나온 값으로 바뀐다', () => {
    const css = tokensCssOf(turned, '')
    expect(css).not.toBe(defaultTokens)
    expect(css.split('\n')[0]).toBe(defaultTokens.split('\n')[0])
    expect(val(css, 'radius-4')).not.toBe(val(defaultTokens, 'radius-4'))
    expect(val(css, 'space-1')).toBe('8px')
    expect(val(css, 'space-10')).toBe('256px')
    expect(val(css, 'accent-500')).not.toBe(val(defaultTokens, 'accent-500'))
  })
  test('저장은 기본값과 다른 칸만, 읽을 때 기본값 위에 얹는다', () => {
    const o = overridesOf(turned, '')
    expect(Object.keys(o).sort()).toEqual(['hue', 'radius', 'unit'])
    expect(sameDials(dialsOf({ dials: o }, ''), turned)).toBe(true)
  })
  test('범위 밖, 모르는 칸, 틀린 꼴은 거절하고 읽을 때는 기본값', () => {
    expect(validateOverrides({ hue: 361 })).toMatch('hue')
    expect(validateOverrides({ radius: 1.5 })).toMatch('radius')
    expect(validateOverrides({ motion: 'wild' })).toMatch('motion')
    expect(validateOverrides({ fix: 1 })).toMatch('fix')
    expect(validateOverrides({ zoom: 1 })).toMatch('zoom')
    expect(validateOverrides({ hue: 10, fix: false, motion: 'off' })).toBeNull()
    expect(dialsOf({ dials: { hue: 999 } }, '')).toEqual(defaultDials())
  })
  test('대비 자동 고침을 끄면 밀어 낸 색이 되돌아간다', () => {
    const on = tokensCssOf({ ...turned, fix: true }, '')
    const off = tokensCssOf({ ...turned, fix: false }, '')
    if (fixedCount(turned, '') > 0) expect(off).not.toBe(on)
    else expect(off).toBe(on)
  })
})

describe('검사에 기준을 넘긴다', () => {
  test('설정을 넘겨도 같은 코드를 읽고 위반을 돌려준다', () => {
    const code = exampleCode()
    const cfg = lintConfigOf(turned, '')!
    expect(cfg.spaceStep).toBe(8)
    const live = analyze('react', code, cfg)
    expect(live.parseError).toBeUndefined()
    expect(live.findings.length).toBeGreaterThan(0)
  })
  test('간격 단위를 바꾸면 간격 판정이 따라 바뀐다', () => {
    const code = '<div style={{ padding: "12px" }}>x</div>'
    const at = (unit: number) => analyze('react', code, lintConfigOf({ ...defaultDials(), unit }, '', true)).findings.length
    expect(at(8)).toBeGreaterThanOrEqual(at(4))
  })
})

describe('내보내기 세 파일', () => {
  test('세 파일이 같은 다이얼에서 나온다', () => {
    const f = exportsOf(turned, '')
    // 머리 주석만 킬른 것으로 바꾸고 :root 부터는 같다
    expect(f.css.slice(f.css.indexOf(':root'))).toBe(tokensCssOf(turned, '').slice(tokensCssOf(turned, '').indexOf(':root')))
    expect(f.md).toMatch('8px')
    const j = JSON.parse(f.json)
    expect(j.space['1'].$value).toBe('8px')
    expect(j.$extensions.dials.unit).toBe(8)
    expect(exportsOf(defaultDials(), '').json).not.toBe(f.json)
  })
})

describe('프로젝트에 저장', () => {
  const base: Project = { id: 'p1', name: 'P', style: { kind: 'default' }, profile: defaultProfile(), dials: {}, createdAt: 1, updatedAt: 1 }
  test('saveDials 로 저장한 값이 styleOf 에 반영된다', async () => {
    await saveProject(base)
    expect(styleOf(base).lintConfig).toBeUndefined()
    const next = await saveDials(base, turned)
    expect(next.dials).toEqual({ hue: 124, radius: 16, unit: 8 })
    const s = styleOf(next)
    expect(s.dials).toEqual(turned)
    expect(s.tokensCss).toBe(tokensCssOf(turned, ''))
    expect(s.lintConfig?.spaceStep).toBe(8)
    expect(s.name).not.toBe(styleOf(base).name)
  })
  test('범위 밖 값은 저장하지 않고 던진다', async () => {
    await expect(saveDials(base, { ...turned, hue: 500 })).rejects.toThrow('hue')
  })
})

describe('내보내기에 내부 이름이 새지 않는다', () => {
  test('tokens.css, DESIGN.md, tokens.json', () => {
    const e = exportsOf(defaultDials(''), '')
    expect(e.css + e.md + e.json).not.toMatch(/harness|하네스|preset|프리셋/i)
  })
})
