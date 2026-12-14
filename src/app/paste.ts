// 어디서든 붙여넣기: 붙여 넣은 것이 그림인지 코드인지 가른다. 입력칸에 초점이 있으면 가로채지 않는다.
import { useEffect, useRef, useState } from 'react'
import { REF_IMAGE_TYPES } from '../agent/types'
import type { Lang } from '../lint/analyze'
import { detectLang } from '../store/detectLang'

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

const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files')

export const DROP_CODE_MAX_BYTES = 1024 * 1024
const CODE_EXT = /\.(tsx|jsx|html?)$/i

/** 끌어 놓은 파일 가르기. 그림이 있으면 그림, 없으면 코드 파일(.tsx .jsx .html) 첫 번째. big 은 용량 초과로 못 가져옴 */
export function classifyDrop(files: { type: string; name: string; size: number }[]): { kind: 'image'; index: number } | { kind: 'code'; index: number; lang: Lang } | { kind: 'big' } | null {
  const img = files.findIndex((f) => REF_IMAGE_TYPES.includes(f.type))
  if (img >= 0) return { kind: 'image', index: img }
  const code = files.findIndex((f) => CODE_EXT.test(f.name))
  if (code < 0) return null
  if (files[code].size > DROP_CODE_MAX_BYTES) return { kind: 'big' }
  return { kind: 'code', index: code, lang: /\.html?$/i.test(files[code].name) ? 'html' : 'react' }
}

/** 그림이나 코드 파일을 창에 끌어 놓으면 붙여넣기와 같은 길로 알린다. onBig 은 코드 파일이 너무 클 때. 파일을 끌고 창 위에 있는 동안 true 를 돌려준다 */
export function useDropImport(enabled: boolean, on: (p: Exclude<Pasted, null>, files: File[]) => void, onBig?: () => void) {
  const cb = useRef(on)
  cb.current = on
  const big = useRef(onBig)
  big.current = onBig
  const [dragging, setDragging] = useState(false)
  useEffect(() => {
    if (!enabled) return
    // dragenter 와 dragleave 는 자식 요소를 지날 때마다 짝으로 오므로 세어서 0 이 될 때만 끝으로 본다
    let depth = 0
    const end = () => {
      depth = 0
      setDragging(false)
    }
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth++
      setDragging(true)
    }
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && end()
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    const drop = async (e: DragEvent) => {
      end()
      if (!hasFiles(e)) return
      e.preventDefault()
      const files = [...(e.dataTransfer?.files ?? [])]
      const d = classifyDrop(files)
      if (!d) return
      if (d.kind === 'big') return big.current?.()
      if (d.kind === 'image') return cb.current({ kind: 'image', index: d.index }, files)
      cb.current({ kind: 'code', lang: d.lang, code: await files[d.index].text() }, files)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    window.addEventListener('dragend', end)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
      window.removeEventListener('dragend', end)
      window.removeEventListener('keydown', esc)
      end()
    }
  }, [enabled])
  return enabled && dragging
}
