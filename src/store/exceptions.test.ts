import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { parseSync } from 'oxc-parser'
import { host } from '../lint/vendor/tools/ds-lint/host.ts'
import { analyze, autofix, type Finding } from '../lint/analyze'
import example from '../lint/vendor/transfer-confirm.example.tsx?raw'
import { clearAll, listVersions, listWorks, type Version } from './db'
import { addExceptions, canFire, carryExceptions, exceptedFindings, openByRule, openFindings, recentReasons, removeException, removeExceptions, scoreWith, stillExcepted } from './exceptions'
import { addVersion, createWork, fireVersion, removeVersion, setExceptions } from './works'

host.parse = parseSync as never

const f = (n: number, ruleId: string, severity: 'error' | 'warn', line: number): Finding => ({ n, ruleId, severity, message: `문구 ${n}`, how: '', line, col: 1, snippet: `s${n}`, fixable: false, el: null })
const v = (violations: Finding[], exceptions: Version['exceptions'] = [], source: Version['source'] = 'manual') => ({ violations, exceptions, source })

describe('남은 규칙 모두 예외', () => {
  const a = f(1, 'copy/haeyo', 'warn', 5)
  const b = f(2, 'copy/haeyo', 'warn', 8)
  const c = f(3, 'a11y/label', 'error', 9)
  const d = f(4, 'copy/no-emdash', 'warn', 11)

  test('allRules 면 다른 규칙의 열린 위반까지 같은 사유로 붙는다', () => {
    const ex = addExceptions(v([a, b, c, d]), a, '같은 사유', false, true)!
    expect(ex.map((e) => e.ruleId).sort()).toEqual(['a11y/label', 'copy/haeyo', 'copy/haeyo', 'copy/no-emdash'])
    expect(canFire(v([a, b, c, d], ex))).toBe(true)
  })
  test('이미 사유가 있는 것은 그대로 두고 아직 열린 것에만 붙는다', () => {
    const first = addExceptions(v([a, b, c, d]), c, '먼저 적은 사유', false)!
    const ex = addExceptions(v([a, b, c, d], first), a, '나중 사유', false, true)!
    expect(ex.filter((e) => e.reason === '먼저 적은 사유')).toHaveLength(1)
    expect(ex.filter((e) => e.reason === '나중 사유')).toHaveLength(3)
  })
  test('openByRule 은 고른 규칙을 빼고 규칙별 남은 건수를 센다', () => {
    expect(openByRule(v([a, b, c, d]), 'copy/haeyo')).toEqual([
      { ruleId: 'a11y/label', n: 1 },
      { ruleId: 'copy/no-emdash', n: 1 },
    ])
    const ex = addExceptions(v([a, b, c, d]), c, '사유', false)!
    expect(openByRule(v([a, b, c, d], ex), 'copy/haeyo').map((x) => x.ruleId)).toEqual(['copy/no-emdash'])
  })
  test('한 번에 둔 묶음은 한 번에 풀린다', () => {
    const base = v([a, b, c, d])
    const first = addExceptions(base, d, '앞서 둔 것', false)!
    const all = addExceptions({ ...base, exceptions: first }, a, '한꺼번에', false, true)!
    const batch = all.filter((e) => !first.includes(e))
    expect(batch).toHaveLength(3)
    expect(stillExcepted({ exceptions: all }, batch)).toHaveLength(3)
    const after = removeExceptions({ exceptions: all }, batch)
    expect(after).toEqual(first)
    expect(stillExcepted({ exceptions: after }, batch)).toHaveLength(0)
    expect(openFindings({ ...base, exceptions: after }).map((x) => x.n)).toEqual([1, 2, 3])
  })
})

describe('예외와 점수', () => {
  const a = f(1, 'copy/haeyo', 'warn', 5)
  const b = f(2, 'copy/haeyo', 'warn', 8)
  const c = f(3, 'a11y/label', 'error', 9)

  test('사유가 비면 만들지 않는다', () => {
    expect(addExceptions(v([a]), a, '   ', false)).toBeNull()
    expect(addExceptions(v([a]), a, '', true)).toBeNull()
  })
  test('예외는 점수와 남은 위반에서 빠진다', () => {
    const base = v([a, b, c])
    expect(scoreWith(base)).toBe(100 - 2 - 2 - 5)
    const ex = addExceptions(base, c, '지도 라이브러리 요소', false)!
    expect(scoreWith({ ...base, exceptions: ex })).toBe(96)
    expect(openFindings({ ...base, exceptions: ex }).map((x) => x.n)).toEqual([1, 2])
    expect(exceptedFindings({ ...base, exceptions: ex })[0].rec.reason).toBe('지도 라이브러리 요소')
  })
  test('같은 규칙 전부 적용, 풀기', () => {
    const base = v([a, b, c])
    const ex = addExceptions(base, a, '해요체 밖 법적 고지', true)!
    expect(ex).toHaveLength(2)
    expect(openFindings({ ...base, exceptions: ex }).map((x) => x.n)).toEqual([3])
    expect(removeException({ exceptions: ex }, ex[0])).toHaveLength(1)
  })
  test('같은 규칙 전부 적용은 이미 사유가 있는 것을 덮어쓰지 않는다', () => {
    const first = addExceptions(v([a, b, c]), a, '먼저 적은 사유', false)!
    const ex = addExceptions({ violations: [a, b, c], exceptions: first }, b, '나중 사유', true)!
    expect(ex).toHaveLength(2)
    expect(ex.find((e) => e.line === a.line)!.reason).toBe('먼저 적은 사유')
    expect(ex.find((e) => e.line === b.line)!.reason).toBe('나중 사유')
  })
  test('직전 사유: 최근 순, 겹침 없이, 최대 3개, 빈 사유는 뺀다', () => {
    const rec = (reason: string, line: number) => ({ ruleId: 'x', line, col: 1, reason })
    expect(recentReasons({ exceptions: [] })).toEqual([])
    const ex = [rec('가', 1), rec('나', 2), rec(' ', 3), rec('다', 4), rec('가', 5), rec('라', 6)]
    expect(recentReasons({ exceptions: ex })).toEqual(['라', '가', '다'])
    expect(recentReasons({ exceptions: ex }, 5)).toEqual(['라', '가', '다', '나'])
  })
  test('굽기 조건: 위반 0 또는 모두 사유 있는 예외, 구운 판은 불가', () => {
    expect(canFire(v([a]))).toBe(false)
    expect(canFire(v([]))).toBe(true)
    const ex = addExceptions(v([a, c]), a, '사유', true)!
    expect(canFire(v([a], ex))).toBe(true)
    expect(canFire(v([a, c], ex))).toBe(false)
    expect(canFire(v([a], [{ ruleId: a.ruleId, line: a.line, col: a.col, reason: ' ' }]))).toBe(false)
    expect(canFire(v([], [], 'fired'))).toBe(false)
  })
  test('새 판으로 넘어갈 때 위치가 밀려도 예외가 따라간다', () => {
    const base = v([a, c], addExceptions(v([a, c]), a, '사유', false)!)
    const moved = [{ ...a, line: 7 }, { ...c, line: 11 }]
    const carried = carryExceptions(base, moved)
    expect(carried).toEqual([{ ruleId: a.ruleId, line: 7, col: 1, reason: '사유' }])
    expect(carryExceptions(base, [c])).toEqual([])
  })
})

describe('예시 흐름 (저장소)', () => {
  test('자동 고침 14 → 예외로 모두 두면 굽기, 구운 판 보호', async () => {
    await clearAll()
    const { work, version } = await createWork({ projectId: 'p1', name: '송금', lang: 'react', code: example, analysis: analyze('react', example), example: true })
    const fixedCode = autofix('react', example).text
    const r1 = await addVersion(work, version, 'autofix', fixedCode, analyze('react', fixedCode))
    expect(r1.version.violations).toHaveLength(14)
    expect(canFire(r1.version)).toBe(false)

    // 14개를 규칙마다 같은 규칙 전부 적용으로 예외 처리
    let cur = r1.version
    let w = r1.work
    for (const rule of new Set(cur.violations.map((x) => x.ruleId))) {
      const target = openFindings(cur).find((x) => x.ruleId === rule)!
      const r = await setExceptions(w, cur, addExceptions(cur, target, `${rule} 사유`, true)!)
      cur = r.version
      w = r.work
    }
    expect(openFindings(cur)).toHaveLength(0)
    expect(cur.score).toBe(100)
    expect(canFire(cur)).toBe(true)

    const fired = await fireVersion(w, cur)
    expect(fired.version.source).toBe('fired')
    expect(fired.version.parentId).toBe(cur.id)
    expect(fired.version.score).toBe(100)
    expect(fired.work.currentId).toBe(fired.version.id)
    await expect(setExceptions(fired.work, fired.version, [])).rejects.toThrow()
    await expect(fireVersion(fired.work, fired.version)).rejects.toThrow()

    const all = await listVersions(work.id)
    await expect(removeVersion(fired.work, all, version.id)).rejects.toThrow()
    await expect(removeVersion(fired.work, all, fired.version.id)).rejects.toThrow()
    const del = await removeVersion(fired.work, all, r1.version.id)
    expect(del.versions.map((x) => x.source)).toEqual(['original', 'fired'])
    expect(del.versions.find((x) => x.source === 'fired')!.parentId).toBe(version.id)
    expect((await listVersions(work.id)).map((x) => x.source)).toEqual(['original', 'fired'])
  })

  test('지금 판을 지우면 부모가 지금 판, 전체 지우기', async () => {
    await clearAll()
    const { work, version } = await createWork({ projectId: 'p1', name: 'a', lang: 'react', code: example, analysis: analyze('react', example) })
    const fixedCode = autofix('react', example).text
    const r1 = await addVersion(work, version, 'autofix', fixedCode, analyze('react', fixedCode))
    const del = await removeVersion(r1.work, [version, r1.version], r1.version.id)
    expect(del.work.currentId).toBe(version.id)
    await clearAll()
    expect(await listWorks()).toEqual([])
    expect(await listVersions(work.id)).toEqual([])
  })
})
