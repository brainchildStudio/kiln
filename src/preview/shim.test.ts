import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { ALLOWED_IMPORTS } from './allow'
import { shimModules } from './shim'

type Mod = Record<string, React.ComponentType<Record<string, unknown>>>
const m = (name: string) => shimModules[name] as Mod

describe('미리보기 대체 모듈', () => {
  test('허용 목록의 react 밖 이름은 모두 대체 모듈이 있다', () => {
    for (const n of ALLOWED_IMPORTS.filter((x) => !x.startsWith('react'))) expect(shimModules[n], n).toBeTruthy()
  })
  test('lucide-react 는 어떤 이름이든 SVG 를 그린다', () => {
    const { Menu, ChevronRightIcon } = m('lucide-react')
    const out = renderToStaticMarkup(h(Menu, { size: 20, className: 'x' }))
    expect(out).toContain('<svg')
    expect(out).toContain('width="20"')
    expect(out).toContain('data-icon="Menu"')
    expect(renderToStaticMarkup(h(ChevronRightIcon))).toContain('data-icon="ChevronRight"')
    expect(m('lucide-react').Menu).toBe(Menu)
  })
  test('lucide-react 는 데이터가 있으면 실제 모양에 기본 속성과 전달 속성을 얹는다', () => {
    const g = globalThis as { __KILN_ICONS?: Record<string, string> }
    g.__KILN_ICONS = { ChevronRight: '<path d="m9 18 6-6-6-6"/>', SearchIcon: '<circle cx="11" cy="11" r="8"/>' }
    try {
      const { ChevronRight, SearchIcon, Nope } = m('lucide-react')
      const a = renderToStaticMarkup(h(ChevronRight, { size: 16, color: 'red', strokeWidth: 1, className: 'x', 'data-k': '1' }))
      expect(a).toContain('<path d="m9 18 6-6-6-6"/>')
      expect(a).toContain('width="16"')
      expect(a).toContain('stroke="red"')
      expect(a).toContain('stroke-width="1"')
      expect(a).toContain('stroke-linecap="round"')
      expect(a).toContain('fill="none"')
      expect(a).toContain('class="lucide x"')
      expect(a).toContain('data-k="1"')
      expect(renderToStaticMarkup(h(ChevronRight, { size: 12, strokeWidth: 1, absoluteStrokeWidth: true }))).toContain('stroke-width="2"')
      expect(renderToStaticMarkup(h(ChevronRight))).toContain('stroke="currentColor"')
      expect(renderToStaticMarkup(h(SearchIcon))).toContain('<circle cx="11"')
      // 데이터에 없는 이름은 자리표시, 경고 없이
      expect(renderToStaticMarkup(h(Nope))).toContain('<rect')
    } finally {
      delete g.__KILN_ICONS
    }
  })
  test('Button 은 변형과 크기 클래스를 합친다', () => {
    const { Button } = m('@/components/ui/button')
    const out = renderToStaticMarkup(h(Button, { variant: 'outline', size: 'sm', className: 'w-full' }, '확인'))
    expect(out).toContain('<button')
    expect(out).toContain('border')
    expect(out).toContain('h-8')
    expect(out).toContain('w-full')
    expect(out).toContain('확인')
  })
  test('Card, Input, Badge, Tabs, Switch, Avatar 가 그려진다', () => {
    const { Card, CardHeader, CardTitle, CardContent } = m('@/components/ui/card')
    expect(renderToStaticMarkup(h(Card, null, h(CardHeader, null, h(CardTitle, null, '제목')), h(CardContent, null, '본문')))).toContain('제목')
    expect(renderToStaticMarkup(h(m('@/components/ui/input').Input, { placeholder: 'a' }))).toContain('<input')
    expect(renderToStaticMarkup(h(m('@/components/ui/badge').Badge, { variant: 'secondary' }, 'new'))).toContain('new')
    const { Tabs, TabsList, TabsTrigger, TabsContent } = m('@/components/ui/tabs')
    const tabs = renderToStaticMarkup(h(Tabs, { defaultValue: 'a' }, h(TabsList, null, h(TabsTrigger, { value: 'a' }, 'A'), h(TabsTrigger, { value: 'b' }, 'B')), h(TabsContent, { value: 'a' }, '가'), h(TabsContent, { value: 'b' }, '나')))
    expect(tabs).toContain('가')
    expect(tabs).not.toContain('나')
    expect(renderToStaticMarkup(h(m('@/components/ui/switch').Switch, { defaultChecked: true }))).toContain('aria-checked="true"')
    expect(renderToStaticMarkup(h(m('@/components/ui/avatar').Avatar, null, h(m('@/components/ui/avatar').AvatarFallback, null, 'JY')))).toContain('JY')
  })
  test('cn 은 @/lib/utils 에서 나온다', () => {
    expect((shimModules['@/lib/utils'] as { cn: (...a: string[]) => string }).cn('p-2', 'p-4')).toBe('p-4')
  })
})
