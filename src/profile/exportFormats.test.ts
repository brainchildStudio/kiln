import { describe, expect, test } from 'vitest'
import { checkDesignMd, contrastOf } from './exportFormats'
import { defaultDials, exportsOf, resolve } from './style'

const turned = { ...defaultDials(), hue: 124, radius: 16, unit: 8 }

describe('내보내기 형식', () => {
  test('Tailwind @theme 은 같은 다이얼의 값을 Tailwind 이름으로 쓴다', () => {
    const r = resolve(turned, '')
    const tw = exportsOf(turned, '').tw
    expect(tw).toContain('@theme {')
    expect(tw).toContain(`--color-primary: ${r.light['--accent-default']};`)
    expect(tw).toContain(`--color-brand-500: ${r.light['--accent-500']};`)
    expect(tw).toContain('--spacing: 8px;')
    expect(tw).toContain(`--radius-lg: ${r.light['--radius-4']};`)
    expect(tw).toContain(`--color-background: ${r.dark['--surface-canvas']};`)
  })
  test('shadcn 테마는 밝은 모드와 어두운 모드를 둘 다 담는다', () => {
    const r = resolve(turned, '')
    const css = exportsOf(turned, '').shadcn
    const [root, dark] = css.split('.dark {')
    expect(root).toContain(`--background: ${r.light['--surface-canvas']};`)
    expect(root).toContain(`--radius: ${r.light['--radius-4']};`)
    expect(dark).toContain(`--background: ${r.dark['--surface-canvas']};`)
    expect(root).toContain('--ring: ' + r.light['--accent-default'])
  })
  test('내부 변수 이름이 새지 않는다', () => {
    const e = exportsOf(turned, '')
    for (const f of [e.tw, e.shadcn]) {
      expect(f).not.toMatch(/var\(--/)
      expect(f).not.toMatch(/--(surface|line|status)-|--accent-(default|on|soft|text)|--text-(default|muted|subtle)/)
    }
  })
  test('tokens.json 은 이미 DTCG 꼴이다', () => {
    const j = JSON.parse(exportsOf(turned, '').json)
    expect(j.color.accent['500']).toMatchObject({ $type: 'color' })
  })
})

describe('DESIGN.md 자체 점검', () => {
  test('기본 스타일은 문제가 없다', () => {
    expect(checkDesignMd(exportsOf(defaultDials(), '').md)).toEqual([])
  })
  test('깨진 참조와 낮은 대비를 찾는다', () => {
    const md = `---\ncolors:\n  ink: "#999999"\n  canvas: "#ffffff"\ncomponents:\n  card:\n    textColor: "{colors.nope}"\n---\n`
    const issues = checkDesignMd(md)
    expect(issues).toContainEqual({ kind: 'ref', detail: 'colors.nope' })
    expect(issues.some((i) => i.kind === 'contrast' && i.detail.startsWith('ink / canvas'))).toBe(true)
    expect(contrastOf('#000000', '#ffffff')).toBeCloseTo(21, 0)
  })
})
