// 일 맡기기 화면 부품: 왼쪽 작업 목록 레일, 새 작업 카드, 진행 표시, 점검 칸 안내.
import { useEffect, useRef, useState } from 'react'
import { REF_IMAGE_TYPES, errorLine, type AgentErrorKind, type Provider } from '../agent'
import { t } from '../i18n'
import type { Task, TaskStatus } from '../store/db'
import { DEFAULT_TARGET, FIX_ROUNDS, groupTasks, stepTarget } from '../store/tasks'
import { Icon } from './icons'
import { Button, Dot, Panel } from './kit'
import { ago } from './time'
import './tk.css'

/** 실행 중인 일이 있을 때만 1초마다 시계를 돌린다. 시계를 쓰는 부품 안에서만 다시 그린다 */
function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const h = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(h)
  }, [active])
  return now
}

/** 키가 없어 키 설정으로 가기 전에 쓰던 글을 두고 가는 곳(돌아오면 그대로 열린다) */
export interface TaskDraft {
  prompt: string
  refs: string[]
  agents: Provider[]
  target: number
  /** 이미지로 시작한 일이면 'image'(「이 그림대로 재현」), 이때 name 은 작업 이름 */
  origin?: 'image'
  name?: string
}
const DRAFT_KEY = 'kiln:task-draft'
export function saveTaskDraft(d: TaskDraft): void {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d))
  } catch {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, refs: [] }))
    } catch {
      // 저장 공간이 없으면 글만이라도 못 남기는 것이라 그대로 둔다
    }
  }
}
export function loadTaskDraft(): TaskDraft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as TaskDraft | null
    return d && typeof d.prompt === 'string' && Array.isArray(d.agents) && d.agents.length ? { ...d, refs: Array.isArray(d.refs) ? d.refs : [], origin: d.origin === 'image' ? 'image' : undefined } : null
  } catch {
    return null
  }
}
export const hasTaskDraft = () => loadTaskDraft() !== null
export function clearTaskDraft(): void {
  try {
    sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    // 접근할 수 없으면 지울 것도 없다
  }
}

const BADGE = { anthropic: 'C', openai: 'G' } as const
const NAME = { anthropic: 'Claude', openai: 'GPT' } as const
export const whoOf = (agents: Provider[]) => (agents.length > 1 ? t('tk.bothWho') : NAME[agents[0]])

const Badges = ({ agents }: { agents: Provider[] }) => (
  <span className="k-tk-ag">
    {agents.map((p) => (
      <i key={p} className={`k-tk-ab ${p === 'openai' ? 'is-g' : ''}`} title={NAME[p]}>
        {BADGE[p]}
      </i>
    ))}
  </span>
)

const GROUPS: { s: TaskStatus; label: () => string }[] = [
  { s: 'run', label: () => t('tk.run') },
  { s: 'needs', label: () => t('tk.needs') },
  { s: 'ready', label: () => t('tk.ready') },
  { s: 'fired', label: () => t('tk.fired') },
]

const mmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}
/** 실행 중 가장 앞선 되먹임 차례. 없으면 0 */
const roundOf = (k: Task) => Math.max(0, ...Object.values(k.rounds ?? {}).map((n) => n ?? 0))
const fixCount = (k: Task) => Math.max(0, ...Object.values(k.fixes ?? {}).map((n) => n ?? 0))
const timeOf = (k: Task, now: number) => (k.status === 'run' ? mmss(now - k.startedAt) : ago(k.updatedAt, now))
const whyOf = (k: Task) => (k.status === 'run' ? (roundOf(k) ? t('tk.sFixing', { n: roundOf(k), max: FIX_ROUNDS }) : '') : k.status !== 'needs' ? '' : k.note === 'interrupted' ? t('tk.sInterrupted') : k.note === 'failed' ? t('tk.sFailed') : k.note === 'stopped' ? t('tk.sStopped') : t('tk.needs'))

const StatusIcon = ({ s }: { s: TaskStatus }) =>
  s === 'run' ? <i className="k-tk-spin" /> : s === 'needs' ? <i className="k-tk-q">!</i> : <Icon name={s === 'ready' ? 'check' : 'flame'} />

interface RailProps {
  tasks: Task[]
  selId: string | null
  onOpen: (k: Task) => void
  onNew: () => void
}

export function TaskRail({ tasks, selId, onOpen, onNew }: RailProps) {
  const [firedOpen, setFiredOpen] = useState(false)
  const now = useNow(tasks.some((k) => k.status === 'run'))
  const g = groupTasks(tasks)
  return (
    <Panel title={t('tk.title')} icon="checks" className="k-tk" right={<Button small icon="plus" onClick={onNew}>{t('tk.new')}</Button>}>
      <div className="k-pb k-tk-list" aria-label={t('tk.rail')}>
        {GROUPS.map(({ s, label }) => {
          const list = g[s]
          if (!list.length && s !== 'needs') return null
          return (
            <section key={s} className={`k-tk-grp is-${s}`}>
              <h3>
                {label()}
                <span className="k-m">{list.length}</span>
                {s === 'fired' && (
                  <button type="button" className="k-tk-tog" aria-expanded={firedOpen} onClick={() => setFiredOpen(!firedOpen)}>
                    {firedOpen ? t('tk.hide') : t('tk.show')}
                  </button>
                )}
              </h3>
              {s === 'fired' && !firedOpen ? null : list.length ? (
                list.map((k) => (
                  <button key={k.id} type="button" className={`k-tk-row is-${k.status} ${selId === k.id ? 'is-sel' : ''}`} aria-label={t('tk.open', { name: k.name })} onClick={() => onOpen(k)}>
                    <span className="k-tk-st">
                      <StatusIcon s={k.status} />
                    </span>
                    <span className="k-tk-nm">
                      <b>{k.name}</b>
                      <small>
                        <Badges agents={k.agents} />
                        <span className="k-m">{timeOf(k, now)}</span>
                        {whyOf(k) && <em>{whyOf(k)}</em>}
                      </small>
                    </span>
                    <span className="k-tk-sc k-m">
                      {k.status === 'run' && !k.workId ? '0' : k.score}
                      <small>/{k.target}</small>
                    </span>
                  </button>
                ))
              ) : (
                <p className="k-tk-none">{t('tk.none')}</p>
              )}
            </section>
          )
        })}
      </div>
    </Panel>
  )
}

const MAX_REFS = 3
const MAX_BYTES = 2 * 1024 * 1024
const readUrl = (f: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(f)
  })

type Pick = 'anthropic' | 'openai' | 'both'
const AGENTS_OF: Record<Pick, Provider[]> = { anthropic: ['anthropic'], openai: ['openai'], both: ['anthropic', 'openai'] }

interface ComposerProps {
  rules: number
  /** 키 있음 여부. 없는 레인으로 시작하면 키 설정으로 보낸다 */
  has: Record<Provider, boolean>
  onStart: (o: TaskDraft) => void
  onClose: () => void
}

export function TaskComposer({ rules, has, onStart, onClose }: ComposerProps) {
  const [saved] = useState(loadTaskDraft)
  const [prompt, setPrompt] = useState(saved?.prompt ?? '')
  const [refs, setRefs] = useState<{ name: string; url: string }[]>(() => (saved?.refs ?? []).map((url, i) => ({ name: `ref ${i + 1}`, url })))
  const [pick, setPick] = useState<Pick>(() => (saved ? (saved.agents.length > 1 ? 'both' : (saved.agents[0] as Exclude<Pick, 'both'>)) : 'anthropic'))
  const [target, setTarget] = useState(saved?.target ?? DEFAULT_TARGET)
  const [refErr, setRefErr] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const agents = AGENTS_OF[pick]
  const missing = agents.filter((p) => !has[p])
  const go = () => prompt.trim() && onStart({ prompt, refs: refs.map((r) => r.url), agents, target, ...(saved?.origin && refs.length ? { origin: saved.origin, name: saved.name } : {}) })
  const add = async (list: FileList | null) => {
    const files = [...(list ?? [])]
    setRefErr(files.some((f) => !REF_IMAGE_TYPES.includes(f.type)))
    const ok = files.filter((f) => REF_IMAGE_TYPES.includes(f.type) && f.size <= MAX_BYTES).slice(0, MAX_REFS - refs.length)
    const next = await Promise.all(ok.map(async (f) => ({ name: f.name, url: await readUrl(f) })))
    setRefs((r) => [...r, ...next])
  }
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <section className="k-tk-cmp" aria-label={t('tk.new')}>
      <h2>
        <span>{t('tk.new')}</span>
        <small>{t('tk.cmpSub', { n: rules })}</small>
      </h2>
      <textarea className="k-input k-tk-prompt" autoFocus aria-label={t('tk.promptLabel')} placeholder={t('tk.promptPh')} value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => e.metaKey && e.key === 'Enter' && go()} />
      <div className="k-tk-crow">
        {refs.map((r, i) => (
          <span key={r.url} className="k-tk-ref">
            <img src={r.url} alt="" />
            {r.name}
            <button type="button" aria-label={t('tk.refDrop')} onClick={() => setRefs(refs.filter((_, j) => j !== i))}>
              <Icon name="close" size="xs" />
            </button>
          </span>
        ))}
        {refs.length < MAX_REFS && (
          <Button small icon="plus" title={t('tk.refLimit')} onClick={() => file.current?.click()}>
            {t('tk.addRef')}
          </Button>
        )}
        <input ref={file} type="file" accept={REF_IMAGE_TYPES.join(",")} multiple hidden onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
      </div>
      <div className="k-tk-crow">
        <span className="k-tk-lbl">{t('tk.agent')}</span>
        <div className="k-seg" role="group" aria-label={t('tk.agent')}>
          {(['anthropic', 'openai', 'both'] as const).map((v) => (
            <button key={v} type="button" className={pick === v ? 'is-on' : ''} aria-pressed={pick === v} onClick={() => setPick(v)}>
              {v === 'both' ? t('tk.both') : NAME[v]}
            </button>
          ))}
        </div>
        <span className="k-tk-lbl">{t('tk.target')}</span>
        <div className="k-tk-step">
          <button type="button" aria-label={t('tk.targetDown')} onClick={() => setTarget(stepTarget(target, -1))}>
            <Icon name="minus" />
          </button>
          <span className="k-m">{t('tk.pts', { n: target })}</span>
          <button type="button" aria-label={t('tk.targetUp')} onClick={() => setTarget(stepTarget(target, 1))}>
            <Icon name="plus" />
          </button>
        </div>
        <span className="k-grow" />
        <Button variant="primary" disabled={!prompt.trim()} onClick={go}>
          {t('tk.start')}
        </Button>
      </div>
      {refErr && <p className="k-tk-warn">{t('tk.refType')}</p>}
      {missing.length > 0 && <p className="k-tk-warn">{t('tk.keyMissing', { who: whoOf(missing) })}</p>}
    </section>
  )
}

/** 시안 위에 덮는 진행 표시 */
export function TaskRunning({ task, again, onStop }: { task: Task; again?: boolean; onStop?: () => void }) {
  const now = useNow(task.status === 'run')
  return (
    <div className="k-tk-run" role="status">
      <i className="k-tk-spin is-lg" />
      <span>{roundOf(task) ? t('tk.fixing', { who: whoOf(task.agents), n: roundOf(task), max: FIX_ROUNDS }) : t(again ? 'tk.workingAgain' : 'tk.working', { who: whoOf(task.agents) })}</span>
      <span className="k-m">{mmss(now - task.startedAt)}</span>
      {onStop && (
        <Button small onClick={onStop}>
          {t('tk.stop')}
        </Button>
      )}
    </div>
  )
}

/** 첫 시안이 나오기 전의 가운데 칸. 실행 중이 아니면 왜 멈췄는지를 보인다 */
export function TaskPending({ task, onStop, onKeys }: { task: Task; onStop?: () => void; onKeys?: () => void }) {
  const run = task.status === 'run'
  return (
    <div className="k-tk-pend">
      <div className="k-tk-cap">
        <b>{task.name}</b>
        <span className="k-chip">{run ? t('tk.run') : t('tk.needs')}</span>
        <Badges agents={task.agents} />
      </div>
      {run ? (
        <TaskRunning task={task} onStop={onStop} />
      ) : (
        <>
          <p className="k-tk-warn">{noteText(task)}</p>
          {task.note === 'failed' && task.errorKind === 'bad-key' && onKeys && (
            <Button onClick={onKeys}>{t('tk.checkKey')}</Button>
          )}
        </>
      )}
    </div>
  )
}

const noteText = (k: Task) =>
  k.note === 'interrupted'
    ? t('tk.noteInterrupted')
    : k.note === 'stopped'
      ? t('tk.noteStopped')
      : k.note === 'failed'
        ? t('tk.noteFailed', { why: errorLine((k.errorKind ?? 'network') as AgentErrorKind) })
        : fixCount(k)
          ? t('tk.noteBelowFixed', { n: k.left ?? 1, r: fixCount(k) })
          : t('tk.noteBelow', { n: k.left ?? 1 })

/** 점검 칸 위에 붙는 일의 상태. 점수와 목표, 확인 필요 안내, 다시 요청. inFoot 이면 다시 요청은 점검 칸 하단에 따로 있다 */
export function TaskNote({ task, onAsk, onKeys, inFoot }: { task: Task; onAsk: () => void; onKeys?: () => void; inFoot?: boolean }) {
  const need = task.status === 'needs'
  const both = task.agents.length > 1 && task.laneScores.anthropic !== undefined && task.laneScores.openai !== undefined
  return (
    <div className="k-tk-note">
      <div className="k-tk-goal">
        <b className={`k-m ${need ? 'is-warn' : ''}`}>{task.score}</b>
        <span className="k-m">/ {task.target}</span>
        <span className="k-grow" />
        <Badges agents={task.agents} />
      </div>
      <div className="k-tk-meter" aria-hidden="true">
        <i className={need ? 'is-warn' : 'is-ok'} style={{ width: `${task.score}%` }} />
        <s style={{ left: `${task.target}%` }} />
      </div>
      {both && <p className="k-tk-sub">{t('tk.compare', { a: task.laneScores.anthropic!, b: task.laneScores.openai! })}</p>}
      {need ? (
        <div className="k-tk-call">
          <b>
            <Dot sev="warn" />
            {t('tk.needs')}
          </b>
          <span>{noteText(task)}</span>
          {task.note === 'failed' && task.errorKind === 'bad-key' && onKeys && (
            <Button small onClick={onKeys}>
              {t('tk.checkKey')}
            </Button>
          )}
        </div>
      ) : (
        task.status === 'ready' && <p className="k-tk-sub">{fixCount(task) ? t('tk.readyNoteFixed', { n: task.score, r: fixCount(task) }) : t('tk.readyNote', { n: task.score })}</p>
      )}
      {!inFoot && task.status !== 'run' && task.status !== 'fired' && (
        <Button block onClick={onAsk}>
          {t('tk.askAgain')}
        </Button>
      )}
    </div>
  )
}

/** 첫 시안이 없는 일의 오른쪽 칸 */
export function TaskSide({ task, onAsk, onKeys }: { task: Task; onAsk: () => void; onKeys?: () => void }) {
  return (
    <Panel title={t('tk.checkTitle')} icon="checks" className="k-right">
      <div className="k-rbody">
        <TaskNote task={task} onAsk={onAsk} onKeys={onKeys} />
      </div>
    </Panel>
  )
}
