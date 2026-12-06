// 어디서든 붙여넣기: 붙여 넣은 것이 그림인지 코드인지 가른다. 입력칸에 초점이 있으면 가로채지 않는다.
import { useEffect, useRef } from 'react'
import { REF_IMAGE_TYPES } from '../agent'
import type { Lang } from '../lint/analyze'
import { detectLang } from '../store/works'

export type Pasted = { kind: 'image'; index: number } | { kind: 'code'; lang: Lang; code: string } | null

/** 코드처럼 보이는가. 짧은 글이나 평범한 문장은 코드로 보지 않는다 */
export function looksLikeCode(text: string): boolean {
  const s = text.trim()
  if (s.length < 30 || !s.includes('\n')) return false
  if (/^<!doctype html|^<html[\s>]/i.test(s)) return true
  const tag = /<([a-z][\w.-]*)(\s[^<>]*)?>[\s\S]*<\/\1>|<[A-Za-z][\w.]*(\s[^<>]*)?\/>/.test(s)
  const js = /^\s*(import\s.+\sfrom\s|export\s+(default|const|function)|const\s+\w+\s*=|function\s+\w+\s*\()/m.test(s)
  return tag || (js && /<[A-Za-z]/.test(s))
}

/** files: 클립보드의 파일 목록, text: 클립보드 글. 지원하지 않는 그림이 섞여 있으면 아무것도 가져오지 않는다 */
export function classifyPaste(files: { type: string }[], text: string): Pasted {
  if (files.length) {
    const index = files.findIndex((f) => REF_IMAGE_TYPES.includes(f.type))
    return index >= 0 ? { kind: 'image', index } : null
  }
  return looksLikeCode(text) ? { kind: 'code', lang: detectLang(text) ?? 'react', code: text } : null
}

/** 글을 입력하는 자리인가(그 자리의 붙여넣기는 그대로 둔다) */
export const isEditable = (el: EventTarget | null): boolean => {
  const e = el as HTMLElement | null
  if (!e || !e.tagName) return false
  return e.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName)
}

/** Cmd/Ctrl+V 로 그림이나 코드를 붙여 넣으면 알린다. enabled 가 false 면(시트가 열려 있을 때 등) 듣지 않는다 */
export function usePasteImport(enabled: boolean, on: (p: Exclude<Pasted, null>, files: File[]) => void) {
  const cb = useRef(on)
  cb.current = on
  useEffect(() => {
    if (!enabled) return
    const h = (e: ClipboardEvent) => {
      if (isEditable(e.target) || isEditable(document.activeElement)) return
      const files = [...(e.clipboardData?.files ?? [])]
      const p = classifyPaste(files, e.clipboardData?.getData('text/plain') ?? '')
      if (!p) return
      e.preventDefault()
      cb.current(p, files)
    }
    window.addEventListener('paste', h)
    return () => window.removeEventListener('paste', h)
  }, [enabled])
}
