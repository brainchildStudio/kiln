import { describe, expect, test } from 'vitest'
import { compareStyle } from './compare'
import { idsForColor, samplesFromNodes, type FNode } from './figmaSamples'
import { decodeStyle, encodeStyle } from './styleCode'
import { defaultDials } from './style'
import { ACCENT_CHOICES } from './pairs'

const solid = (r: number, g: number, b: number) => [{ type: 'SOLID', color: { r: r / 255, g: g / 255, b: b / 255 } }]

const card: FNode = {
  id: '1:1',
  type: 'FRAME',
  width: 360,
  height: 200,
  fills: solid(255, 255, 255),
  cornerRadius: 12,
  layoutMode: 'VERTICAL',
  paddingTop: 16,
  paddingBottom: 16,
  paddingLeft: 20,
  paddingRight: 20,
  itemSpacing: 8,
  children: [
    { id: '1:2', type: 'TEXT', characters: '이번 달 지출', fontSize: 15, fills: solid(17, 17, 17) },
    { id: '1:3', type: 'RECTANGLE', width: 320, height: 40, fills: solid(245, 240, 230), cornerRadius: 20 },
    { id: '1:4', type: 'RECTANGLE', width: 10, height: 10, fills: solid(0, 0, 0), visible: false },
    { id: '1:5', type: 'ELLIPSE', width: 24, height: 24, fills: solid(255, 255, 255), cornerRadius: 0 },
    { id: '1:6', type: 'RECTANGLE', width: 100, height: 20, fills: [{ type: 'IMAGE' }], cornerRadius: 4 },
  ],
}

describe('Figma 레이어를 측정값으로', () => {
  const r = samplesFromNodes([card])
  test('색: 면은 넓이, 글자는 글자 수와 크기로 무게. 숨긴 레이어와 그림 채움은 뺌', () => {
    // 카드 360x200, 글자 7자(띄어쓰기 포함) x 15px, 크림 320x40, 원 24x24
    expect(r.samples.colors.map((c) => c.weight)).toEqual([72000, 7 * 15 * 15 * 0.5, 12800, 576])
    const hexes = r.refs.colors.map((c) => c.hex)
    expect(hexes).toContain('#FFFFFF')
    expect(hexes).toContain('#F5F0E6')
    expect(hexes).not.toContain('#000000')
    expect(r.refs.colors.find((c) => c.hex === '#FFFFFF')!.ids).toEqual(['1:1', '1:5'])
  })
  test('모서리: 짧은 변 절반 이상은 알약, 원과 칠 없는 레이어는 건너뜀', () => {
    expect(r.samples.radii).toEqual([12, 999])
    expect(r.refs.radius[999]).toEqual(['1:3'])
  })
  test('글자와 간격은 auto layout 값에서', () => {
    expect(r.samples.fonts).toEqual([{ px: 15, weight: 7 }])
    expect(r.samples.spacing.sort((a, b) => a - b)).toEqual([8, 16, 16, 20, 20])
    expect(r.refs.space[20]).toEqual(['1:1'])
    expect(r.count).toBe(5)
  })
  test('비교 계산에 그대로 들어가고, 색 줄에서 레이어를 찾는다', () => {
    const c = compareStyle(r.samples, defaultDials(''), '')
    expect(c.score).not.toBeNull()
    const rows = c.color.rows.map((x) => x.hex)
    expect(idsForColor('#FFFFFF', rows, r.refs)).toEqual(['1:1', '1:5'])
    expect(c.font.rows[0].value).toBe(15)
    expect(c.font.rows[0].match).toBe(false)
  })
})

describe('스타일 코드', () => {
  test('주고받기', () => {
    const d = { ...defaultDials(''), hue: 220, radius: 8, unit: 5 }
    const code = encodeStyle(d, '')
    expect(code).toMatch(/^kiln1\.h220\.r8\./)
    expect(decodeStyle(`  ${code.toUpperCase()} `)).toEqual({ dials: d, accent: '' })
    const accent = ACCENT_CHOICES[0]
    expect(decodeStyle(encodeStyle(d, accent))?.accent).toBe(accent)
  })
  test('범위 밖, 모르는 꼴, 목록에 없는 강조색은 null', () => {
    expect(decodeStyle('kiln1.h400.r8.s100.u4.mcalm.f1')).toBeNull()
    expect(decodeStyle('kiln2.h220.r8.s100.u4.mcalm.f1')).toBeNull()
    expect(decodeStyle('kiln1.h220.r8.s100.u4.mfast.f1')).toBeNull()
    expect(decodeStyle('kiln1.h220.r8.s100.u4.mcalm.f1.a123456')).toBeNull()
    expect(decodeStyle('hello')).toBeNull()
  })
})
