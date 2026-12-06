import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { cleanSource, codeFromZip, GeneratorError, mergeFiles, pickEntry, resolveLocal, takeImports } from './generator'

describe('cleanSource', () => {
  it('앞의 use client 를 지운다', () => {
    expect(cleanSource('"use client"\nimport a from "b"\n')).toBe('import a from "b"\n')
    expect(cleanSource("'use client';\n\nexport default 1")).toBe('\nexport default 1')
  })
  it('주석 뒤의 지시어도 지우고 본문 속 문자열은 둔다', () => {
    expect(cleanSource('// hi\n"use client"\nconst x = 1')).toBe('// hi\nconst x = 1')
    expect(cleanSource('const s = "use client"')).toBe('const s = "use client"')
  })
})

describe('takeImports', () => {
  it('종류별로 읽는다', () => {
    const { imports, body } = takeImports(`import React, { useState as us, type FC } from 'react'\nimport type { X } from './x'\nimport * as L from "lucide-react"\nimport './a.css'\nconst a = 1\n`)
    expect(imports[0]).toMatchObject({ source: 'react', def: 'React', named: [{ imported: 'useState', local: 'us' }], typeOnly: false })
    expect(imports[1].typeOnly).toBe(true)
    expect(imports[2].ns).toBe('L')
    expect(imports[3].bare).toBe(true)
    expect(body.trim()).toBe('const a = 1')
  })
})

describe('resolveLocal', () => {
  const files = { 'app/page.tsx': '', 'components/hero.tsx': '', 'lib/utils.ts': '', 'src/components/card/index.tsx': '' }
  it('상대 경로와 @/ 를 푼다', () => {
    expect(resolveLocal(files, 'app/page.tsx', '../components/hero')).toBe('components/hero.tsx')
    expect(resolveLocal(files, 'app/page.tsx', '@/components/hero')).toBe('components/hero.tsx')
    expect(resolveLocal(files, 'app/page.tsx', '@/components/card')).toBe('src/components/card/index.tsx')
    expect(resolveLocal(files, 'app/page.tsx', './nope')).toBeNull()
  })
})

describe('pickEntry', () => {
  it('page.tsx, App.tsx 순', () => {
    expect(pickEntry({ 'src/App.tsx': 'export default function A(){return <div/>}', 'app/page.tsx': 'export default function P(){return <div/>}' })).toBe('app/page.tsx')
    expect(pickEntry({ 'a/src/App.tsx': 'export default function A(){return <div/>}', 'src/main.tsx': 'x' })).toBe('a/src/App.tsx')
  })
  it('없으면 첫 default export 의 JSX 파일, layout 과 ui 는 건너뜀', () => {
    const files = { 'app/layout.tsx': 'export default function L(){return <html/>}', 'components/ui/button.tsx': 'export default 1', 'components/Hero.tsx': 'export default function H(){return <div/>}' }
    expect(pickEntry(files)).toBe('components/Hero.tsx')
    expect(pickEntry({ 'x.ts': '' })).toBeNull()
  })
})

describe('mergeFiles', () => {
  it('상대 import 를 한 파일로 붙인다', () => {
    const files = {
      'app/page.tsx': `"use client"\nimport { useState } from 'react'\nimport Hero from '../components/hero'\nimport { Tag, type TagProps } from '@/components/tag'\nimport { Button } from '@/components/ui/button'\nexport default function Page() {\n  return <div><Hero /><Tag /><Button /></div>\n}\n`,
      'components/hero.tsx': `import { Star } from 'lucide-react'\nimport { useState } from 'react'\nexport default function Hero() { return <h1><Star /></h1> }\n`,
      'components/tag.tsx': `export interface TagProps { a: string }\nexport const Tag = () => <b>t</b>\n`,
    }
    const m = mergeFiles(files)
    expect(m.entry).toBe('app/page.tsx')
    expect(m.files).toBe(3)
    expect(m.code).not.toContain('use client')
    expect(m.code).not.toMatch(/from '\.\.?\//)
    expect(m.code).toContain("import { Button } from '@/components/ui/button'")
    expect(m.code.match(/from 'react'/g)).toHaveLength(1)
    expect(m.code).toContain('function Hero()')
    expect(m.code).toContain('const Tag =')
    expect(m.code).toContain('export default function Page()')
    expect(m.code).not.toContain('export default function Hero')
  })
  it('default 를 다른 이름으로 받으면 별칭을 둔다', () => {
    const m = mergeFiles({ 'App.tsx': `import Foo from './b'\nexport default function App(){return <Foo/>}`, 'b.tsx': `export default function () { return <i/> }` })
    expect(m.code).toMatch(/function __default_\d+_\d+\(\)/)
    expect(m.code).toMatch(/const Foo = __default_/)
  })
  it('못 푸는 import 와 이름 충돌은 오류', () => {
    expect(() => mergeFiles({ 'App.tsx': `import X from './x'\nexport default function App(){return <X/>}` })).toThrow(GeneratorError)
    expect(() => mergeFiles({ 'App.tsx': `import { A } from './a'\nconst h = 1\nexport default function App(){return <A/>}`, 'a.tsx': `const h = 2\nexport const A = () => <i>{h}</i>` })).toThrow(/h/)
  })
  it('돌고 도는 import 도 멈춘다', () => {
    const m = mergeFiles({ 'App.tsx': `import { B } from './b'\nexport default function App(){return <B/>}`, 'b.tsx': `import App from './App'\nexport const B = () => <i/>` })
    expect(m.code).toContain('const B')
  })
})

describe('codeFromZip', () => {
  it('zip 을 읽어 한 파일로 만든다', () => {
    const zip = zipSync({
      'proj/app/page.tsx': strToU8(`import C from '../components/c'\nexport default function P(){return <C/>}`),
      'proj/components/c.tsx': strToU8(`export default function C(){return <p/>}`),
      'proj/node_modules/x/index.js': strToU8('bad'),
      'proj/README.md': strToU8('hi'),
    })
    const m = codeFromZip(zip)
    expect(m.entry).toBe('proj/app/page.tsx')
    expect(m.files).toBe(2)
  })
  it('zip 이 아니면 오류', () => {
    expect(() => codeFromZip(new Uint8Array([1, 2, 3]))).toThrow(GeneratorError)
  })
})
