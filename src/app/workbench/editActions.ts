// 고치기: 자동 고침, 코드 직접 고쳐 저장, 고칠 값 후보 반영, 예외로 두기와 풀기
import { useEffect, useState } from 'react'
import { t } from '../../i18n'
import type { Finding } from '../../lint/analyze'
import { analyzeCode, autofixCode } from '../../lint/client'
import type { ExceptionRec, Version, Work } from '../../store/db'
import { addExceptions, openFindings, removeException, removeExceptions } from '../../store/exceptions'
import type { ResolvedStyle } from '../../store/projects'
import { addVersion, setExceptions } from '../../store/works'
import { fixedCode } from '../fixPick'
import type { Base, Set } from './base'

export interface FixPreview {
  fixed: number
  text: string
  busy: boolean
}

// 지금 판에서 자동 고침이 얼마나 먹는지 미리 계산해 버튼에 개수를 보여 준다
export function useAutofixPreview(cur: Version | undefined, lintConfig: ResolvedStyle['lintConfig']) {
  const [fix, setFix] = useState<FixPreview>({ fixed: 0, text: '', busy: true })
  useEffect(() => {
    if (!cur) return
    let dead = false
    setFix({ fixed: 0, text: '', busy: true })
    autofixCode(cur.lang, cur.code, lintConfig).then((r) => !dead && setFix({ fixed: r.fixed, text: r.text, busy: false }))
    return () => {
      dead = true
    }
  }, [cur, lintConfig])
  return [fix, setFix] as const
}

interface Opts {
  /** 저장 전 스타일 편집값으로 다시 잰 지금 판 */
  liveCur: Version | undefined
  fixText: string
  draft: string | null
  exTarget: Finding | null
  addAndShow: (w: Work, v: Version) => void
  replaceVersion: (v: Version, w: Work) => void
  setFix: Set<FixPreview>
  setSaving: Set<boolean>
  setPicking: Set<boolean>
  setDraft: Set<string | null>
  /** 예외 시트를 닫고 초점을 푼다 */
  closeException: () => void
  /** 방금 한 번에 예외로 둔 묶음(되돌리기 줄이 쓴다) */
  setLastEx: Set<ExceptionRec[]>
}

export function editActions({ work, cur, lintConfig, guard }: Base, { liveCur, fixText, draft, exTarget, addAndShow, replaceVersion, setFix, setSaving, setPicking, setDraft, closeException, setLastEx }: Opts) {
  const runFix = guard(async () => {
    if (!work || !cur) return
    setFix((f) => ({ ...f, busy: true }))
    try {
      const analysis = await analyzeCode(cur.lang, fixText, lintConfig)
      const r = await addVersion(work, cur, 'autofix', fixText, analysis)
      addAndShow(r.work, r.version)
    } finally {
      setFix((f) => ({ ...f, busy: false }))
    }
  })
  const saveDraft = guard(async () => {
    if (!work || !cur || draft === null) return
    setSaving(true)
    try {
      const analysis = await analyzeCode(cur.lang, draft, lintConfig)
      const r = await addVersion(work, cur, 'manual', draft, analysis)
      addAndShow(r.work, r.version)
      setDraft(null)
    } finally {
      setSaving(false)
    }
  })
  // 고칠 값 후보 하나를 코드에 반영해 새 판으로 둔다(되돌리기는 판 기록)
  const applyPick = guard(async (f: Finding, text: string, all: boolean) => {
    if (!work || !cur) return
    const r0 = fixedCode(cur.code, openFindings(liveCur ?? cur), f, text, all)
    if (!r0) throw new Error(t('fx.stale'))
    setPicking(true)
    try {
      const analysis = await analyzeCode(cur.lang, r0.code, lintConfig)
      const r = await addVersion(work, cur, 'autofix', r0.code, analysis)
      addAndShow(r.work, r.version)
    } finally {
      setPicking(false)
    }
  })
  const except = guard(async (reason: string, whole: boolean, all: boolean) => {
    if (!work || !cur || !exTarget) return
    const next = addExceptions(cur, exTarget, reason, whole, all)
    if (!next) return
    const r = await setExceptions(work, cur, next)
    replaceVersion(r.version, r.work)
    setLastEx(next.filter((e) => !cur.exceptions.includes(e)))
    closeException()
  })
  const unexceptMany = guard(async (recs: ExceptionRec[]) => {
    if (!work || !cur) return
    const r = await setExceptions(work, cur, removeExceptions(cur, recs))
    replaceVersion(r.version, r.work)
    setLastEx([])
  })
  const unexcept = guard(async (rec: ExceptionRec) => {
    if (!work || !cur) return
    const r = await setExceptions(work, cur, removeException(cur, rec))
    replaceVersion(r.version, r.work)
  })
  return { runFix, saveDraft, applyPick, except, unexcept, unexceptMany }
}
