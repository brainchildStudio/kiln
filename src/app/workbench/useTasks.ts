// 작업대의 일 맡기기: 프로젝트의 일 목록, 새 일 쓰기, 다시 맡기기, 일 열기
import { useEffect, useState, type MutableRefObject } from 'react'
import { t } from '../../i18n'
import { navigate } from '../../router'
import { analyzeCode } from '../../lint/client'
import type { Task, Version, Work } from '../../store/db'
import type { ResolvedStyle } from '../../store/projects'
import { loadTasks, newTask, onTasksChanged, runTask } from '../../store/tasks'
import { fakeLanes, fixWith, makeWith } from '../taskLanes'
import { clearTaskDraft, hasTaskDraft, saveTaskDraft, type TaskDraft } from '../Tk'
import type { useLanes } from '../useLanes'

interface Opts {
  id: string
  work: Work | null
  versionsRef: MutableRefObject<Version[]>
  refreshWork: () => Promise<void>
  keys: ReturnType<typeof useLanes>['keys']
  style: ResolvedStyle
  onFail: (m: string) => void
  goKeys: () => void
}

export function useTasks({ id, work, versionsRef, refreshWork, keys, style, onFail, goKeys }: Opts) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [composer, setComposer] = useState(hasTaskDraft)
  const [selTask, setSelTask] = useState<string | null>(null)

  // 작업 목록: 프로젝트의 일을 읽고, 일이 바뀌면 다시 읽는다. 다른 방문에서 돌던 일은 중단으로 돌린다
  const projectId = work?.projectId
  useEffect(() => {
    if (!projectId) return
    let dead = false
    const load = async () => {
      const list = await loadTasks(projectId)
      if (dead) return
      setTasks(list)
      const mine = list.find((k) => k.workId === id)
      if (mine?.repId && mine.status !== 'run' && !versionsRef.current.some((v) => v.id === mine.repId)) refreshWork()
    }
    load()
    const off = onTasksChanged(load)
    return () => {
      dead = true
      off()
    }
  }, [projectId, id, refreshWork])
  // 처음 시안이 나오면 그 작업으로 옮겨 간다
  useEffect(() => {
    const k = tasks.find((x) => x.id === selTask)
    if (k?.workId) {
      setSelTask(null)
      navigate(`/w/${k.workId}`)
    }
  }, [tasks, selTask])

  const taskOfWork = tasks.find((k) => k.workId === id)
  const pendingTask = tasks.find((k) => k.id === selTask)
  const hasKey = { anthropic: fakeLanes() || !!keys.anthropic, openai: fakeLanes() || !!keys.openai }
  const launch = (k: Task) => {
    setTasks((ts) => [k, ...ts.filter((x) => x.id !== k.id)])
    runTask(k, { make: makeWith(keys, style), fix: fixWith(keys, style), analyze: (l, c) => analyzeCode(l, c, style.lintConfig) }).catch(() => onFail(t('wk.actionFail')))
  }
  // 키가 없어 키 설정으로 갈 때는 쓰던 글을 두고 가서, 돌아오면 그대로 다시 열린다
  const startTask = (o: TaskDraft) => {
    if (!work) return
    if (o.agents.some((p) => !hasKey[p])) {
      saveTaskDraft(o)
      return goKeys()
    }
    clearTaskDraft()
    const k = newTask({ projectId: work.projectId, ...o, fallbackName: t('im.untitled') })
    setComposer(false)
    setSelTask(k.id)
    launch(k)
  }
  const askAgain = (k: Task) => {
    if (k.agents.some((p) => !hasKey[p])) return goKeys()
    launch(k)
  }
  const openTask = (k: Task) => {
    setComposer(false)
    if (!k.workId) return setSelTask(k.id)
    setSelTask(null)
    if (k.workId !== id) navigate(`/w/${k.workId}`)
  }

  return { tasks, composer, setComposer, selTask, taskOfWork, pendingTask, hasKey, startTask, askAgain, openTask }
}
