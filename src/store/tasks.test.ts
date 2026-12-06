import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, test } from 'vitest'
import type { Analysis } from '../lint/analyze'
import { getWork, listTasks, listVersions, open, putTask, removeWork, resetConnection, type Task, type Version } from './db'
import { addVersion, forkVersion, isProtected, originOf, setExceptions } from './works'
import { FIX_ROUNDS, STALE_MS, groupTasks, loadTasks, markFiredByWork, newTask, recomputeTask, runTask, shouldFix, statusFor, stepTarget, stopTask, sweepInterrupted, syncTaskWithWork, taskName, type RunDeps } from './tasks'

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
  test('통과는 굽기 조건과 같다: 남은 어긋남이 0 일 때만 ready, 사유 있는 예외는 뺀다', () => {
    const v = (violations: Version['violations'], exceptions: Version['exceptions']) => ({ violations, exceptions })
    expect(statusFor(v([], []))).toBe('ready')
    expect(statusFor(v([finding], []))).toBe('needs')
    const ex = { ruleId: 'r', line: 1, col: 1, reason: '의도한 것' }
    expect(statusFor(v([finding], [ex]))).toBe('ready')
    expect(statusFor(v([finding], [{ ...ex, reason: '  ' }]))).toBe('needs')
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
  test('중단 판정은 도는 곳이 없고 오래 갱신이 없는 run 만', () => {
    const a = base({ id: 'a', updatedAt: 1000 })
    const b = base({ id: 'b', updatedAt: 1000 })
    const c = base({ id: 'c', status: 'ready', updatedAt: 1000 })
    const d = base({ id: 'd', updatedAt: 1000 + STALE_MS - 1 })
    const out = sweepInterrupted([a, b, c, d], new Set(['b']), 1000 + STALE_MS + 1)
    expect(out.map((k) => [k.id, k.status, k.note])).toEqual([['a', 'needs', 'interrupted']])
  })
  test('묶음 나누기', () => {
    const g = groupTasks([base({ id: '1' }), base({ id: '2', status: 'fired' })])
    expect([g.run.length, g.needs.length, g.ready.length, g.fired.length]).toEqual([1, 0, 0, 1])
  })
})

describe('runTask', () => {
  test('어긋남이 남지 않으면 ready, 판 하나와 작업이 저장된다', async () => {
    const r = await runTask(base(), deps({ anthropic: 100 }))
    expect(r.status).toBe('ready')
    expect(r.score).toBe(100)
    expect(r.left).toBe(0)
    const vs = await listVersions(r.workId!)
    expect(vs).toHaveLength(1)
    expect(vs[0].parentId).toBeNull()
    expect(vs[0].source).toBe('lane:claude')
    expect((await getWork(r.workId!))!.currentId).toBe(r.repId)
    expect((await listTasks('p1'))[0].status).toBe('ready')
  })
  test('목표 점수를 넘어도 어긋남이 남으면 needs(below), 남은 수를 저장한다', async () => {
    const r = await runTask(base(), deps({ anthropic: 90 }))
    expect([r.status, r.note, r.left]).toEqual(['needs', 'below', 1])
    expect((await runTask(base(), deps({ anthropic: 70 }))).status).toBe('needs')
  })
  test('Both 는 판 둘, 높은 점수가 대표', async () => {
    const r = await runTask(base({ agents: ['anthropic', 'openai'] }), deps({ anthropic: 80, openai: 100 }))
    const vs = await listVersions(r.workId!)
    expect(vs).toHaveLength(2)
    expect(r.laneScores).toEqual({ anthropic: 80, openai: 100 })
    expect(vs.find((v) => v.id === r.repId)!.source).toBe('lane:gpt')
    expect(vs.filter((v) => v.parentId === null)).toHaveLength(1)
    expect(r.status).toBe('ready')
  })
  test('이미지로 시작한 일의 첫 판은 출처가 image 이고 지울 수 없는 원점이다, 고친 판은 레인 출처', async () => {
    const k = newTask({ projectId: 'p1', prompt: '그림대로', refs: ['data:image/png;base64,AAAA'], agents: ['anthropic'], target: 85, fallbackName: 'x', origin: 'image', name: '내 그림' })
    expect(k.origin).toBe('image')
    expect(k.name).toBe('내 그림')
    const r = await runTask(k, deps({ anthropic: 70 }))
    const vs = await listVersions(r.workId!)
    expect(vs[0].source).toBe('image')
    expect(isProtected(vs[0], vs)).toBe(true)
    expect(originOf(vs)?.id).toBe(vs[0].id)
    expect(vs.slice(1).every((v) => v.source === 'lane:claude')).toBe(true)
  })
  test('origin 이 없는 일은 레인 출처 그대로', async () => {
    expect(base().origin).toBeUndefined()
    const r = await runTask(base(), deps({ anthropic: 100 }))
    expect((await listVersions(r.workId!))[0].source).toBe('lane:claude')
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
  test('다시 요청은 처음부터 만들지 않고 지금 판에서 남은 어긋남을 고친다', async () => {
    const first = await runTask(base(), deps({ anthropic: 70 }))
    const seen: string[] = []
    const d: RunDeps = {
      make: async () => Promise.reject(new Error('다시 만들면 안 됨')),
      fix: async (_p, _k, code, findings) => {
        seen.push(`${code}:${findings.length}`)
        return { code: '<div>fixedAll</div>', model: 'm', ms: 1, tokens: 1 }
      },
      analyze: async (_l, c) => analysis(c.includes('fixedAll') ? 100 : 70),
    }
    const again = await runTask(first, d)
    expect(seen).toEqual(['<div>anthropic</div>:1'])
    const vs = await listVersions(first.workId!)
    expect(vs).toHaveLength(2)
    expect(vs.find((v) => v.id === again.repId)!.parentId).toBe(first.repId)
    expect([again.status, again.workId, again.left]).toEqual(['ready', first.workId, 0])
    expect(vs.filter((v) => v.parentId === null)).toHaveLength(1)
  })
  test('다시 요청은 사용자가 손댄 판(지금 판)에서 출발한다', async () => {
    const first = await runTask(base(), deps({ anthropic: 70 }))
    const work = (await getWork(first.workId!))!
    const rep = (await listVersions(first.workId!))[0]
    const mine = await forkVersion(work, rep)
    const edited = await addVersion(mine.work, mine.version, 'manual', '<div>mine</div>', analysis(80))
    const from: string[] = []
    const d: RunDeps = { ...deps({}), fix: async (_p, _k, code) => (from.push(code), { code: '<div>done</div>', model: 'm', ms: 1, tokens: 1 }), analyze: async (_l, c) => analysis(c.includes('done') ? 100 : 80) }
    const again = await runTask(first, d)
    expect(from).toEqual(['<div>mine</div>'])
    const vs = await listVersions(first.workId!)
    expect(vs.find((v) => v.id === again.repId)!.parentId).toBe(edited.version.id)
  })
  test('다시 요청인데 남은 어긋남이 없으면 에이전트를 부르지 않고 ready', async () => {
    const first = await runTask(base(), deps({ anthropic: 70 }))
    const work = (await getWork(first.workId!))!
    const rep = (await listVersions(first.workId!))[0]
    await setExceptions(work, rep, [{ ruleId: 'r', line: 1, col: 1, reason: '의도한 것' }])
    let calls = 0
    const d: RunDeps = { make: async () => (calls++, { code: 'x', model: 'm', ms: 1, tokens: 1 }), fix: async () => (calls++, { code: 'x', model: 'm', ms: 1, tokens: 1 }), analyze: async () => analysis(100) }
    const again = await runTask(first, d)
    expect([calls, again.status, again.left]).toEqual([0, 'ready', 0])
  })
  test('연결된 작업이 지워져 있으면 깨진 작업을 만들지 않고 새 작업으로 시작한다', async () => {
    const first = await runTask(base(), deps({ anthropic: 70 }))
    await removeWork(first.workId!)
    await putTask(first)
    const again = await runTask(first, deps({ anthropic: 100 }))
    expect(again.status).toBe('ready')
    expect(again.workId).not.toBe(first.workId)
    const w = (await getWork(again.workId!))!
    expect(w.name).toBe(first.name)
    expect(w.currentId).toBe(again.repId)
    expect(await listVersions(w.id)).toHaveLength(1)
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
    expect([r.status, r.score, r.fixes?.anthropic, r.laneScores.anthropic]).toEqual(['needs', 90, 2, 90])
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
      ...deps({ anthropic: 70, openai: 70, ok: 100 }),
      fix: async () => {
        rounds.push((await listTasks('p1'))[0].rounds)
        return { code: '<div>ok</div>', model: 'm', ms: 1, tokens: 1 }
      },
    }
    const r = await runTask(base({ agents: ['anthropic', 'openai'] }), d)
    expect(rounds.some((x) => (x as Record<string, number>).anthropic === 1)).toBe(true)
    expect(r.laneScores).toEqual({ anthropic: 100, openai: 100 })
    expect(await listVersions(r.workId!)).toHaveLength(4)
  })
  test('굽기는 일을 Fired 로 보낸다', async () => {
    const r = await runTask(base(), deps({ anthropic: 100 }))
    await markFiredByWork('p1', r.workId!)
    expect((await listTasks('p1'))[0].status).toBe('fired')
  })
  test('새로 열면 오래 갱신되지 않은 run 은 needs(interrupted)', async () => {
    await putTask(base({ id: 'old', updatedAt: Date.now() - STALE_MS - 1000 }))
    const list = await loadTasks('p1')
    expect([list[0].status, list[0].note]).toEqual(['needs', 'interrupted'])
    expect((await listTasks('p1'))[0].status).toBe('needs')
  })
  test('다른 탭이 방금 갱신한 run 은 중단으로 덮어쓰지 않는다', async () => {
    await putTask(base({ id: 'other-tab', updatedAt: Date.now() - 1000 }))
    const list = await loadTasks('p1')
    expect(list[0].status).toBe('run')
    expect((await listTasks('p1'))[0].status).toBe('run')
  })
  test('실행 중에는 하트비트로 updatedAt 이 갱신된다', async () => {
    const t0 = Date.now()
    const d: RunDeps = {
      ...deps({ anthropic: 100 }),
      heartbeatMs: 10,
      make: async () => {
        await new Promise((r) => setTimeout(r, 80))
        return { code: '<div>anthropic</div>', model: 'm', ms: 1, tokens: 1 }
      },
    }
    const p = runTask(base({ id: 'beat', updatedAt: t0 }), d)
    await new Promise((r) => setTimeout(r, 50))
    const mid = (await listTasks('p1'))[0]
    expect(mid.status).toBe('run')
    expect(mid.updatedAt).toBeGreaterThan(t0)
    expect((await p).status).toBe('ready')
    expect((await listTasks('p1'))[0].status).toBe('ready')
  })
  test('같은 일을 다른 탭이 이미 돌리고 있으면(잠금) 다시 돌리지 않는다', async () => {
    const lm = (navigator as { locks?: LockManager }).locks
    if (!lm) return
    let release!: () => void
    const held = new Promise<void>((r) => (release = r))
    let got!: () => void
    const acquired = new Promise<void>((r) => (got = r))
    lm.request('kiln:task:dup', () => (got(), held))
    await acquired
    let calls = 0
    const k = base({ id: 'dup' })
    const r = await runTask(k, { ...deps({ anthropic: 100 }), make: async () => (calls++, { code: '<div>anthropic</div>', model: 'm', ms: 1, tokens: 1 }) })
    expect(calls).toBe(0)
    expect(r).toBe(k)
    // 잠금을 쥔 일은 오래 갱신이 없어도 중단으로 보지 않는다
    await putTask({ ...k, updatedAt: Date.now() - STALE_MS - 1000 })
    expect((await loadTasks('p1'))[0].status).toBe('run')
    release()
  })
  test('멈추면 needs(stopped)이고 그때까지 만든 판은 남는다', async () => {
    const k = base({ id: 'stop1' })
    const d: RunDeps = {
      ...deps({ anthropic: 70 }),
      fix: (_p, _k, _c, _f, signal) =>
        new Promise((_, rej) => {
          signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { kind: 'aborted' })))
          stopTask('stop1')
        }),
    }
    const r = await runTask(k, d)
    expect([r.status, r.note]).toEqual(['needs', 'stopped'])
    expect(await listVersions(r.workId!)).toHaveLength(1)
  })
  test('멈췄는데 만든 것이 없으면 needs(stopped)이고 오류 종류는 비운다', async () => {
    const d: RunDeps = { make: (_p, _k, signal) => new Promise((_, rej) => (signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { kind: 'aborted' }))), stopTask('stop2'))), analyze: async () => analysis(100) }
    const r = await runTask(base({ id: 'stop2' }), d)
    expect([r.status, r.note, r.errorKind, r.workId]).toEqual(['needs', 'stopped', undefined, null])
  })
})

describe('사용자가 고친 뒤 일 다시 계산', () => {
  test('예외를 두면 남은 수와 상태가 다시 계산돼 저장된다', async () => {
    const r = await runTask(base(), deps({ anthropic: 70 }))
    expect([r.status, r.left]).toEqual(['needs', 1])
    const work = (await getWork(r.workId!))!
    const rep = (await listVersions(work.id))[0]
    const done = await setExceptions(work, rep, [{ ruleId: 'r', line: 1, col: 1, reason: '의도한 것' }])
    await syncTaskWithWork(done.work, [done.version])
    const k = (await listTasks('p1'))[0]
    expect([k.status, k.left, k.score, k.note]).toEqual(['ready', 0, 100, undefined])
  })
  test('판을 고르면 그 판 기준으로 다시 계산하고, 구운 일과 실행 중인 일은 건드리지 않는다', async () => {
    const r = await runTask(base(), deps({ anthropic: 100 }))
    const work = (await getWork(r.workId!))!
    const worse = { ...(await listVersions(work.id))[0], id: 'worse', parentId: r.repId, score: 60, violations: [finding] } as Version
    await syncTaskWithWork({ ...work, currentId: 'worse' }, [worse])
    expect((await listTasks('p1'))[0]).toMatchObject({ status: 'needs', repId: 'worse', score: 60, left: 1, note: 'below' })
    const fired = { ...(await listTasks('p1'))[0], status: 'fired' as const }
    expect(recomputeTask(fired, worse)).toBe(fired)
    const run = { ...fired, status: 'run' as const }
    expect(recomputeTask(run, worse)).toBe(run)
  })
})
