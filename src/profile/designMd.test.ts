import { describe, expect, test } from 'vitest'
import { isDesignMd, readDesignMd, readDesignStyle, toPx } from './designMd'
import { readStyle } from './read'
import { defaultDials, exportsOf } from './style'
import { routeFor, projectNameFor } from '../app/startFromInput'

// 이 시험용으로 지은 가상의 DESIGN.md(머리말 꼴)
const YAML = `---
version: alpha
name: Harbor-design-analysis
description: "A calm teal product."
colors:
  primary: "#0f8b8d"
  on-primary: "#ffffff"
  canvas: "#ffffff"
  ink: "#1b1f23"
  hairline: "#e4e7eb"
typography:
  display:
    fontFamily: "Inter, sans-serif"
    fontSize: 40px
    fontWeight: 700
  body:
    fontFamily: "Inter, sans-serif"
    fontSize: 1rem
    fontWeight: 400
  caption:
    fontSize: 12px
rounded:
  none: 0px
  sm: 6px
  md: 10px
  pill: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 12px 20px
  card:
    rounded: "{rounded.md}"
  chip:
    rounded: "{rounded.pill}"
---

# Harbor

Body text.
`

// 머리말 없이 제목과 문장 속에 값을 둔 옛 꼴
const PROSE = `# Design System Inspired by Lantern

## 1. Visual Theme

A warm product.

## 2. Color Palette & Roles

- **Lantern Orange** (\`#e8590c\`): Primary brand accent, CTA buttons
- **Paper** (\`#fffaf5\`): page background
- **Ink** (\`#212529\`): text

## 3. Typography Rules

| Role | Size |
| Body | 16px |
| Heading | 32px |

## 5. Layout Principles

Spacing scale: 8px, 16px, 24px, 32px, 48px.

Buttons use 12px border-radius. Cards use 12px radius.
`

describe('DESIGN.md 읽기', () => {
  test('단위', () => {
    expect([toPx('12px'), toPx('1rem'), toPx('14'), toPx('auto')]).toEqual([12, 16, 14, NaN])
  })

  test('머리말 꼴: 이름, 많이 가리킨 값이 기준', () => {
    expect(isDesignMd(YAML)).toBe(true)
    const r = readDesignMd(YAML)!
    expect(r.kind).toBe('yaml')
    expect(r.name).toBe('Harbor-design-analysis')
    const s = readStyle(r.samples)
    expect(s.overrides.radius).toBe(10)
    expect(s.overrides.scale).toBeUndefined()
    expect(s.overrides.unit).toBe(4)
    expect(Math.abs((s.overrides.hue ?? 0) - 197)).toBeLessThan(8)
  })

  test('옛 꼴: 제목 아래 문장에서 추림', () => {
    expect(isDesignMd(PROSE)).toBe(true)
    const r = readDesignMd(PROSE)!
    expect(r.kind).toBe('prose')
    const s = readStyle(r.samples, { maxConfidence: 'medium' })
    expect(s.overrides.radius).toBe(12)
    expect(s.overrides.unit).toBe(8)
    expect(Math.abs((s.overrides.hue ?? 0) - 42)).toBeLessThan(8)
  })

  test('코드나 평범한 글은 DESIGN.md 가 아니다', () => {
    expect(isDesignMd('export default function A() { return <div /> }')).toBe(false)
    expect(isDesignMd('# Notes\n\n## Colors\n\nWe like blue.')).toBe(false)
  })

  test('킬른이 내보낸 DESIGN.md 를 다시 읽으면 같은 기준', () => {
    const d = { ...defaultDials(''), hue: 220, unit: 4, scale: 120 }
    const md = exportsOf(d, '').md
    expect(md.startsWith('---\nversion: alpha\nname: kiln-style')).toBe(true)
    const r = readDesignMd(md)!
    expect(r.kind).toBe('yaml')
    const s = readDesignStyle(md)!.read
    expect(Math.abs((s.overrides.hue ?? 0) - 220)).toBeLessThan(15)
    // 글자 다이얼은 설명 줄(type scale 120%)에서 되살린다
    expect(s.overrides.scale).toBe(120)
    expect(s.overrides.unit).toBe(4)
  })

  test('시작: 프로젝트 이름은 머리말 이름에서, 카드를 띄울 곳으로', () => {
    expect(projectNameFor({ kind: 'design', text: YAML })).toBe('Harbor')
    expect(routeFor({ kind: 'design', text: YAML }, 'p1')).toEqual({ to: '/p/p1', entry: { kind: 'design', text: YAML } })
  })
})
