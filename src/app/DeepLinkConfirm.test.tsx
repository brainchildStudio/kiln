import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { setLang, t } from '../i18n'
import { en } from '../i18n/en'
import { ko } from '../i18n/ko'
import { DeepLinkConfirm } from './DeepLinkConfirm'

afterEach(() => setLang('ko'))

type P = { onClick?: () => void; children?: ReactNode }
// DeepLinkConfirm 은 훅이 없는 함수 부품이라 호출해 얻은 요소 트리에서 단추를 찾아 누를 수 있다
function buttons(node: ReactNode, out: ReactElement<P>[] = []) {
  if (Array.isArray(node)) node.forEach((c) => buttons(c, out))
  else if (isValidElement<P>(node)) {
    if (typeof node.props.onClick === 'function') out.push(node)
    buttons(node.props.children, out)
  }
  return out
}
const textOf = (node: ReactNode): string => (Array.isArray(node) ? node.map(textOf).join('') : isValidElement<P>(node) ? textOf(node.props.children) : typeof node === 'string' ? node : '')

describe('DeepLinkConfirm', () => {
  const U = 'https://example.com/a?b=1'
  test('주소와 호스트를 보이고, 가져오기와 취소 단추가 있다', () => {
    const html = renderToStaticMarkup(<DeepLinkConfirm url={U} onConfirm={() => {}} onCancel={() => {}} />)
    expect(html).toContain(U)
    expect(html).toContain('<b>example.com</b>')
    expect(html).toContain(ko['dl.url.title'])
    expect(html).toContain(ko['dl.url.lead'])
    expect(html).toContain(ko['dl.url.note'])
  })
  test('가져오기를 눌러야 onConfirm 이 불리고, 보이기만 해서는 불리지 않는다', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    const tree = DeepLinkConfirm({ url: U, onConfirm, onCancel })
    expect(onConfirm).not.toHaveBeenCalled()
    const bs = buttons(tree)
    const go = bs.find((b) => textOf(b) === ko['im.urlGo'])!
    const cancel = bs.find((b) => textOf(b) === ko['c.cancel'])!
    cancel.props.onClick!()
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
    go.props.onClick!()
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
  test('영어로도 같은 구성이다', () => {
    setLang('en')
    const html = renderToStaticMarkup(<DeepLinkConfirm url={U} onConfirm={() => {}} onCancel={() => {}} />)
    for (const k of ['dl.url.title', 'dl.url.lead', 'dl.url.note', 'dl.url.label'] as const) expect(html).toContain(en[k])
    expect(t('im.urlGo')).toBe(en['im.urlGo'])
  })
})
