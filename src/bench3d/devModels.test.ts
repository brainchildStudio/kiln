import { describe, expect, it } from 'vitest'
import { FIRST_SAMPLE_ID, resolveSampleId, SAMPLES } from './devModels'

describe('기본 샘플', () => {
  it('첫 샘플은 멘치이고 목록 맨 앞', () => {
    expect(FIRST_SAMPLE_ID).toBe('sample-menchi')
    expect(SAMPLES[0].id).toBe(FIRST_SAMPLE_ID)
  })
  it('뺀 곰 샘플은 목록에 없다', () => {
    expect(SAMPLES.some((d) => /mongi|bori|soli|dami|haru/.test(d.id))).toBe(false)
  })
  it('뺀 샘플 id 는 첫 샘플로, 있는 샘플과 가져온 파일 id 는 그대로', () => {
    expect(resolveSampleId('sample-mongi')).toBe(FIRST_SAMPLE_ID)
    expect(resolveSampleId('sample-mongi-move')).toBe(FIRST_SAMPLE_ID)
    expect(resolveSampleId('sample-hochi')).toBe('sample-hochi')
    expect(resolveSampleId('abc123')).toBe('abc123')
    expect(resolveSampleId('')).toBe('')
  })
})
