// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { t } from '../i18n'
import type { Analysis } from '../lint/analyze'
import type { AuditItem } from '../preview/measure'
import type { Version } from '../store/db'
import { Frame } from './Frame'
import { PreviewBoundary } from './PreviewBoundary'

// 점검 worker 와 문서 조립은 이 시험의 관심사가 아니다. iframe 이 뜨기만 하면 된다
vi.mock('../lint/client', () => ({ analyzeCode: async (): Promise<Analysis> => ({ findings: [], errors: 0, warnings: 0, score: 100, instrumented: '', badImports: [] }) }))
vi.mock('../preview/srcdoc', () => ({ buildPreview: async () => ({ ok: true, srcdoc: '<p>x</p>' }) }))

let n = 0
const version = (): Version => ({ id: `v${++n}`, workId: 'w', parentId: null, source: 'original', lang: 'html', code: '<p>x</p>', violations: [], score: 100, exceptions: [], createdAt: 0 })
const noop = () => {}
const mount = (extra: Partial<Parameters<typeof Frame>[0]> = {}) => render(<Frame version={version()} width={390} pins focus={null} onPin={noop} onShowCode={noop} {...extra} />)

async function iframe() {
  return (await screen.findByTitle(/미리보기/)) as HTMLIFrameElement
}
// 미리보기 iframe 이 보낸 것처럼 메시지를 넣는다
const fromFrame = (f: HTMLIFrameElement, data: unknown) => act(() => void window.dispatchEvent(new MessageEvent('message', { data, source: f.contentWindow })))
const wrapHeight = (f: HTMLIFrameElement) => (f.parentElement as HTMLElement).style.height

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('미리보기 Frame 이 받는 메시지', () => {
  test('rects 가 null 이어도 앱은 그린 채로 있고 보고는 무시된다', async () => {
    mount()
    const f = await iframe()
    expect(wrapHeight(f)).toBe('400px')
    for (const rects of [null, [], 'x', 5]) fromFrame(f, { kiln: true, type: 'rects', rects, height: 900 })
    fromFrame(f, { kiln: true, type: 'rects', rects: { '0': [1, 2, NaN, 4] }, height: 900 })
    fromFrame(f, { kiln: true, type: 'rects', rects: {}, height: Infinity })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(wrapHeight(f)).toBe('400px')
    // 올바른 보고는 그대로 받는다
    fromFrame(f, { kiln: true, type: 'rects', rects: { '0': [1, 2, 3, 4] }, height: 900 })
    expect(wrapHeight(f)).toBe('900px')
  })
  test('미리보기가 보낸 오류는 라벨 아래 코드체로 보인다', async () => {
    mount()
    const f = await iframe()
    fromFrame(f, { kiln: true, type: 'error', message: 'ReferenceError: x is not defined' })
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain(t('frame.runErr'))
    const code = alert.querySelector('pre > code')
    expect(code?.textContent).toBe('ReferenceError: x is not defined')
    expect(alert.querySelector('p')).toBeNull()
  })
})

describe('미리보기 에러 경계', () => {
  test('그리다 터지면 그 자리만 안내로 바뀌고 앱 나머지는 남는다', async () => {
    // 속이 빈 핀을 그릴 때 rect 가 없으면 렌더 중에 TypeError 가 난다
    render(
      <div>
        <p>앱 나머지</p>
        <Frame version={version()} width={390} pins focus={null} measured={[{ kind: 'contrast', el: 1, tag: 'p' } as unknown as AuditItem]} onPin={noop} onShowCode={noop} />
      </div>,
    )
    const f = await iframe()
    fromFrame(f, { kiln: true, type: 'rects', rects: { '1': [1, 2, 3, 4] }, height: 500 })
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain(t('frame.crash'))
    expect(alert.textContent).toContain(t('frame.crashNote'))
    expect(screen.getByText('앱 나머지')).toBeTruthy()
  })
  test('경계 단독: 자식이 던지면 잡고, 던지지 않으면 그대로 그린다', () => {
    const Boom = () => {
      throw new Error('boom')
    }
    render(
      <div>
        <p>옆</p>
        <PreviewBoundary>
          <Boom />
        </PreviewBoundary>
        <PreviewBoundary>
          <i>정상</i>
        </PreviewBoundary>
      </div>,
    )
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByText('옆')).toBeTruthy()
    expect(screen.getByText('정상')).toBeTruthy()
  })
})
