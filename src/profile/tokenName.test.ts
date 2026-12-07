import { describe, expect, it } from 'vitest'
import { tokenLabel } from './tokenName'
import { setLang } from '../i18n'

describe('tokenLabel', () => {
  it('토큰 이름을 사람이 읽는 말로 바꾼다', () => {
    setLang('ko')
    expect(tokenLabel('accent-500')).toBe('강조색 500')
    expect(tokenLabel('neutral-50')).toBe('회색 50')
    expect(tokenLabel('surface-canvas')).toBe('바탕')
    expect(tokenLabel('text-muted')).toBe('글자색')
    expect(tokenLabel('status-negative')).toBe('빨강(오류)')
    expect(tokenLabel('trend-down-text')).toBe('하락 표시 글자색')
  })
  it('모르는 이름은 그대로 둔다', () => {
    setLang('ko')
    expect(tokenLabel('--foo-bar')).toBe('foo-bar')
  })
})
