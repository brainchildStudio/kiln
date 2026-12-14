import { describe, expect, it } from 'vitest'
import { needsConfirm, parseDeepLink } from './deeplink'
import { normalizeUrl } from './urlImport'

describe('parseDeepLink', () => {
  it('url 은 http, https 주소만 받는다', () => {
    expect(parseDeepLink('?url=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1')).toEqual({ kind: 'url', url: 'https://example.com/a?b=1' })
    expect(parseDeepLink('?url=http://example.com')).toEqual({ kind: 'url', url: 'http://example.com/' })
  })
  it('스킴이 없으면 https 를 붙인다', () => {
    expect(parseDeepLink('?url=example.com')).toEqual({ kind: 'url', url: 'https://example.com/' })
  })
  it('다른 스킴과 빈 값, 너무 긴 주소는 무시한다', () => {
    expect(parseDeepLink('?url=javascript:alert(1)')).toBeNull()
    expect(parseDeepLink('?url=file:///etc/passwd')).toBeNull()
    expect(parseDeepLink('?url=')).toBeNull()
    expect(parseDeepLink(`?url=https://example.com/${'a'.repeat(3000)}`)).toBeNull()
  })
  it('start=paste 만 받는다', () => {
    expect(parseDeepLink('?start=paste')).toEqual({ kind: 'paste' })
    expect(parseDeepLink('?start=other')).toBeNull()
    expect(parseDeepLink('?foo=bar')).toBeNull()
    expect(parseDeepLink('')).toBeNull()
  })
  it('url 이 있으면 url 이 먼저', () => {
    expect(parseDeepLink('?start=paste&url=example.com')).toEqual({ kind: 'url', url: 'https://example.com/' })
  })
  it('normalizeUrl 은 공백을 다듬는다', () => {
    expect(normalizeUrl('  example.com/x ')).toBe('https://example.com/x')
  })
})

describe('needsConfirm', () => {
  it('?url= 은 확인을 거치고, 서버에 나가지 않는 붙여넣기는 거치지 않는다', () => {
    expect(needsConfirm(parseDeepLink('?url=example.com')!)).toBe(true)
    expect(needsConfirm(parseDeepLink('?start=paste')!)).toBe(false)
  })
})
