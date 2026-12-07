import { describe, expect, test } from 'vitest'
import { clusterPixels } from './pixels'
import { emptySamples, mergeVision, parseVision, readStyle } from './read'
import { validateOverrides } from './style'

const pixelRead = (rgb: [number, number, number]) => {
  const d = new Uint8ClampedArray(100 * 4)
  for (let i = 0; i < 100; i++) d.set(i < 60 ? [250, 250, 250, 255] : [...rgb, 255], i * 4)
  return readStyle({ ...emptySamples(), colors: clusterPixels(d) }, { maxConfidence: 'medium' })
}

describe('parseVision', () => {
  test('코드 울타리와 앞뒤 글이 있어도 JSON 을 꺼낸다', () => {
    const v = parseVision('여기:\n```json\n{"radiusPx": 12, "bodyFontPx": 15, "spacingPx": [8, 16, 24, 8], "accentHex": "#4F46E5", "reasons": {"radius": "cards look 12px"}}\n```')
    expect(v).toMatchObject({ radiusPx: 12, bodyFontPx: 15, spacingPx: [8, 16, 24, 8], accentHex: '#4f46e5' })
    expect(v?.reasons.radius).toBe('cards look 12px')
  })
  test('깨진 JSON, 배열, 빈 객체는 null', () => {
    expect(parseVision('no json')).toBeNull()
    expect(parseVision('{"radiusPx": ')).toBeNull()
    expect(parseVision('[1,2]')).toBeNull()
    expect(parseVision('{}')).toBeNull()
  })
  test('범위를 벗어난 값, 문자열 숫자, 잘못된 색은 버린다', () => {
    const v = parseVision('{"radiusPx": "12", "bodyFontPx": 99, "spacingPx": [1, 8, "x", 500, 16], "accentHex": "blue"}')
    expect(v).toMatchObject({ spacingPx: [8, 16] })
    expect(v?.radiusPx).toBeUndefined()
    expect(v?.bodyFontPx).toBeUndefined()
    expect(v?.accentHex).toBeUndefined()
  })
})

describe('mergeVision', () => {
  test('모서리, 글자, 간격을 확신 보통으로 채우고 근거에 AI 를 남긴다', () => {
    const base = pixelRead([79, 70, 229])
    const v = parseVision('{"radiusPx": 12, "bodyFontPx": 14, "spacingPx": [8, 16, 24, 8, 32], "reasons": {"font": "small body"}}')!
    const r = mergeVision(base, v)
    expect(r.overrides).toMatchObject({ hue: base.overrides.hue, radius: 12, unit: 8 })
    expect(r.confidence.radius).toBe('medium')
    expect(r.evidence.radius?.code).toBe('radius.ai')
    // 글자 다이얼은 큰 숫자 크기라 AI 본문 크기로도 정하지 않는다
    expect(r.overrides.scale).toBeUndefined()
    expect(r.evidence.scale?.code).toBe('scale.bodyIn')
    expect(validateOverrides(r.overrides)).toBeNull()
  })
  test('범위를 넘는 모서리는 맞춰 넣고, 각진 화면은 0', () => {
    expect(mergeVision(pixelRead([79, 70, 229]), { radiusPx: 40, reasons: {} }).overrides.radius).toBe(20)
    expect(mergeVision(pixelRead([79, 70, 229]), { radiusPx: 0, reasons: {} }).overrides.radius).toBe(0)
  })
  test('간격 값이 적으면 단위는 읽지 않는다', () => {
    const r = mergeVision(pixelRead([79, 70, 229]), { spacingPx: [8, 16], reasons: {} })
    expect(r.overrides.unit).toBeUndefined()
    expect(r.evidence.unit?.code).toBe('unit.none')
  })
  test('색상각은 비슷하면 픽셀 값을 두고, 뚜렷이 다르면 AI 값으로 바꾼다', () => {
    const base = pixelRead([79, 70, 229])
    const keep = mergeVision(base, { accentHex: '#4338ca', reasons: {} })
    expect(keep.overrides.hue).toBe(base.overrides.hue)
    expect(keep.evidence.hue?.code).toBe('hue.found')
    const swap = mergeVision(base, { accentHex: '#dc2626', reasons: {} })
    // #dc2626 의 OKLCH 색상각(다이얼과 같은 기준)
    expect(Math.abs((swap.overrides.hue ?? 0) - 27)).toBeLessThanOrEqual(1)
    expect(swap.evidence.hue?.code).toBe('hue.ai')
    expect(swap.confidence.hue).toBe('medium')
  })
  test('채도 없는 AI 강조색은 무시한다', () => {
    const base = pixelRead([79, 70, 229])
    expect(mergeVision(base, { accentHex: '#888888', reasons: {} }).overrides.hue).toBe(base.overrides.hue)
  })
  test('원본은 바꾸지 않는다', () => {
    const base = pixelRead([79, 70, 229])
    const copy = JSON.stringify(base)
    mergeVision(base, { radiusPx: 8, reasons: {} })
    expect(JSON.stringify(base)).toBe(copy)
  })
})
