import { describe, expect, test } from 'vitest'
import { parseSync } from 'oxc-parser'
import { host } from '../lint/vendor/tools/ds-lint/host.ts'
import { analyze } from '../lint/analyze'
import example from '../lint/vendor/transfer-confirm.example.tsx?raw'
import { buildPreview } from './srcdoc'

host.parse = parseSync as never
const O = 'http://x.test'

describe('미리보기 문서', () => {
  test('React 는 변환한 JS 와 번들 런타임을 넣고 외부 주소가 없다', async () => {
    const b = await buildPreview('react', analyze('react', example), O)
    if (!b.ok) throw new Error(b.message)
    expect(b.srcdoc).toContain('data-kiln-el')
    expect(b.srcdoc).toContain(`${O}/preview/runtime.js`)
    expect(b.srcdoc.match(/https?:\/\/[^"'\s]+/g)?.every((u) => u.startsWith(O))).toBe(true)
  })
  test('react 밖 import 와 문법 오류는 오류 상태', async () => {
    const a = await buildPreview('react', analyze('react', 'import x from "lodash"\nexport default () => <div/>'), O)
    expect(a).toMatchObject({ ok: false, line: 1 })
    const b = await buildPreview('react', analyze('react', 'export default () => <div><p></div>'), O)
    expect(b.ok).toBe(false)
  })
  test('HTML 은 그대로 두고 런타임만 붙인다', async () => {
    const b = await buildPreview('html', analyze('html', '<body><p>a</p></body>'), O)
    expect(b.ok && b.srcdoc).toContain('runtime.js"></script></body>')
  })
})
