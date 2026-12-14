import { describe, expect, test } from 'vitest'
import { parseSync } from 'oxc-parser'
import { host } from '../lint/vendor/tools/ds-lint/host.ts'
import { analyze } from '../lint/analyze'
import example from '../lint/vendor/transfer-confirm.example.tsx?raw'
import type { LucideData } from './lucide'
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
  const NET = `connect-src 'none'; worker-src 'none'; form-action 'none'`
  const meta = (extra = '') => `<meta http-equiv="Content-Security-Policy" content="${extra}${NET}">`
  const lockPart = `script-src ${O}/preview/runtime.js; object-src 'none'; base-uri 'none'; `
  test('주소로 가져온 판(locked)은 맨 앞에 스크립트 제한과 네트워크 제한을 한 meta 로 붙이고 런타임은 그대로 둔다', async () => {
    const b = await buildPreview('html', analyze('html', '<body><p>a</p></body>'), O, undefined, undefined, true)
    if (!b.ok) throw new Error(b.message)
    expect(b.srcdoc.startsWith(meta(lockPart))).toBe(true)
    expect(b.srcdoc).toContain(`<script src="${O}/preview/runtime.js"></script></body>`)
    // 제한은 내용보다 앞에 있어 내용이 먼저 돌 수 없다
    expect(b.srcdoc.indexOf('Content-Security-Policy')).toBeLessThan(b.srcdoc.indexOf('<p'))
  })
  test('locked 에서 doctype 이 있으면 그 바로 뒤에 붙여 쿼크스 모드가 되지 않게 한다', async () => {
    const b = await buildPreview('html', analyze('html', '<!DOCTYPE html><html><body><p>a</p></body></html>'), O, undefined, undefined, true)
    if (!b.ok) throw new Error(b.message)
    expect(b.srcdoc.startsWith('<!DOCTYPE html><meta http-equiv="Content-Security-Policy"')).toBe(true)
  })
  test('HTML 판(locked 아님)에도 네트워크 제한이 맨 앞에 들어가고 스크립트 제한은 없다', async () => {
    const h = await buildPreview('html', analyze('html', '<body><p>a</p></body>'), O)
    if (!h.ok) throw new Error(h.message)
    expect(h.srcdoc.startsWith(meta())).toBe(true)
    expect(h.srcdoc).not.toContain('script-src')
    const d = await buildPreview('html', analyze('html', '<!doctype html><body><p>a</p></body>'), O)
    expect(d.ok && d.srcdoc.startsWith('<!doctype html>' + meta())).toBe(true)
  })
  test('React 판에는 네트워크 제한이 문자셋 선언 바로 뒤에 항상 들어간다(locked 여도 같다)', async () => {
    for (const locked of [false, true]) {
      const r = await buildPreview('react', analyze('react', 'export default () => <div />'), O, undefined, async () => null, locked)
      if (!r.ok) throw new Error(r.message)
      expect(r.srcdoc).toContain(`<meta charset="utf-8">${meta()}`)
      expect(r.srcdoc).not.toContain('script-src')
      expect(r.srcdoc.indexOf('Content-Security-Policy')).toBeLessThan(r.srcdoc.indexOf('<script'))
    }
  })
})

describe('lucide 아이콘 데이터', () => {
  const data: LucideData = { i: { 'chevron-right': '<path d="m9 18 6-6-6-6"/>', house: '<path d="h"/>', 'grid-2x2': '<path d="g"/>' }, n: { Home: 'house' } }
  const calls: string[] = []
  const load = async (o: string) => (calls.push(o), data)
  test('쓰인 이름만 srcdoc 에 인라인한다', async () => {
    const code = `import { ChevronRight, Home as H, Missing } from 'lucide-react'\nexport default () => <div><ChevronRight /><H /><Missing /></div>`
    const b = await buildPreview('react', analyze('react', code), O, undefined, load)
    if (!b.ok) throw new Error(b.message)
    expect(b.srcdoc).toContain('window.__KILN_ICONS={"ChevronRight":"\\u003cpath d=')
    expect(b.srcdoc).toContain('"Home":')
    expect(b.srcdoc).not.toContain('grid-2x2')
    expect(b.srcdoc).not.toContain('"Missing"')
    expect(b.srcdoc.indexOf('__KILN_ICONS')).toBeLessThan(b.srcdoc.indexOf('/preview/runtime.js'))
  })
  test('lucide 를 안 쓰면 데이터를 받지 않고, 못 받아도 문서는 만들어진다', async () => {
    calls.length = 0
    const a = await buildPreview('react', analyze('react', 'export default () => <div />'), O, undefined, load)
    expect(a.ok && a.srcdoc).not.toContain('__KILN_ICONS')
    expect(calls).toEqual([])
    const b = await buildPreview('react', analyze('react', `import { Menu } from 'lucide-react'\nexport default () => <Menu />`), O, undefined, async () => null)
    expect(b.ok && b.srcdoc).not.toContain('__KILN_ICONS')
  })
})

describe('허용 import', () => {
  const ok = async (code: string) => buildPreview('react', analyze('react', code), O)
  test('lucide-react, clsx, tailwind-merge, shadcn 부품, utils 는 오류가 아니다', async () => {
    const b = await ok(`import { Menu } from 'lucide-react'\nimport clsx from 'clsx'\nimport { twMerge } from 'tailwind-merge'\nimport { cn } from '@/lib/utils'\nimport { Button } from '@/components/ui/button'\nimport { Card } from '@/components/ui/card'\nexport default function A() { return <div className={cn('p-4')}><Button><Menu /></Button><Card /></div> }`)
    expect(b.ok).toBe(true)
  })
  test('import type 은 세지 않는다', async () => {
    expect((await ok(`import type { Foo } from 'some-lib'\nimport { type Bar } from 'react'\nexport default function A() { return <div /> }`)).ok).toBe(true)
  })
  test('허용 밖은 목록을 안내하는 오류', async () => {
    const b = await ok(`import { motion } from 'framer-motion'\nexport default () => <div />`)
    expect(b).toMatchObject({ ok: false, line: 1 })
    expect(!b.ok && b.message).toContain('lucide-react')
    expect((await ok(`import { Accordion } from '@/components/ui/accordion'\nexport default () => <div />`)).ok).toBe(false)
  })
  test('미리보기 문서에 shadcn 색과 dark 변형이 들어가고 외부 주소는 없다', async () => {
    const b = await ok(`export default () => <div className="dark:bg-black bg-primary" />`)
    if (!b.ok) throw new Error(b.message)
    expect(b.srcdoc).toContain('@custom-variant dark')
    expect(b.srcdoc).toContain('--color-primary')
    expect(b.srcdoc.match(/https?:\/\/[^"'\s]+/g)?.every((u) => u.startsWith(O))).toBe(true)
  })
})
