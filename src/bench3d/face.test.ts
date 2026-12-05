import { describe, expect, it } from 'vitest'
import { faceVisibility } from './face'

describe('기본 표정', () => {
  it('표정 부품이 여럿이면 점 눈과 웃는 입만 켠다', () => {
    const v = faceVisibility(['Menchi', 'Brows', 'EyesArc', 'EyesDot', 'EyesShut', 'MouthO', 'MouthSmile', 'MouthWavy'])!
    expect([...v].filter(([, on]) => on).map(([n]) => n)).toEqual(['EyesDot', 'MouthSmile'])
    expect(v.get('Brows')).toBe(false)
    expect(v.has('Menchi')).toBe(false)
  })
  it('표정 부품 구성이 아니면 손대지 않는다', () => {
    expect(faceVisibility(['body', 'eye', 'eye.001'])).toBeNull()
    expect(faceVisibility(['EyesDot', 'Brows'])).toBeNull()
  })
})
