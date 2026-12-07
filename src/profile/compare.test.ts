import { describe, expect, test } from 'vitest'
import { CLUSTER, clusterColors, compareStyle, diffCompare, fixesOf, fontSteps, hexOf, paletteOf, radiusSteps, sameColor } from './compare'
import { defaultDials } from './style'
import type { StyleSamples } from './read'

const d = defaultDials('')
const pal = paletteOf(d, '')
const rgbOf = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]

const samples = (o: Partial<StyleSamples>): StyleSamples => ({ colors: [], radii: [], fonts: [], spacing: [], ...o })

describe('팔레트와 색 묶기', () => {
  test('내 팔레트는 밝은 모드와 어두운 모드의 헥스 토큰을 둔다', () => {
    expect(pal.some((p) => p.theme === 'light')).toBe(true)
    expect(pal.some((p) => p.theme === 'dark')).toBe(true)
    expect(pal.every((p) => /^#[0-9A-F]{6}$/.test(p.hex))).toBe(true)
  })
  test('거의 같은 색은 한 무더기로 합친다', () => {
    const out = clusterColors([
      { rgb: [255, 255, 255], weight: 10 },
      { rgb: [254, 254, 254], weight: 5 },
      { rgb: [230, 80, 30], weight: 4 },
    ])
    expect(out).toHaveLength(2)
    expect(out[0].weight).toBe(15)
  })
  test('크림색과 밝기가 같은 회색은 다른 색으로 둔다', () => {
    expect(sameColor('#F5F0E6', '#F0F0F0')).toBe(false)
    expect(sameColor('#FAF7F0', '#FAFAFA')).toBe(false)
    expect(sameColor('#F5F0E6', '#F0F0F0', CLUSTER)).toBe(false)
    const out = clusterColors([
      { rgb: rgbOf('#F0F0F0'), weight: 10 },
      { rgb: rgbOf('#F5F0E6'), weight: 5 },
    ])
    expect(out).toHaveLength(2)
  })
  test('밝기만 조금 다른 회색, 같은 계열 크림색은 같은 색으로 본다', () => {
    expect(sameColor('#F0F0F0', '#F2F2F2')).toBe(true)
    expect(sameColor('#F5F0E6', '#F6F1E7')).toBe(true)
  })
  test('채도가 같아도 색상이 다르면 다른 색', () => {
    expect(sameColor('#E6F0F5', '#F5F0E6')).toBe(false)
  })
})

describe('비교', () => {
  test('내 팔레트의 색은 맞음, 먼 색은 다름과 가장 가까운 토큰', () => {
    const mine = pal.find((p) => p.theme === 'light')!
    const c = compareStyle(samples({ colors: [{ rgb: rgbOf(mine.hex), weight: 60 }, { rgb: [230, 80, 20], weight: 40 }] }), d, '')
    expect(c.color.rows[0].match).toBe(true)
    expect(c.color.rows[0].token).toBe(mine.token)
    expect(c.color.rows[1].match).toBe(false)
    expect(c.color.rows[1].token).toBeTruthy()
    expect(c.color.ratio).toBeCloseTo(0.6, 5)
  })
  test('모서리: 내 단계에 든 값은 맞음, 아니면 가까운 단계로', () => {
    const r = d.radius
    const c = compareStyle(samples({ radii: [r, r, r, 5, 999] }), d, '')
    const off = c.radius.rows.find((x) => !x.match)!
    expect(radiusSteps(d)).toContain(off.snap)
    expect(c.radius.rows.find((x) => x.value === r)!.match).toBe(true)
    expect(c.radius.rows.find((x) => x.value === 999)!.match).toBe(true)
  })
  test('글자 크기는 글자 수 비중으로 센다', () => {
    const c = compareStyle(samples({ fonts: [{ px: 16, weight: 70 }, { px: 15, weight: 30 }] }), d, '')
    expect(c.font.ratio).toBeCloseTo(0.7, 5)
    const bad = c.font.rows.find((x) => x.value === 15)!
    expect([14, 16]).toContain(bad.snap)
    expect(fontSteps(d)).toContain(bad.snap)
  })
  test('큰 숫자 단계는 내 크기 다이얼을 따른다', () => {
    expect(fontSteps({ ...d, scale: 130 })).not.toEqual(fontSteps({ ...d, scale: 100 }))
  })
  test('간격은 내 간격 단계에 들면 맞음. 단위를 8 로 바꾸면 12 는 다름', () => {
    const s = samples({ spacing: [8, 8, 12, 12, 12, 16] })
    expect(compareStyle(s, d, '').space.off).toBe(0)
    const c8 = compareStyle(s, { ...d, unit: 8 }, '')
    expect(c8.space.rows.find((x) => x.value === 12)!.match).toBe(false)
    expect([8, 16]).toContain(c8.space.rows.find((x) => x.value === 12)!.snap)
  })
  test('단위의 배수라도 단계에 없는 값(20, 40)은 다름, 가까운 단계로', () => {
    const c = compareStyle(samples({ spacing: [16, 20, 40] }), { ...d, unit: 4 }, '')
    expect(c.space.rows.find((x) => x.value === 16)!.match).toBe(true)
    expect(c.space.rows.find((x) => x.value === 20)!.match).toBe(false)
    expect(c.space.rows.find((x) => x.value === 40)!.snap).toBe(32)
  })
  test('비중 2% 미만은 줄에서 빼고 남은 것으로 다시 나눈다', () => {
    const c = compareStyle(samples({ spacing: [...Array(99).fill(8), 5] }), d, '')
    expect(c.space.rows).toHaveLength(1)
    expect(c.space.rows[0].share).toBe(1)
  })
  test('전체 점수는 값이 있는 칸 비율의 평균, 값이 하나도 없으면 null', () => {
    expect(compareStyle(samples({}), d, '').score).toBeNull()
    const c = compareStyle(samples({ radii: [d.radius, d.radius, d.radius], spacing: [8, 8, 8, 8, 8, 8, 5, 5, 5, 5, 5, 5] }), d, '')
    // 모서리 100%, 간격 50%
    expect(c.score).toBe(75)
    expect(c.ok).toBe(2)
    expect(c.off).toBe(1)
  })
})

describe('고친 값 내보내기', () => {
  test('다른 값만 대응표에 들고 CSS 는 내 토큰을 가리킨다', () => {
    const c = compareStyle(samples({ radii: [d.radius, 5], spacing: [8, 5, 5], colors: [{ rgb: [230, 80, 20], weight: 1 }] }), d, '')
    const f = fixesOf(c, d, '', 'https://example.com/')
    expect(f.map.radius.map((x) => x.from)).toEqual([5])
    expect(f.map.spacing[0]).toMatchObject({ from: 5 })
    expect(f.map.colors).toHaveLength(1)
    expect(f.css).toContain(':root {')
    expect(f.css).toMatch(/--fix-color-e65014: var\(--[a-z0-9-]+\)/)
    expect(JSON.parse(f.json).version).toBe(1)
    expect(hexOf([1, 2, 3])).toBe('#010203')
  })
})

describe('표본 부족과 모서리 0', () => {
  const few = samples({
    colors: [
      { rgb: [255, 255, 255], weight: 100 },
      { rgb: [17, 17, 17], weight: 10 },
      { rgb: [0, 100, 255], weight: 5 },
    ],
    fonts: [{ px: 16, weight: 10 }, { px: 16, weight: 5 }],
    radii: [0, 0],
    spacing: [8, 16],
  })
  test('표본이 적은 칸은 비율은 내되 점수에서 뺀다', () => {
    const c = compareStyle(few, d, '')
    expect(c.font.enough).toBe(false)
    expect(c.font.count).toBe(2)
    expect(c.font.ratio).not.toBeNull()
    expect(c.color.enough).toBe(true)
    expect(c.score).toBe(Math.round(c.color.ratio! * 100))
  })
  test('모든 칸이 부족하면 점수가 없고 sparse', () => {
    const c = compareStyle(samples({ fonts: [{ px: 16, weight: 3 }], spacing: [8] }), d, '')
    expect(c.score).toBeNull()
    expect(c.sparse).toBe(true)
    expect(compareStyle(samples({}), d, '').sparse).toBe(false)
  })
  test('0 아닌 모서리가 있으면 0 의 비중은 1/4', () => {
    const bad = compareStyle(samples({ radii: [0, 0, 0, 0, 0, 0, 0, 0, 13, 13] }), d, '')
    // 예전: 0 이 80% 라 맞는 비율 80%. 지금: 0 비중 8*0.25=2 대 13 이 2 라 50%
    expect(bad.radius.ratio).toBeCloseTo(0.5, 2)
    const allZero = compareStyle(samples({ radii: [0, 0, 0] }), d, '')
    expect(allZero.radius.ratio).toBe(1)
  })
})

describe('diffCompare', () => {
  const base = samples({
    colors: [
      { rgb: rgbOf(pal[0].hex), weight: 10 },
      { rgb: rgbOf('#E6501E'), weight: 4 },
      { rgb: rgbOf('#2255CC'), weight: 3 },
    ],
    radii: [0, 8, 8, 8],
    fonts: [{ px: 14, weight: 10 }, { px: 14, weight: 10 }, { px: 14, weight: 10 }, { px: 14, weight: 10 }, { px: 14, weight: 10 }],
    spacing: [8, 8, 8, 8, 8],
  })
  const cmpOf = (s: StyleSamples) => compareStyle(s, d, '')

  test('같은 측정은 달라진 것이 없다', () => {
    const c = cmpOf(base)
    const r = diffCompare(c, c)
    expect(r.changed).toBe(false)
    expect(r.score.delta).toBe(0)
    expect(r.cats.color.added).toEqual([])
    expect(r.cats.color.removed).toEqual([])
  })
  test('새로 생긴 다른 값과 사라진 다른 값을 칸별로 센다', () => {
    const prev = cmpOf(base)
    const next = cmpOf({ ...base, colors: [base.colors[0], { rgb: rgbOf('#22AA55'), weight: 4 }, base.colors[2]], radii: [0, 8, 8, 13], spacing: [8, 8, 8, 8, 8, 21] })
    const r = diffCompare(prev, next)
    expect(r.changed).toBe(true)
    expect(r.cats.color.added).toEqual(['#22AA55'])
    expect(r.cats.color.removed).toContain('#E6501E')
    expect(r.cats.radius.added).toContain(13)
    expect(r.cats.space.added).toContain(21)
  })
  test('일치율 변화는 점 단위, 한쪽이 비면 null', () => {
    const prev = cmpOf(base)
    const worse = cmpOf({ ...base, radii: [13, 13, 13, 8] })
    const r = diffCompare(prev, worse)
    expect(r.cats.radius.delta).toBe((r.cats.radius.cur ?? 0) - (r.cats.radius.prev ?? 0))
    expect(r.cats.radius.delta).toBeLessThan(0)
    const none = diffCompare(cmpOf(samples({})), prev)
    expect(none.cats.color.delta).toBeNull()
    expect(none.score.delta).toBeNull()
  })
})
