import { describe, expect, test } from 'vitest'
import { clusterPixels } from './pixels'
import { emptySamples, readStyle, toHsl, type StyleSamples } from './read'
import { validateOverrides } from './style'

const samples = (p: Partial<StyleSamples>): StyleSamples => ({ ...emptySamples(), ...p })
const rep = (v: number, n: number) => Array.from({ length: n }, () => v)

describe('toHsl', () => {
  test('원색의 색상각', () => {
    expect(toHsl([255, 0, 0])[0]).toBe(0)
    expect(toHsl([0, 255, 0])[0]).toBe(120)
    expect(toHsl([0, 0, 255])[0]).toBe(240)
    expect(toHsl([128, 128, 128])[1]).toBe(0)
  })
})

describe('readStyle', () => {
  const page = samples({
    colors: [
      { rgb: [255, 255, 255], weight: 5000 },
      { rgb: [20, 20, 20], weight: 600 },
      { rgb: [79, 70, 229], weight: 900 }, // 남보라, OKLCH 색상각 약 277(HSL 로는 243)
      { rgb: [99, 102, 241], weight: 300 },
    ],
    radii: [...rep(12, 9), 8, 8, 0, 0, 9999],
    fonts: [...rep(16, 1).map(() => ({ px: 16, weight: 800 })), { px: 32, weight: 40 }, { px: 14, weight: 120 }],
    spacing: [4, 8, 12, 16, 16, 24, 8, 8, 32, 4, 16, 12],
  })
  const r = readStyle(page)

  test('색상각은 채도 높은 색을 면적으로 가중해 고른다', () => {
    // 다이얼과 같은 OKLCH 색상각
    expect(r.overrides.hue).toBeGreaterThan(270)
    expect(r.overrides.hue).toBeLessThan(285)
    expect(r.confidence.hue).toBe('high')
    expect(r.evidence.hue?.code).toBe('hue.found')
  })
  test('모서리는 0 과 알약을 빼고 최빈값', () => {
    expect(r.overrides.radius).toBe(12)
    expect(r.confidence.radius).toBe('high')
  })
  test('글자 다이얼(큰 숫자 크기)은 화면에서 읽지 않고, 본문 16px 이 단계 안이라는 근거만 남긴다', () => {
    expect(r.overrides.scale).toBeUndefined()
    expect(r.evidence.scale?.code).toBe('scale.bodyIn')
  })
  test('간격 단위는 4', () => {
    expect(r.overrides.unit).toBe(4)
    expect(r.confidence.unit).toBe('high')
  })
  test('결과는 저장 검사를 통과한다', () => {
    expect(validateOverrides(r.overrides)).toBeNull()
  })

  test('무채색뿐이면 색상각을 비워 둔다', () => {
    const g = readStyle(samples({ colors: [{ rgb: [255, 255, 255], weight: 9 }, { rgb: [30, 30, 30], weight: 3 }, { rgb: [120, 120, 125], weight: 2 }] }))
    expect(g.overrides.hue).toBeUndefined()
    expect(g.confidence.hue).toBe('low')
    expect(g.evidence.hue?.code).toBe('hue.none')
  })
  test('모서리 20 을 넘으면 20 으로 자른다', () => {
    const c = readStyle(samples({ radii: rep(28, 10) }))
    expect(c.overrides.radius).toBe(20)
    expect(c.evidence.radius?.code).toBe('radius.clamped')
  })
  test('각진 요소만 있으면 모서리 0', () => {
    expect(readStyle(samples({ radii: rep(0, 8) })).overrides.radius).toBe(0)
    expect(readStyle(samples({ radii: [0, 0] })).overrides.radius).toBeUndefined()
  })
  test('본문이 내 글자 단계 밖이면 그렇게만 알린다(다이얼은 그대로)', () => {
    const c = readStyle(samples({ fonts: [{ px: 15, weight: 500 }] }))
    expect(c.overrides.scale).toBeUndefined()
    expect(c.evidence.scale).toMatchObject({ code: 'scale.bodyOff', vars: { px: 15 } })
  })
  test('8 의 배수만 쓰면 단위 8', () => {
    expect(readStyle(samples({ spacing: [8, 16, 24, 32, 16, 8, 24, 16, 8, 40] })).overrides.unit).toBe(8)
  })
  test('간격이 4 개 미만이면 단위를 비운다', () => {
    expect(readStyle(samples({ spacing: [8, 16] })).overrides.unit).toBeUndefined()
  })
  test('그림 모드는 확신이 보통까지', () => {
    const img = readStyle(samples({ colors: [{ rgb: [79, 70, 229], weight: 1 }] }), { maxConfidence: 'medium' })
    expect(img.confidence.hue).toBe('medium')
    expect(img.overrides.radius).toBeUndefined()
    expect(img.overrides.scale).toBeUndefined()
    expect(img.overrides.unit).toBeUndefined()
  })
  test('빈 입력도 검사를 통과한다', () => {
    const e = readStyle(emptySamples())
    expect(e.overrides).toEqual({})
    expect(validateOverrides(e.overrides)).toBeNull()
  })
})

describe('clusterPixels', () => {
  const fill = (px: [number, number, number][]) => {
    const d = new Uint8ClampedArray(px.length * 4)
    px.forEach(([r, g, b], i) => d.set([r, g, b, 255], i * 4))
    return d
  }
  test('많은 색부터 무게 순으로 돌려준다', () => {
    const out = clusterPixels(fill([...Array(70).fill([255, 255, 255]), ...Array(30).fill([79, 70, 229])]))
    expect(out).toHaveLength(2)
    expect(out[0].rgb).toEqual([255, 255, 255])
    expect(out[0].weight).toBeCloseTo(0.7)
    expect(out[1].rgb).toEqual([79, 70, 229])
  })
  test('비슷한 색은 한 군집으로 합친다', () => {
    const out = clusterPixels(fill([[66, 70, 229], [68, 72, 231], [70, 74, 233], [65, 70, 229]]))
    expect(out).toHaveLength(1)
  })
  test('투명한 픽셀과 잡음은 건너뛴다', () => {
    const d = new Uint8ClampedArray(8)
    d.set([10, 200, 10, 0, 255, 0, 0, 255])
    const out = clusterPixels(d)
    expect(out).toHaveLength(1)
    expect(out[0].rgb).toEqual([255, 0, 0])
    expect(clusterPixels(new Uint8ClampedArray(0))).toEqual([])
  })
  test('군집에서 읽은 색상각', () => {
    const colors = clusterPixels(fill([...Array(60).fill([250, 250, 250]), ...Array(40).fill([220, 38, 38])]))
    const r = readStyle({ ...emptySamples(), colors }, { maxConfidence: 'medium' })
    // 빨강 #dc2626 의 OKLCH 색상각
    expect(Math.abs((r.overrides.hue ?? 0) - 27)).toBeLessThanOrEqual(2)
  })
})

describe('간격 단위 읽기', () => {
  test('12·24·48 만 쓰면 4(흔한 단위), 8 그리드만 쓰면 8', () => {
    expect(readStyle({ ...emptySamples(), spacing: [12, 24, 48, 12, 24, 48, 12, 24] }).evidence.unit?.vars.unit).toBe(4)
    expect(readStyle({ ...emptySamples(), spacing: [8, 16, 24, 32, 8, 16, 24, 48] }).evidence.unit?.vars.unit).toBe(8)
  })
})
