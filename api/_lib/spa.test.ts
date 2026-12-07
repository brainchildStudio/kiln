import { describe, expect, test } from 'vitest'
import { looksClientRendered } from './spa'

describe('looksClientRendered', () => {
  test('빈 마운트 지점만 있는 뼈대는 참', () => {
    expect(looksClientRendered('<html><body><div id="root"></div></body></html>')).toBe(true)
    expect(looksClientRendered('<body><div id="app" class="x"> </div></body>')).toBe(true)
    expect(looksClientRendered('<body><div id="__next"></div></body>')).toBe(true)
  })
  test('서버가 그린 본문이 있으면 거짓', () => {
    expect(looksClientRendered('<body><div id="root"><h1>Hello</h1></div></body>')).toBe(false)
    expect(looksClientRendered(`<body><p>${'본문 '.repeat(60)}</p><div id="root"></div></body>`)).toBe(false)
  })
  test('마운트 지점이 없으면 거짓', () => {
    expect(looksClientRendered('<body><p>짧음</p></body>')).toBe(false)
  })
})
