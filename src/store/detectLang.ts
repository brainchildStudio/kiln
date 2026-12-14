import type { Lang } from '../lint/analyze'

/** 붙여 넣은 코드가 HTML 인지 React 인지 */
export function detectLang(code: string): Lang | null {
  const t = code.trim()
  if (!t) return null
  if (/^<!doctype html|^<html[\s>]/i.test(t)) return 'html'
  if (/\b(import|export)\b/.test(t) || /\bclassName=/.test(t) || /\breturn\s*\(?\s*</.test(t) || /=>\s*\(?\s*</.test(t)) return 'react'
  if (/^<[a-z][\s\S]*>$/i.test(t)) return 'html'
  return 'react'
}
