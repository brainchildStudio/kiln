import { describe, expect, it } from 'vitest'
import { classifyDrop, classifyPaste, DROP_CODE_MAX_BYTES, isEditable, looksLikeCode } from './paste'
import { imageProblem, IMAGE_MAX_BYTES } from './image'

const REACT = `import { useState } from 'react'\nexport default function A() {\n  return <div className="p-4">hi</div>\n}\n`

describe('looksLikeCode', () => {
  it('React 와 HTML 코드는 코드로 본다', () => {
    expect(looksLikeCode(REACT)).toBe(true)
    expect(looksLikeCode('<!doctype html>\n<html><body>x</body></html>')).toBe(true)
    expect(looksLikeCode('<div class="a">\n  <p>hello there</p>\n</div>')).toBe(true)
  })
  it('평범한 글과 짧은 글은 코드로 보지 않는다', () => {
    expect(looksLikeCode('안녕하세요 오늘 회의는 3시에 있습니다.\n다음 주 일정도 알려 드릴게요 감사합니다')).toBe(false)
    expect(looksLikeCode('<b>x</b>')).toBe(false)
    expect(looksLikeCode('')).toBe(false)
    expect(looksLikeCode('a < b and c > d\nsome long enough sentence to pass the length gate here')).toBe(false)
  })
})

describe('classifyPaste', () => {
  it('그림 파일이 있으면 그림', () => {
    expect(classifyPaste([{ type: 'image/png' }], '')).toEqual({ kind: 'image', index: 0 })
    expect(classifyPaste([{ type: 'text/plain' }, { type: 'image/webp' }], REACT)).toEqual({ kind: 'image', index: 1 })
  })
  it('지원하지 않는 그림은 글이 있어도 가져오지 않는다', () => {
    expect(classifyPaste([{ type: 'image/svg+xml' }], REACT)).toBeNull()
  })
  it('코드 글은 종류를 감지해 코드로', () => {
    const p = classifyPaste([], REACT)
    expect(p).toMatchObject({ kind: 'code', lang: 'react' })
    expect(classifyPaste([], '<!doctype html>\n<html><body>x</body></html>')).toMatchObject({ kind: 'code', lang: 'html' })
  })
  it('코드도 그림도 아니면 null', () => {
    expect(classifyPaste([], 'just words')).toBeNull()
  })
})

describe('classifyDrop', () => {
  const f = (name: string, type = '', size = 100) => ({ name, type, size })
  it('그림이 있으면 그림', () => {
    expect(classifyDrop([f('a.tsx'), f('a.png', 'image/png')])).toEqual({ kind: 'image', index: 1 })
  })
  it('코드 파일은 확장자로 종류를 가른다', () => {
    expect(classifyDrop([f('Card.tsx')])).toEqual({ kind: 'code', index: 0, lang: 'react' })
    expect(classifyDrop([f('page.html')])).toEqual({ kind: 'code', index: 0, lang: 'html' })
  })
  it('너무 큰 코드와 모르는 파일', () => {
    expect(classifyDrop([f('Big.tsx', '', DROP_CODE_MAX_BYTES + 1)])).toEqual({ kind: 'big' })
    expect(classifyDrop([f('a.pdf', 'application/pdf')])).toBeNull()
    expect(classifyDrop([f('a.svg', 'image/svg+xml')])).toBeNull()
  })
})

describe('isEditable', () => {
  it('입력 요소와 편집 가능 요소', () => {
    expect(isEditable({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true)
    expect(isEditable({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true)
    expect(isEditable({ tagName: 'DIV', isContentEditable: false } as unknown as EventTarget)).toBe(false)
    expect(isEditable(null)).toBe(false)
  })
})

describe('imageProblem', () => {
  it('종류와 용량을 가른다', () => {
    expect(imageProblem({ type: 'image/png', size: 10 })).toBeNull()
    expect(imageProblem({ type: 'image/svg+xml', size: 10 })).toBe('type')
    expect(imageProblem({ type: 'image/jpeg', size: IMAGE_MAX_BYTES + 1 })).toBe('size')
  })
})
