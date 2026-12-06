import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, test } from 'vitest'
import type { Analysis } from '../lint/analyze'
import { getWork, listTasks, listVersions, open, resetConnection, type Task } from './db'
import { FIX_ROUNDS, groupTasks, loadTasks, markFiredByWork, newTask, runTask, shouldFix, statusFor, stepTarget, sweepInterrupted, taskName, type RunDeps } from './tasks'

const finding = { ruleId: 'r', message: 'm', line: 1, col: 1, snippet: 's', severity: 'error' } as unknown as Analysis['findings'][number]
const analysis = (score: number, parseError = false): Analysis => ({ findings: score < 100 ? [finding] : [], errors: 0, warnings: 0, score, instrumented: '', badImports: [], ...(parseError ? { parseError: { message: 'x', line: 1 } } : {}) })
const base = (o: Partial<Task> = {}): Task => ({ ...newTask({ projectId: 'p1', prompt: 'Run summary with a ring', refs: [], agents: ['anthropic'], target: 85, fallbackName: '이름 없음' }), ...o })
const deps = (scores: Record<string, number>, fail: string[] = []): RunDeps => ({
  make: async (p) => {
    if (fail.includes(p)) throw Object.assign(new Error('x'), { kind: 'bad-key' })
    return { code: `<div>${p}</div>`, model: 'm', ms: 5, tokens: 7 }
  },
  analyze: async (_l, code) => analysis(Object.entries(scores).find(([p]) => code.includes(p))![1]),
})

beforeEach(async () => {
  ;(await open()).close()
  resetConnection()
  await new Promise<void>((r) => {
    const d = indexedDB.deleteDatabase('kiln')
    d.onsuccess = () => r()
  })
  resetConnection()
})

describe('순수 규칙', () => {
  test('목표 이상이면 ready, 아니면 needs', () => {
    expect(statusFor(85, 85)).toBe('ready')
    expect(statusFor(84, 85)).toBe('needs')
  })
  test('목표 스텝퍼는 50 ~ 100 에서 멈춘다', () => {
    expect(stepTarget(85, 1)).toBe(90)
    expect(stepTarget(100, 1)).toBe(100)
    expect(stepTarget(50, -1)).toBe(50)
  })
  test('이름은 첫 구절에서 만든다', () => {
    expect(taskName('weekly run summary with a goal ring', 'x')).toBe('Weekly run summary')
    expect(taskName('  ', '이름 없음')).toBe('이름 없음')
    expect(taskName('a'.repeat(50), 'x')).toHaveLength(28)
  })
  test('중단 판정은 이 방문에서 돌지 않는 run 만', () => {
    const a = base({ id: 'a' })
    const b = base({ id: 'b' })
    const c = base({ id: 'c', status: 'ready' })
    const out = sweepInterrupted([a, b, c], new Set(['b']))
    expect(out.map((k) => [k.id, k.status, k.note])).toEqual([['a', 'needs', 'interrupted']])
  })
  test('묶음 나누기', () => {
    const g = groupTasks([base({ id: '1' }), base({ id: '2', status: 'fired' })])
    expect([g.run.length, g.needs.length, g.ready.length, g.fired.length]).toEqual([1, 0, 0, 1])
  })
})

describe('runTask', () => {
  test('목표 이상이면 ready, 판 하나와 작업이 저장된다', async () => {
    const r = await runTask(base(), deps({ anthropic: 90 }))
    expect(r.status).toBe('ready')
    expect(r.score).toBe(90)
    const vs = await listVersions(r.workId!)
    expect(vs).toHaveLength(1)
    expect(vs[0].parentId).toBeNull()
    expect(vs[0].source).toBe('lane:claude')
    expect((await getWork(r.workId!))!.currentId).toBe(r.repId)
    expect((await listTasks('p1'))[0].status).toBe('ready')
  })
  test('목표 미만이면 needs(below)', async () => {
    const r = await runTask(base(), deps({ anthropic: 70 }))
    expect([r.status, r.note]).toEqual(['needs', 'below'])
  })
  test('Both 는 판 둘, 높은 점수가 대표', async () => {
    const r = await runTask(base({ agents: ['anthropic', 'openai'] }), deps({ anthropic: 80, openai: 92 }))
    const vs = await listVersions(r.workId!)
    expect(vs).toHaveLength(2)
    expect(r.laneScores).toEqual({ anthropic: 80, openai: 92 })
    expect(vs.find((v) => v.id === r.repId)!.source).toBe('lane:gpt')
    expect(r.status).toBe('ready')
  })
  test('한 레인이 실패해도 다른 레인 판은 남는다', async () => {
    const r = await runTask(base({ agents: ['anthropic', 'openai'] }), deps({ anthropic: 90, openai: 90 }, ['openai']))
    expect((await listVersions(r.workId!)).map((v) => v.source)).toEqual(['lane:claude'])
  })
  test('모두 실패하면 needs(failed)이고 작업은 만들지 않는다', async () => {
    const r = await runTask(base(), deps({ anthropic: 90 }, ['anthropic']))
    expect([r.status, r.note, r.errorKind, r.workId]).toEqual(['needs', 'failed', 'bad-key', null])
  })
  test('코드를 못 읽는 응답은 실패로 본다', async () => {
    const r = await runTask(base(), { make: async () => ({ code: 'x', model: 'm', ms: 1, tokens: 1 }), analyze: async () => analysis(0, true) })
    expect(r.note).toBe('failed')
  })
  test('Ask again 은 대표 판 아래에 판을 더한다', async () => {
    const first = await runTask(base(), deps({ anthropic: 70 }))
    const again = await runTask(first, deps({ anthropic: 95 }))
    const vs = await listVersions(first.workId!)
    expect(vs).toHaveLength(2)
    expect(vs.find((v) => v.id === again.repId)!.parentId).toBe(first.repId)
    expect(again.status).toBe('ready')
    expect(again.workId).toBe(first.workId)
  })
  test('되먹임 판정: 목표 미만, 위반 있음, 횟수 남음', () => {
    expect(shouldFix(70, 85, 3, 0)).toBe(true)
    expect(shouldFix(90, 85, 3, 0)).toBe(false)
    expect(shouldFix(70, 85, 0, 0)).toBe(false)
    expect(shouldFix(70, 85, 3, FIX_ROUNDS)).toBe(false)
  })
  test('목표 미만이면 위반을 되먹여 고치고, 고친 판은 앞 판 아래에 쌓인다', async () => {
    const seen: string[] = []
    const d: RunDeps = {
      ...deps({ anthropic: 70, fixed1: 80, fixed2: 90 }),
      fix: async (_p, _k, code, findings) => {
        seen.push(`${code}:${findings.length}`)
        return { code: seen.length === 1 ? '<div>fixed1</div>' : '<div>fixed2</div>', model: 'm', ms: 1, tokens: 1 }
      },
    }
    const r = await runTask(base(), d)
    expect(seen).toEqual(['<div>anthropic</div>:1', '<div>fixed1</div>:1'])
    expect([r.status, r.score, r.fixes?.anthropic, r.laneScores.anthropic]).toEqual(['ready', 90, 2, 90])
    expect(r.rounds).toEqual({})
    const vs = await listVersions(r.workId!)
    const byScore = (n: number) => vs.find((v) => v.score === n)!
    expect(byScore(70).parentId).toBeNull()
    expect(byScore(80).parentId).toBe(byScore(70).id)
    expect(byScore(90).parentId).toBe(byScore(80).id)
    expect(r.repId).toBe(byScore(90).id)
  })
  test('되먹임은 FIX_ROUNDS 번에서 멈추고 못 넘으면 needs', async () => {
    let n = 0
    const d: RunDeps = { make: async () => ({ code: 'c0', model: 'm', ms: 1, tokens: 1 }), fix: async () => ({ code: `c${++n}`, model: 'm', ms: 1, tokens: 1 }), analyze: async (_l, c) => analysis(60 + Number(c.slice(1)) * 5) }
    const r = await runTask(base(), d)
    expect(n).toBe(FIX_ROUNDS)
    expect([r.status, r.note, r.fixes?.anthropic]).toEqual(['needs', 'below', FIX_ROUNDS])
  })
  test('점수가 오르지 않거나 고치기가 실패하면 멈추고 앞 판을 대표로 둔다', async () => {
    const worse: RunDeps = { ...deps({ anthropic: 70, worse: 60 }), fix: async () => ({ code: '<div>worse</div>', model: 'm', ms: 1, tokens: 1 }) }
    const a = await runTask(base(), worse)
    expect([a.score, a.fixes?.anthropic]).toEqual([70, 1])
    expect(await listVersions(a.workId!)).toHaveLength(2)
    const broken: RunDeps = { ...deps({ anthropic: 70 }), fix: async () => Promise.reject(Object.assign(new Error('x'), { kind: 'limit' })) }
    const b = await runTask(base(), broken)
    expect([b.status, b.note, b.score, b.fixes?.anthropic]).toEqual(['needs', 'below', 70, 0])
  })
  test('되먹임 중에는 레인별 차례가 저장된다', async () => {
    const rounds: unknown[] = []
    const d: RunDeps = {
      ...deps({ anthropic: 70, openai: 70, ok: 95 }),
      fix: async () => {
        rounds.push((await listTasks('p1'))[0].rounds)
        return { code: '<div>ok</div>', model: 'm', ms: 1, tokens: 1 }
      },
    }
    const r = await runTask(base({ agents: ['anthropic', 'openai'] }), d)
    expect(rounds.some((x) => (x as Record<string, number>).anthropic === 1)).toBe(true)
    expect(r.laneScores).toEqual({ anthropic: 95, openai: 95 })
    expect(await listVersions(r.workId!)).toHaveLength(4)
  })
  test('굽기는 일을 Fired 로 보낸다', async () => {
    const r = await runTask(base(), deps({ anthropic: 90 }))
    await markFiredByWork('p1', r.workId!)
    expect((await listTasks('p1'))[0].status).toBe('fired')
  })
  test('새로 열면 저장돼 있던 run 은 needs(interrupted)', async () => {
    const k = base({ id: 'old' })
    const { putTask } = await import('./db')
    await putTask(k)
    const list = await loadTasks('p1')
    expect([list[0].status, list[0].note]).toEqual(['needs', 'interrupted'])
    expect((await listTasks('p1'))[0].status).toBe('needs')
  })
})
