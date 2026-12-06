// 일 맡기기: 작업 한 건의 상태 전이, 이름, 실행. 레인 호출과 검사는 호출하는 쪽이 넘긴다(시험에서 바꿔 끼운다).
import type { Analysis, Finding, Lang } from '../lint/analyze'
import { newId, putTask, save, listTasks, getWork, listVersions, type LaneMeta, type Provider, type Task, type TaskNote, type TaskStatus, type Version, type Work } from './db'
import { versionFrom } from './works'

export const DEFAULT_TARGET = 85
export const STATUSES: TaskStatus[] = ['run', 'needs', 'ready', 'fired']
export const SOURCE_OF = { anthropic: 'lane:claude', openai: 'lane:gpt' } as const

/** 점수가 목표 이상이면 검토 대기, 아니면 사용자 차례 */
export const statusFor = (score: number, target: number): TaskStatus => (score >= target ? 'ready' : 'needs')

/** 목표 점수는 5 단위로 50 ~ 100 */
export const stepTarget = (n: number, dir: 1 | -1): number => Math.min(100, Math.max(50, n + dir * 5))

/** 첫 구절을 이름으로. 「 with 」 「 and 」 쉼표 앞까지, 28 자까지 */
export function taskName(prompt: string, fallback: string): string {
  const head = prompt.trim().split(/\s+(?:with|and)\s+|,|\n/i)[0].trim()
  if (!head) return fallback
  return (head.charAt(0).toUpperCase() + head.slice(1)).slice(0, 28)
}

/** 실행 중이던 일이 다른 방문에서 열리면 중단된 것으로 본다. live 는 이 방문에서 실제로 돌고 있는 일 */
export function sweepInterrupted(tasks: Task[], live: ReadonlySet<string>, now = Date.now()): Task[] {
  return tasks.filter((k) => k.status === 'run' && !live.has(k.id)).map((k) => ({ ...k, status: 'needs' as const, note: 'interrupted' as const, updatedAt: now }))
}

/** 상태별 묶음. 각 묶음은 시작이 늦은 것부터 */
export const groupTasks = (tasks: Task[]): Record<TaskStatus, Task[]> => ({
  run: tasks.filter((k) => k.status === 'run'),
  needs: tasks.filter((k) => k.status === 'needs'),
  ready: tasks.filter((k) => k.status === 'ready'),
  fired: tasks.filter((k) => k.status === 'fired'),
})

export function newTask(o: { projectId: string; prompt: string; refs: string[]; agents: Provider[]; target: number; fallbackName: string }): Task {
  const now = Date.now()
  return { id: newId(), projectId: o.projectId, name: taskName(o.prompt, o.fallbackName), prompt: o.prompt.trim(), refs: o.refs, agents: o.agents, target: o.target, status: 'run', workId: null, repId: null, score: 0, laneScores: {}, startedAt: now, createdAt: now, updatedAt: now }
}

// 화면이 일 목록을 다시 읽도록 알리는 통로
const subs = new Set<() => void>()
export const onTasksChanged = (f: () => void) => {
  subs.add(f)
  return () => void subs.delete(f)
}
const emit = () => subs.forEach((f) => f())
const liveIds = new Set<string>()
export const isLive = (id: string) => liveIds.has(id)

/** 목록을 읽으면서 중단된 일을 Needs you 로 돌려 저장한다 */
export async function loadTasks(projectId: string): Promise<Task[]> {
  const all = await listTasks(projectId)
  const swept = sweepInterrupted(all, liveIds)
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
  make: (p: Provider, task: Task) => Promise<MadeCode>
  /** 점검에서 남은 위반을 되먹여 고친다. 없으면 되먹임 없이 한 번만 만든다 */
  fix?: (p: Provider, task: Task, code: string, findings: Finding[]) => Promise<MadeCode>
  analyze: (lang: Lang, code: string) => Promise<Analysis>
}

const LANG: Lang = 'react'
/** 만든 뒤 되먹여 고치는 최대 횟수(레인마다) */
export const FIX_ROUNDS = 2

/** 레인 하나가 남긴 판들. 앞에서부터 만든 판, 고친 판 */
interface Step {
  out: MadeCode
  analysis: Analysis
}

/** 되먹임을 더 돌릴지. 목표 미만이고 위반이 남았고 횟수가 남았을 때만 */
export const shouldFix = (score: number, target: number, findings: number, round: number): boolean => score < target && findings > 0 && round < FIX_ROUNDS

/**
 * 일 한 건을 돌린다. 레인마다 만들고 점검하고, 목표에 못 미치면 남은 위반을 되먹여 최대 FIX_ROUNDS 번 고친다.
 * 판은 레인마다 사슬로 남기고(고친 판은 앞 판 아래), 가장 높은 점수를 대표로 삼는다. 점수가 오르지 않으면 되먹임을 멈춘다.
 * 이미 작업이 있으면(Ask again) 대표 판 아래에 판을 더한다.
 */
export async function runTask(start: Task, deps: RunDeps): Promise<Task> {
  let task: Task = { ...start, status: 'run', note: undefined, errorKind: undefined, rounds: {}, startedAt: Date.now(), updatedAt: Date.now() }
  liveIds.add(task.id)
  // 레인들이 함께 진행 표시를 쓰므로 저장은 한 줄로 세운다
  let writing = Promise.resolve()
  const setRound = (p: Provider, n: number) => {
    task = { ...task, rounds: { ...task.rounds, [p]: n }, updatedAt: Date.now() }
    const snap = task
    writing = writing.then(() => putTask(snap)).then(emit)
    return writing
  }
  try {
    await putTask(task)
    emit()
    type Result = { p: Provider; steps: Step[]; err?: undefined } | { p: Provider; err: string }
    const results = await Promise.all(
      task.agents.map(async (p): Promise<Result> => {
        const steps: Step[] = []
        try {
          const out = await deps.make(p, task)
          const analysis = await deps.analyze(LANG, out.code)
          if (analysis.parseError) return { p, err: 'not-code' }
          steps.push({ out, analysis })
        } catch (e) {
          return { p, err: (e as { kind?: string }).kind ?? 'network' }
        }
        // 되먹임. 고치는 중 실패하거나 코드가 아니면 거기서 멈추고 앞 판들은 남긴다
        while (deps.fix) {
          const last = steps[steps.length - 1]
          if (!shouldFix(last.analysis.score, task.target, last.analysis.findings.length, steps.length - 1)) break
          await setRound(p, steps.length)
          try {
            const out = await deps.fix(p, task, last.out.code, last.analysis.findings)
            const analysis = await deps.analyze(LANG, out.code)
            if (analysis.parseError) break
            steps.push({ out, analysis })
            if (analysis.score <= last.analysis.score) break
          } catch {
            break
          }
        }
        return { p, steps }
      }),
    )
    await writing
    const good = results.filter((r): r is Extract<Result, { steps: Step[] }> => !r.err)
    if (!good.length) {
      task = { ...task, status: 'needs', note: 'failed', errorKind: results.find((r) => r.err)?.err, rounds: {}, updatedAt: Date.now() }
      await putTask(task)
      return task
    }
    const prior = task.workId ? await listVersions(task.workId) : []
    const parent = prior.find((v) => v.id === task.repId) ?? null
    const now = Date.now()
    let work: Work = task.workId
      ? ((await getWork(task.workId)) as Work)
      : { id: newId(), projectId: task.projectId, bench: 'screen', name: task.name, lang: LANG, currentId: '', example: false, createdAt: now, updatedAt: now }
    const made: Version[] = []
    const laneScores: Task['laneScores'] = {}
    const fixes: Task['fixes'] = {}
    for (const r of good) {
      let prev: Version | null = null
      for (const s of r.steps) {
        const root = !parent && !made.length
        const parentId = prev ? prev.id : root ? null : (parent?.id ?? made[0].id)
        const parentFindings = prev ? prev.violations : parent?.violations
        const v = versionFrom(work, s.analysis, { parentId, source: SOURCE_OF[r.p], lang: LANG, code: s.out.code, parentFindings })
        prev = { ...v, meta: { model: s.out.model, ms: s.out.ms, tokens: s.out.tokens } satisfies LaneMeta }
        made.push(prev)
      }
      laneScores[r.p] = Math.max(...r.steps.map((s) => s.analysis.score))
      fixes[r.p] = r.steps.length - 1
    }
    const rep = made.reduce((a, b) => (b.score > a.score ? b : a))
    work = { ...work, currentId: rep.id, updatedAt: Date.now() }
    await save(work, made)
    const status = statusFor(rep.score, task.target)
    const note: TaskNote | undefined = status === 'needs' ? 'below' : undefined
    task = { ...task, workId: work.id, repId: rep.id, score: rep.score, laneScores, fixes, rounds: {}, status, note, updatedAt: Date.now() }
    await putTask(task)
    return task
  } finally {
    liveIds.delete(task.id)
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
