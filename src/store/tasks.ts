// 일 맡기기: 작업 한 건의 상태 전이, 이름, 실행. 레인 호출과 검사는 호출하는 쪽이 넘긴다(시험에서 바꿔 끼운다).
// 「통과(ready)」는 굽기 조건과 같다: 남은 어긋남이 0(사유 있는 예외는 뺌)일 때만. 목표 점수는 되먹임을 멈추는 기준으로만 쓴다.
import type { Analysis, Finding, Lang } from '../lint/analyze'
import { newId, putTask, save, listTasks, getWork, listVersions, type LaneMeta, type Provider, type Task, type TaskNote, type TaskStatus, type Version, type Work } from './db'
import { carryExceptions, openFindings, scoreWith } from './exceptions'
import { SOURCE_OF, versionFrom } from './works'

export const DEFAULT_TARGET = 85
export const STATUSES: TaskStatus[] = ['run', 'needs', 'ready', 'fired']

/** 실행 중인 일은 이 간격으로 updatedAt 을 갱신한다(하트비트) */
export const HEARTBEAT_MS = 10_000
/** run 인데 이만큼 갱신이 없으면 도는 곳이 없는 것으로 본다 */
export const STALE_MS = 30_000
const LOCK_PREFIX = 'kiln:task:'

/** 남은 어긋남이 0 이면 검토 대기, 아니면 사용자 차례 */
export const statusFor = (v: Pick<Version, 'violations' | 'exceptions'>): TaskStatus => (openFindings(v).length === 0 ? 'ready' : 'needs')

/** 목표 점수는 5 단위로 50 ~ 100 */
export const stepTarget = (n: number, dir: 1 | -1): number => Math.min(100, Math.max(50, n + dir * 5))

/** 첫 구절을 이름으로. 「 with 」 「 and 」 쉼표 앞까지, 28 자까지 */
export function taskName(prompt: string, fallback: string): string {
  const head = prompt.trim().split(/\s+(?:with|and)\s+|,|\n/i)[0].trim()
  if (!head) return fallback
  return (head.charAt(0).toUpperCase() + head.slice(1)).slice(0, 28)
}

/** 실행 중이던 일이 도는 곳 없이 오래 갱신이 없으면 중단된 것으로 본다. live 는 도는 것이 확인된 일(이 탭, 또는 다른 탭의 잠금) */
export function sweepInterrupted(tasks: Task[], live: ReadonlySet<string>, now = Date.now()): Task[] {
  return tasks.filter((k) => k.status === 'run' && !live.has(k.id) && now - k.updatedAt > STALE_MS).map((k) => ({ ...k, status: 'needs' as const, note: 'interrupted' as const, updatedAt: now }))
}

/** 상태별 묶음. 각 묶음은 시작이 늦은 것부터 */
export const groupTasks = (tasks: Task[]): Record<TaskStatus, Task[]> => ({
  run: tasks.filter((k) => k.status === 'run'),
  needs: tasks.filter((k) => k.status === 'needs'),
  ready: tasks.filter((k) => k.status === 'ready'),
  fired: tasks.filter((k) => k.status === 'fired'),
})

export function newTask(o: { projectId: string; prompt: string; refs: string[]; agents: Provider[]; target: number; fallbackName: string; origin?: 'image'; name?: string }): Task {
  const now = Date.now()
  return { id: newId(), projectId: o.projectId, name: o.name?.trim() ? o.name.trim().slice(0, 28) : taskName(o.prompt, o.fallbackName), prompt: o.prompt.trim(), refs: o.refs, agents: o.agents, ...(o.origin ? { origin: o.origin } : {}), target: o.target, status: 'run', workId: null, repId: null, score: 0, laneScores: {}, startedAt: now, createdAt: now, updatedAt: now }
}

// 화면이 일 목록을 다시 읽도록 알리는 통로
const subs = new Set<() => void>()
export const onTasksChanged = (f: () => void) => {
  subs.add(f)
  return () => void subs.delete(f)
}
const emit = () => subs.forEach((f) => f())
const liveIds = new Set<string>()
const controllers = new Map<string, AbortController>()

/** 실행 중인 일을 멈춘다. 이 탭에서 도는 일만 멈출 수 있다 */
export const stopTask = (id: string) => controllers.get(id)?.abort()

const locks = (): LockManager | undefined => (typeof navigator === 'undefined' ? undefined : (navigator as { locks?: LockManager }).locks)

/** 다른 탭을 포함해 잠금을 쥐고 도는 일의 번호. Web Locks 가 없으면 빈 목록 */
async function lockedIds(): Promise<string[]> {
  try {
    const q = await locks()?.query()
    return (q?.held ?? []).flatMap((l) => (l.name?.startsWith(LOCK_PREFIX) ? [l.name.slice(LOCK_PREFIX.length)] : []))
  } catch {
    return []
  }
}

/** 목록을 읽으면서 중단된 일을 확인 필요로 돌려 저장한다. 다른 탭이 도는 일(잠금, 최근 하트비트)은 건드리지 않는다 */
export async function loadTasks(projectId: string): Promise<Task[]> {
  const all = await listTasks(projectId)
  const swept = sweepInterrupted(all, new Set([...liveIds, ...(await lockedIds())]))
  if (!swept.length) return all
  await Promise.all(swept.map(putTask))
  return all.map((k) => swept.find((s) => s.id === k.id) ?? k)
}

export interface MadeCode {
  code: string
  model: string
  ms: number
  tokens: number
}
export interface RunDeps {
  /** 레인 하나로 새 코드를 만든다 */
  make: (p: Provider, task: Task, signal: AbortSignal) => Promise<MadeCode>
  /** 점검에서 남은 위반을 되먹여 고친다. 없으면 되먹임 없이 한 번만 만든다 */
  fix?: (p: Provider, task: Task, code: string, findings: Finding[], signal: AbortSignal) => Promise<MadeCode>
  analyze: (lang: Lang, code: string) => Promise<Analysis>
  /** 하트비트 간격(시험에서 줄인다) */
  heartbeatMs?: number
}

const LANG: Lang = 'react'
/** 만든 뒤 되먹여 고치는 최대 횟수(레인마다) */
export const FIX_ROUNDS = 2

/** 되먹임을 더 돌릴지. 목표 미만이고 위반이 남았고 횟수가 남았을 때만 */
export const shouldFix = (score: number, target: number, findings: number, round: number): boolean => score < target && findings > 0 && round < FIX_ROUNDS

/** 대표 판에서 일의 점수, 남은 수, 상태를 다시 계산한다(구운 일과 실행 중인 일은 그대로) */
export function recomputeTask(task: Task, rep: Version): Task {
  if (task.status === 'run' || task.status === 'fired') return task
  const status = statusFor(rep)
  return { ...task, repId: rep.id, score: rep.score, left: openFindings(rep).length, status, note: status === 'needs' ? 'below' : undefined, errorKind: undefined, updatedAt: Date.now() }
}

/** 사용자가 판을 고치거나(자동 고침, 직접 고침, 예외, 판 고르기, 스타일 저장) 지금 판이 바뀐 뒤, 이 작업에 연결된 일을 다시 계산해 저장한다 */
export async function syncTaskWithWork(work: Pick<Work, 'id' | 'projectId' | 'currentId'>, versions: Version[]): Promise<void> {
  const rep = versions.find((v) => v.id === work.currentId)
  if (!rep) return
  const k = (await listTasks(work.projectId)).find((x) => x.workId === work.id)
  if (!k) return
  const next = recomputeTask(k, rep)
  if (next === k) return
  await putTask(next)
  emit()
}

/**
 * 일 한 건을 돌린다. 같은 일을 이미 다른 탭이 돌리고 있으면(Web Locks) 아무것도 하지 않고 그대로 돌려준다.
 * 잠금이 없는 환경에서는 하트비트(updatedAt 갱신)만으로 다른 탭이 중단으로 덮어쓰지 않게 한다.
 */
export async function runTask(start: Task, deps: RunDeps): Promise<Task> {
  const lm = locks()
  if (!lm) return execute(start, deps)
  return (await lm.request(LOCK_PREFIX + start.id, { ifAvailable: true }, async (lock) => (lock ? execute(start, deps) : start))) as Task
}

/** 레인 하나가 남긴 판들. 앞에서부터 만든 판, 고친 판 */
type Result = { p: Provider; steps: Version[]; err?: undefined } | { p: Provider; err: string }

/**
 * 레인마다 만들고 점검하고, 목표에 못 미치면 남은 위반을 되먹여 최대 FIX_ROUNDS 번 고친다.
 * 판은 레인마다 사슬로 남기고(고친 판은 앞 판 아래), 가장 높은 점수를 대표로 삼는다. 점수가 오르지 않으면 되먹임을 멈춘다.
 * 이미 작업이 있으면(다시 요청) 만들지 않고 지금 판(사용자가 손댄 판 포함)에서 출발해 남은 어긋남을 고친다.
 */
async function execute(start: Task, deps: RunDeps): Promise<Task> {
  const ac = new AbortController()
  controllers.set(start.id, ac)
  let task: Task = { ...start, status: 'run', note: undefined, errorKind: undefined, rounds: {}, startedAt: Date.now(), updatedAt: Date.now() }
  liveIds.add(task.id)
  // 레인들과 하트비트가 함께 저장하므로 저장은 한 줄로 세운다
  let writing: Promise<unknown> = Promise.resolve()
  const write = (k: Task) => {
    const p = writing.then(() => putTask(k))
    writing = p.catch(() => {})
    return p
  }
  const setRound = (p: Provider, n: number) => {
    task = { ...task, rounds: { ...task.rounds, [p]: n }, updatedAt: Date.now() }
    return write(task).then(emit)
  }
  // 하트비트: 다른 탭이 이 일을 중단으로 오해하지 않게 updatedAt 을 주기적으로 갱신한다
  const beat = setInterval(() => {
    if (task.status !== 'run') return
    task = { ...task, updatedAt: Date.now() }
    write(task).catch(() => {})
  }, deps.heartbeatMs ?? HEARTBEAT_MS)
  try {
    await write(task)
    emit()
    // 이어 갈 작업. 연결된 작업이 지워지고 없으면 새 작업으로 시작한다(깨진 작업을 쓰지 않는다)
    const prior = task.workId ? await getWork(task.workId) : undefined
    const versions = prior ? await listVersions(prior.id) : []
    const base = prior ? (versions.find((v) => v.id === prior.currentId) ?? versions.find((v) => v.id === task.repId) ?? versions[versions.length - 1] ?? null) : null
    const now = Date.now()
    let work: Work = prior ?? { id: newId(), projectId: task.projectId, bench: 'screen', name: task.name, lang: LANG, currentId: '', example: false, createdAt: now, updatedAt: now }
    // 되먹임으로 고치기: 이어 갈 판이 있고 고치는 길이 있을 때
    const fixing = !!base && !!deps.fix
    if (fixing && openFindings(base).length === 0) {
      task = recomputeTask({ ...task, status: 'needs' }, base)
      task = { ...task, rounds: {} }
      await write(task)
      return task
    }

    const lane = async (p: Provider): Promise<Result> => {
      const steps: Version[] = []
      let last: Version | null = fixing ? base : null
      let failKind = 'network'
      const step = async (out: MadeCode, parent: Version | null): Promise<Version | null> => {
        const analysis = await deps.analyze(LANG, out.code)
        if (analysis.parseError) {
          failKind = 'not-code'
          return null
        }
        const v = versionFrom(work, analysis, { parentId: parent?.id ?? null, source: !parent && task.origin === 'image' ? 'image' : SOURCE_OF[p], lang: LANG, code: out.code, parentFindings: parent?.violations })
        const exceptions = parent ? carryExceptions(parent, v.violations) : []
        return { ...v, exceptions, score: exceptions.length ? scoreWith({ violations: v.violations, exceptions }) : v.score, meta: { model: out.model, ms: out.ms, tokens: out.tokens } satisfies LaneMeta }
      }
      if (!fixing) {
        try {
          const v = await step(await deps.make(p, task, ac.signal), null)
          if (!v) return { p, err: failKind }
          steps.push(v)
          last = v
        } catch (e) {
          return { p, err: (e as { kind?: string }).kind ?? 'network' }
        }
      }
      // 되먹임. 고치는 중 실패하거나 코드가 아니면 거기서 멈추고 앞 판들은 남긴다
      let round = 0
      while (deps.fix && last && !ac.signal.aborted) {
        const open = openFindings(last)
        const go = fixing && round === 0 ? open.length > 0 : shouldFix(last.score, task.target, open.length, round)
        if (!go) break
        await setRound(p, round + 1)
        try {
          const v = await step(await deps.fix(p, task, last.code, open, ac.signal), last)
          if (!v) break
          steps.push(v)
          const better = v.score > last.score
          last = v
          round++
          if (!better) break
        } catch (e) {
          failKind = (e as { kind?: string }).kind ?? 'network'
          break
        }
      }
      return steps.length ? { p, steps } : { p, err: failKind }
    }
    const results = await Promise.all(task.agents.map(lane))
    await writing
    const stopped = ac.signal.aborted
    const good = results.filter((r): r is Extract<Result, { steps: Version[] }> => !r.err)
    if (!good.length) {
      task = { ...task, status: 'needs', note: stopped ? 'stopped' : 'failed', errorKind: stopped ? undefined : results.find((r) => r.err)?.err, rounds: {}, updatedAt: Date.now() }
      await write(task)
      return task
    }
    // 레인 사이를 잇는다: 새로 만든 작업이면 첫 레인의 첫 판이 뿌리고(이어 갈 판이 있으면 그 아래), 다른 레인의 첫 판은 그 뿌리 아래
    const anchor = !fixing ? (base?.id ?? null) : null
    const made: Version[] = good.flatMap((r) => r.steps.map((v, i) => (i === 0 && !fixing ? { ...v, parentId: r === good[0] ? anchor : (anchor ?? good[0].steps[0].id) } : v)))
    const laneScores: Task['laneScores'] = {}
    const fixes: Task['fixes'] = {}
    for (const r of good) {
      laneScores[r.p] = Math.max(...r.steps.map((s) => s.score))
      fixes[r.p] = r.steps.length - (fixing ? 0 : 1)
    }
    // 대표: 가장 높은 점수. 고치는 중이면 출발한 판도 후보라서 더 나아지지 않았으면 그 판이 그대로 대표
    const rep = [...(fixing ? [base] : []), ...made].reduce((a, b) => (b.score > a.score ? b : a))
    work = { ...work, currentId: rep.id, updatedAt: Date.now() }
    await save(work, made)
    const status = statusFor(rep)
    const note: TaskNote | undefined = status === 'needs' ? (stopped ? 'stopped' : 'below') : undefined
    task = { ...task, workId: work.id, repId: rep.id, score: rep.score, left: openFindings(rep).length, laneScores, fixes, rounds: {}, status, note, updatedAt: Date.now() }
    await write(task)
    return task
  } finally {
    clearInterval(beat)
    liveIds.delete(task.id)
    controllers.delete(task.id)
    await writing.catch(() => {})
    emit()
  }
}

/** 작업을 구우면 그 작업의 일은 Fired 로 간다 */
export async function markFiredByWork(projectId: string, workId: string): Promise<void> {
  const k = (await listTasks(projectId)).find((x) => x.workId === workId)
  if (!k || k.status === 'fired') return
  await putTask({ ...k, status: 'fired', note: undefined, updatedAt: Date.now() })
  emit()
}
