// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import { host } from '../lint/vendor/tools/ds-lint/host.ts'
import { parseSync } from 'oxc-parser'
import { analyze } from '../lint/analyze'
import type { Version } from '../store/db'
import { createProject } from '../store/projects'
import { Frame } from './Frame'
import { PREVIEW_SANDBOX, SAMPLE_SANDBOX } from './sandbox'
import { Sb } from './Sb'
import { Thumb } from './Thumb'

// 점검 worker 대신 같은 분석을 바로 돌리고, 문서 조립은 실제 buildPreview 를 쓴다
vi.mock('../lint/client', async () => ({ analyzeCode: async (lang: 'react' | 'html', code: string) => analyze(lang, code) }))

beforeAll(() => {
  host.parse = parseSync as never
  // 화면에 들어왔다고 바로 알린다
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      cb: (e: { isIntersecting: boolean }[]) => void
      constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
        this.cb = cb
      }
      observe() {
        this.cb([{ isIntersecting: true }])
      }
      disconnect() {}
    },
  )
})
afterEach(cleanup)

const version: Version = { id: 'v1', workId: 'w', parentId: null, source: 'original', lang: 'html', code: '<p>x</p>', violations: [], score: 100, exceptions: [], createdAt: 0 }
const noop = () => {}

// 가져온 코드가 도는 iframe 에 allow-same-origin 이 있으면 부모 origin 에 닿는다. 세 곳 모두 넣지 않는다
const tokens = (f: Element) => (f.getAttribute('sandbox') ?? '').split(/\s+/).filter(Boolean)

describe('iframe sandbox 에 allow-same-origin 이 없다', () => {
  test('코드 미리보기(Frame)는 allow-scripts 만 갖는다', async () => {
    render(<Frame version={version} width={390} pins={false} focus={null} onPin={noop} onShowCode={noop} />)
    const f = await screen.findByTitle(/미리보기/)
    expect(f.tagName).toBe('IFRAME')
    expect(tokens(f)).toEqual(['allow-scripts'])
    expect(tokens(f)).not.toContain('allow-same-origin')
  })
  test('목록 썸네일(Thumb)은 allow-scripts 만 갖는다', async () => {
    const { container } = render(<Thumb lang="html" code="<p>x</p>" />)
    await waitFor(() => expect(container.querySelector('iframe')).toBeTruthy())
    const f = container.querySelector('iframe')!
    expect(tokens(f)).toEqual(['allow-scripts'])
    expect(tokens(f)).not.toContain('allow-same-origin')
    // 썸네일 문서도 buildPreview 를 거쳐 네트워크 제한 meta 가 들어 있다
    expect(f.getAttribute('srcdoc')).toContain(`connect-src 'none'; worker-src 'none'; form-action 'none'`)
  })
  test('스타일 샘플(Sb)은 sandbox 값이 비어 있다(스크립트도 same-origin 도 없음)', async () => {
    const p = await createProject('시험')
    const { container } = render(<Sb id={p.id} />)
    await waitFor(() => expect(container.querySelector('iframe.k-sb-frame')).toBeTruthy())
    const f = container.querySelector('iframe.k-sb-frame')!
    expect(f.getAttribute('sandbox')).toBe('')
    expect(tokens(f)).toEqual([])
  })
  test('공유 상수도 같은 값이다', () => {
    expect(PREVIEW_SANDBOX).toBe('allow-scripts')
    expect(SAMPLE_SANDBOX).toBe('')
  })
})
