// 일 맡기기: 작업 한 건의 상태 전이, 이름, 실행. 레인 호출과 검사는 호출하는 쪽이 넘긴다(시험에서 바꿔 끼운다).
import type { Analysis, Lang } from '../lint/analyze'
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
  analyze: (lang: Lang, code: string) => Promise<Analysis>
}

const LANG: Lang = 'react'

/**
 * 일 한 건을 한 번 돌린다. 레인마다 만들고 한 번 점검해 판으로 남기고, 높은 점수를 대표로 삼는다.
 * 되먹임으로 여러 번 고치는 일은 하지 않는다. 이미 작업이 있으면(Ask again) 대표 판 아래에 판을 더한다.
 */
export async function runTask(start: Task, deps: RunDeps): Promise<Task> {
  let task: Task = { ...start, status: 'run', note: undefined, errorKind: undefined, startedAt: Date.now(), updatedAt: Date.now() }
  liveIds.add(task.id)
  try {
    await putTask(task)
    emit()
    type Result = { p: Provider; out: MadeCode; analysis: Analysis; err?: undefined } | { p: Provider; err: string }
    const results = await Promise.all(
      task.agents.map(async (p): Promise<Result> => {
        try {
          const out = await deps.make(p, task)
          const analysis = await deps.analyze(LANG, out.code)
          if (analysis.parseError) return { p, err: 'not-code' }
          return { p, out, analysis }
        } catch (e) {
          return { p, err: (e as { kind?: string }).kind ?? 'network' }
        }
      }),
    )
    const good = results.filter((r): r is Extract<Result, { out: MadeCode }> => !r.err)
    if (!good.length) {
      task = { ...task, status: 'needs', note: 'failed', errorKind: results.find((r) => r.err)?.err, updatedAt: Date.now() }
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
    for (const r of good) {
      const root = !parent && !made.length
      const v = versionFrom(work, r.analysis, { parentId: root ? null : (parent?.id ?? made[0].id), source: SOURCE_OF[r.p], lang: LANG, code: r.out.code, parentFindings: parent?.violations })
      made.push({ ...v, meta: { model: r.out.model, ms: r.out.ms, tokens: r.out.tokens } satisfies LaneMeta })
    }
    const rep = made.reduce((a, b) => (b.score > a.score ? b : a))
    work = { ...work, currentId: rep.id, updatedAt: Date.now() }
    await save(work, made)
    const laneScores: Task['laneScores'] = {}
    good.forEach((r, i) => (laneScores[r.p] = made[i].score))
    const status = statusFor(rep.score, task.target)
    const note: TaskNote | undefined = status === 'needs' ? 'below' : undefined
    task = { ...task, workId: work.id, repId: rep.id, score: rep.score, laneScores, status, note, updatedAt: Date.now() }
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
