// 예외 규칙. 판의 violations 는 그대로 두고, exceptions 에 적힌 위반은 점수와 「남은 위반」에서만 뺀다.
// 사유가 비어 있는 예외는 없는 것으로 친다(시트에서 막지만 저장값이 깨져도 굽기가 열리지 않게).
import { designScore } from '../lint/vendor/tools/ds-lint/score.ts'
import type { Finding } from '../lint/analyze'
import type { ExceptionRec, Version } from './db'

type Pos = Pick<Finding, 'ruleId' | 'line' | 'col'>

const same = (e: Pos, f: Pos) => e.ruleId === f.ruleId && e.line === f.line && e.col === f.col
const valid = (e: ExceptionRec) => e.reason.trim().length > 0

export const exceptionFor = (v: Pick<Version, 'exceptions'>, f: Finding): ExceptionRec | undefined => v.exceptions.find((e) => valid(e) && same(e, f))

export const openFindings = (v: Pick<Version, 'violations' | 'exceptions'>): Finding[] => v.violations.filter((f) => !exceptionFor(v, f))
export const exceptedFindings = (v: Pick<Version, 'violations' | 'exceptions'>): { finding: Finding; rec: ExceptionRec }[] =>
  v.violations.flatMap((finding) => {
    const rec = exceptionFor(v, finding)
    return rec ? [{ finding, rec }] : []
  })

export function scoreWith(v: Pick<Version, 'violations' | 'exceptions'>): number {
  const open = openFindings(v)
  const errors = open.filter((f) => f.severity === 'error').length
  return designScore(errors, open.length - errors)
}

/** 굽기가 열리는가: 구운 판이 아니고, 남은 위반이 0 (예외로 둔 것은 사유가 있을 때만 뺀다) */
export const canFire = (v: Pick<Version, 'violations' | 'exceptions' | 'source'>) => v.source !== 'fired' && openFindings(v).length === 0

/** 위반 하나(또는 같은 규칙 전부)를 예외로 둔 새 exceptions. 이유가 비면 null */
export function addExceptions(v: Pick<Version, 'violations' | 'exceptions'>, target: Finding, reason: string, wholeRule: boolean): ExceptionRec[] | null {
  const r = reason.trim()
  if (!r) return null
  // 같은 규칙 모두: 이미 사유가 있는 것은 건드리지 않고, 아직 열린 것에만 붙인다
  const picks = wholeRule ? v.violations.filter((f) => f === target || (f.ruleId === target.ruleId && !exceptionFor(v, f))) : [target]
  const kept = v.exceptions.filter((e) => !picks.some((f) => same(e, f)))
  return [...kept, ...picks.map((f) => ({ ruleId: f.ruleId, line: f.line, col: f.col, reason: r }))]
}

/** 이 판에서 쓴 예외 사유, 최근 것부터 겹치지 않게 max 개 (예외 시트의 직전 사유 칩) */
export function recentReasons(v: Pick<Version, 'exceptions'>, max = 3): string[] {
  const out: string[] = []
  for (let i = v.exceptions.length - 1; i >= 0 && out.length < max; i--) {
    const r = v.exceptions[i].reason.trim()
    if (r && !out.includes(r)) out.push(r)
  }
  return out
}

export const removeException = (v: Pick<Version, 'exceptions'>, rec: ExceptionRec): ExceptionRec[] => v.exceptions.filter((e) => e !== rec)

/** 새 판으로 넘어갈 때 예외를 따라가게 한다. 위치가 밀릴 수 있어 규칙·문구·코드 조각이 같은 위반에 다시 붙인다 */
export function carryExceptions(parent: Pick<Version, 'violations' | 'exceptions'>, next: Finding[]): ExceptionRec[] {
  const free = [...next]
  const out: ExceptionRec[] = []
  for (const e of parent.exceptions) {
    const old = parent.violations.find((f) => same(e, f))
    if (!old || !valid(e)) continue
    const i = free.findIndex((f) => f.ruleId === old.ruleId && f.message === old.message && f.snippet === old.snippet)
    if (i < 0) continue
    const [hit] = free.splice(i, 1)
    out.push({ ruleId: hit.ruleId, line: hit.line, col: hit.col, reason: e.reason })
  }
  return out
}
