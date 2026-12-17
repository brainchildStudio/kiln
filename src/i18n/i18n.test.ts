import { afterEach, describe, expect, test, vi } from 'vitest'
import { en } from './en'
import { ko } from './ko'
import { getLang, resolveLang, setLang, t } from './index'

afterEach(() => setLang('ko'))

const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')

describe('i18n', () => {
  test('ko 와 en 은 같은 키를 갖는다', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ko).sort())
  })
  test('두 언어의 {변수} 가 같다', () => {
    for (const k of (Object.keys(ko) as (keyof typeof ko)[]).filter((x) => x !== 'time.date')) expect([k, vars(en[k])]).toEqual([k, vars(ko[k])])
  })
  test('em-dash 를 쓰지 않는다', () => {
    for (const d of [ko, en]) for (const v of Object.values(d)) expect(v).not.toContain(String.fromCharCode(0x2014))
  })
  test('en 에는 한글이 없다', () => {
    const left = Object.entries(en).filter(([, v]) => /[가-힣]/.test(v)).map(([k]) => k)
    expect(left).toEqual([])
  })
  test('언어를 바꾸면 t 가 따라간다', () => {
    setLang('en')
    expect(getLang()).toBe('en')
    expect(t('c.cancel')).toBe(en['c.cancel'])
    setLang('ko')
    expect(t('c.cancel')).toBe(ko['c.cancel'])
  })
  test('쓰는 언어 사전이 없으면 기본 언어(en) 문구로 떨어진다', async () => {
    const { addDict } = await import('./index')
    addDict('ko', undefined as never)
    try {
      expect(t('c.cancel')).toBe(en['c.cancel'])
    } finally {
      addDict('ko', ko)
    }
  })
  test('변수 채우기', () => {
    setLang('en')
    expect(t('w3.points', { n: 3 })).toBe('3 pts')
  })
})

describe('첫 방문 언어', () => {
  test('저장된 언어가 있으면 브라우저 언어보다 앞선다', () => {
    expect(resolveLang('en', ['ko-KR'])).toBe('en')
    expect(resolveLang('ko', ['en-US'])).toBe('ko')
  })
  test('저장이 없으면 브라우저 언어를 따른다', () => {
    expect(resolveLang(null, ['ko-KR', 'en'])).toBe('ko')
    expect(resolveLang(null, ['ko'])).toBe('ko')
    expect(resolveLang(undefined, ['en-US', 'ko'])).toBe('en')
    expect(resolveLang('fr', ['KO-kr'])).toBe('ko')
  })
  test('지원하지 않는 언어와 빈 목록은 영어, 목록 중 처음 만나는 지원 언어를 쓴다', () => {
    expect(resolveLang(null, ['ja-JP'])).toBe('en')
    expect(resolveLang(null, [])).toBe('en')
    expect(resolveLang(null, ['ja-JP', 'ko-KR'])).toBe('ko')
  })
  test('모듈을 처음 읽을 때 저장 언어가 없으면 navigator 언어로 시작한다', async () => {
    const boot = async (stored: string | null, languages: string[]) => {
      vi.resetModules()
      vi.stubGlobal('localStorage', { getItem: () => stored, setItem: () => {} })
      vi.stubGlobal('navigator', { languages, language: languages[0] })
      return (await import('./index')).getLang()
    }
    expect(await boot(null, ['ko-KR'])).toBe('ko')
    expect(await boot(null, ['en-US'])).toBe('en')
    expect(await boot('en', ['ko-KR'])).toBe('en')
    vi.unstubAllGlobals()
  })
})

describe('홈 문구', () => {
  const homeKeys = (Object.keys(ko) as (keyof typeof ko)[]).filter((k) => k.startsWith('home.') || k.startsWith('im.urlErr.') || k === 'dnd.big')
  test('제목은 「시안 점검」', () => {
    expect(ko['home.title']).toBe('시안 점검')
  })
  test('화면 문구에 개발 말(DESIGN.md)이 없다', () => {
    expect(homeKeys.filter((k) => ko[k].includes('DESIGN.md'))).toEqual([])
  })
  test('홈 문구와 오류문은 명사형이라 「~합니다」「~습니다」「~세요」로 끝나지 않는다', () => {
    expect(homeKeys.filter((k) => /(합니다|습니다|입니다|세요|해요|[ㅂ]니다)[.!]?$/.test(ko[k]))).toEqual([])
  })
})
