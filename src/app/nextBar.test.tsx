import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { unzipSync, strFromU8 } from 'fflate'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { setLang, t } from '../i18n'
import { ko } from '../i18n/ko'
import { MissingWork } from './MissingWork'
import { NextBar, ScoreExNote } from './NextBar'
import { blockedWhy, nextAction, type Next, type NextIn } from './nextAction'
import { rebuildZip, saveZip } from './redownload'
import type { Version } from '../store/db'

afterEach(() => setLang('ko'))

const base: NextIn = { fired: false, edited: false, parsed: true, parseErr: false, open: 0, fixable: 0, fixBusy: false }
const noop = () => {}
const html = (n: Next, extra: Partial<Parameters<typeof NextBar>[0]> = {}) =>
  renderToStaticMarkup(<NextBar next={n} fixBusy={false} onFix={noop} onRest={noop} onFire={noop} onRedownload={noop} {...extra} />)

// NextBar 는 훅이 없는 함수 부품이라, 호출해 얻은 요소 트리에서 단추를 찾아 누를 수 있다
function buttons(node: ReactNode, out: ReactElement<{ onClick?: () => void; children?: ReactNode }>[] = []) {
  if (Array.isArray(node)) node.forEach((c) => buttons(c, out))
  else if (isValidElement<{ onClick?: () => void; children?: ReactNode }>(node)) {
    if (typeof node.props.onClick === 'function') out.push(node)
    buttons(node.props.children, out)
  }
  return out
}
const textOf = (node: ReactNode): string => (Array.isArray(node) ? node.map(textOf).join('') : isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '')
const press = (el: ReactElement, label: string) => {
  const b = buttons(el).find((x) => textOf(x.props.children).includes(label))
  expect(b, label).toBeTruthy()
  b!.props.onClick!()
}

describe('지금 할 일: 단계', () => {
  test('자동 고침 -> 남은 N곳 -> 굽기 -> 굽기 완료 로 바뀐다', () => {
    const fix = nextAction({ ...base, open: 35, fixable: 22 })
    const rest = nextAction({ ...base, open: 13 })
    const fire = nextAction({ ...base })
    const done = nextAction({ ...base, fired: true })
    expect([fix.kind, rest.kind, fire.kind, done.kind]).toEqual(['fix', 'rest', 'fire', 'done'])
    expect(html(fix)).toContain('안전한 것 자동 고침(22개)')
    expect(html(rest)).toContain('남은 13곳 처리')
    expect(html(rest)).not.toContain('자동 고침')
    expect(html(fire)).toContain('굽기')
    expect(html(fire)).not.toContain('남은 ')
    expect(html(done)).toContain('zip 다시 내려받기')
  })
  test('자동 고침 중에는 버튼이 꺼진다', () => {
    const fix = nextAction({ ...base, open: 3, fixable: 2, fixBusy: true })
    expect(html(fix, { fixBusy: true })).toMatch(/<button[^>]*disabled=""[^>]*>[^<]*(<[^>]*>)*[^<]*안전한 것 자동 고침/)
  })
  test('점검 중, 코드 읽기 실패, 스타일 저장 전에는 행동 버튼 없이 이유만 보인다', () => {
    for (const [i, why] of [
      [{ parsed: false }, '점검 중'],
      [{ parseErr: true }, '코드 읽기 실패'],
      [{ edited: true, open: 4 }, '스타일을 저장하거나 되돌린 뒤 굽기'],
    ] as [Partial<NextIn>, string][]) {
      const n = nextAction({ ...base, ...i })
      expect(html(n)).toContain(why)
      expect(html(n)).not.toContain('<button')
    }
  })
  test('자동 고침을 아직 계산 중이면 남은 곳 단계로 건너뛰지 않는다', () => {
    expect(nextAction({ ...base, open: 5, fixable: 0, fixBusy: true }).kind).toBe('wait')
  })
})

describe('지금 할 일: 굽기가 막힌 이유', () => {
  test('title 이 아니라 보이는 글자로 그려진다', () => {
    for (const n of [nextAction({ ...base, open: 35, fixable: 22 }), nextAction({ ...base, open: 13 })]) {
      const h = html(n)
      expect(h).toContain(`<p class="k-next-why">`)
      expect(h).toContain(`남은 ${n.open}곳 처리 뒤 굽기`)
      expect(h).not.toContain('title=')
      expect(h).not.toContain('k-sr')
    }
  })
  test('막히지 않았으면 이유가 없다', () => {
    expect(blockedWhy(nextAction({ ...base }))).toBeNull()
    expect(blockedWhy(nextAction({ ...base, fired: true }))).toBeNull()
  })
  test('영어도 같은 구조', () => {
    setLang('en')
    const n = nextAction({ ...base, open: 13 })
    expect(html(n)).toContain('Handle the 13 left, then fire')
    expect(html(n)).toContain('Handle the 13 left</button>')
  })
})

describe('지금 할 일: 주색은 굽기 하나', () => {
  test('굽기 단계에서만 주황 버튼이 하나 있다', () => {
    const kinds: Next[] = [nextAction({ ...base, open: 35, fixable: 22 }), nextAction({ ...base, open: 13 }), nextAction({ ...base, fired: true }), nextAction({ ...base, parsed: false })]
    for (const n of kinds) expect(html(n)).not.toContain('is-fire')
    const fire = html(nextAction({ ...base }))
    expect(fire.match(/is-fire/g)).toHaveLength(1)
  })
  test('단추 행동이 이어진다', () => {
    const fn = { onFix: vi.fn(), onRest: vi.fn(), onFire: vi.fn(), onRedownload: vi.fn(), onAsk: vi.fn() }
    const el = (n: Next) => NextBar({ next: n, fixBusy: false, ...fn })
    press(el(nextAction({ ...base, open: 3, fixable: 1 })), '안전한 것 자동 고침')
    press(el(nextAction({ ...base, open: 3 })), '남은 3곳 처리')
    press(el(nextAction({ ...base })), '굽기')
    expect([fn.onFix, fn.onRest, fn.onFire].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
    press(el(nextAction({ ...base, open: 3 })), '다시 요청')
    expect(fn.onAsk).toHaveBeenCalledOnce()
  })
})

const ver = (code: string): Version =>
  ({ id: 'v1', workId: 'w1', n: 2, source: 'fired', lang: 'html', code, score: 100, violations: [], exceptions: [], createdAt: 1 }) as unknown as Version

describe('굽은 뒤 zip 다시 내려받기', () => {
  test('구운 단계에 단추가 있고 누르면 다시 받기가 시작된다', () => {
    const onRedownload = vi.fn()
    const el = NextBar({ next: nextAction({ ...base, fired: true }), fixBusy: false, onFix: noop, onRest: noop, onFire: noop, onRedownload })
    press(el, t('nb.redownload'))
    expect(onRedownload).toHaveBeenCalledOnce()
  })
  test('같은 이름의 zip 에 코드, 스타일 파일, 보고서가 모두 담긴다', () => {
    const z = rebuildZip({ workName: '러닝 요약', version: ver('<p>hi</p>'), versions: [ver('<p>hi</p>')], tokensCss: ':root{--a:1}' })
    expect(z.name).toBe('러닝 요약-kiln.zip')
    const files = unzipSync(z.bytes)
    expect(Object.keys(files).sort()).toEqual(['work.html', 'kiln-report.md', 'tokens.css'].sort())
    expect(strFromU8(files['work.html'])).toBe('<p>hi</p>')
  })
  test('내려받기는 링크를 만들어 누른다', () => {
    const a = { href: '', download: '', click: vi.fn() }
    vi.stubGlobal('document', { createElement: () => a })
    vi.stubGlobal('window', { setTimeout: vi.fn() })
    try {
      saveZip(new Uint8Array([1, 2, 3]), 'x-kiln.zip')
      expect(a.download).toBe('x-kiln.zip')
      expect(a.href).toMatch(/^blob:/)
      expect(a.click).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('점수 옆 예외 건수', () => {
  test('예외가 있을 때만 보인다', () => {
    expect(renderToStaticMarkup(<ScoreExNote n={0} />)).toBe('')
    expect(renderToStaticMarkup(<ScoreExNote n={13} />)).toContain('예외 13건 제외')
  })
})

describe('없는 시안 화면', () => {
  test('프로젝트로 돌아가기 링크가 있다', () => {
    const h = renderToStaticMarkup(<MissingWork />)
    expect(h).toContain('href="/projects"')
    expect(h).toContain('프로젝트로 돌아가기')
  })
})

describe('새 문구', () => {
  test('굽기 막힘 문구는 명사형으로 끝난다', () => {
    for (const k of ['wk.fireWhy', 'nb.parseWhy', 'nb.rest', 'nb.redownload', 'nb.back', 'nb.label', 'nb.zero', 'nb.done', 'pn.scoreEx'] as const) {
      expect(ko[k], k).not.toMatch(/(니다|세요|요)\.?$/)
    }
  })
})
