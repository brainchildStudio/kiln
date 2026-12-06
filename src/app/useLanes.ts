import { t } from '../i18n'
// AI 탭의 레인 실행. 레인마다 보내는 중 → 받는 중 → 검사 중을 거쳐 판 하나를 만든다.
// 한 레인이 실패해도 다른 레인의 판은 만든다. 응답이 코드가 아니면 그 레인은 판을 만들지 않는다.
import { useCallback, useEffect, useRef, useState } from 'react'
import { AgentError, createApiAgent, type AgentErrorKind, type Provider } from '../agent'
import { analyzeCode } from '../lint/client'
import type { LintConfig } from '../lint/vendor/tools/ds-lint/types.ts'
import { RULES } from '../lint/vendor/rules/rules.ts'
import { getKeys, type Version, type Work } from '../store/db'
import { openFindings } from '../store/exceptions'
import { SOURCE_OF, addVersion, setCurrent } from '../store/works'
import { laneView } from './laneView'

export const PROVIDERS: Provider[] = ['anthropic', 'openai']

export type Phase = 'sending' | 'receiving' | 'checking'
export type LaneState = { s: 'idle' } | { s: 'run'; phase: Phase } | { s: 'done'; versionId: string } | { s: 'fail'; kind: AgentErrorKind }
export type Lanes = Record<Provider, LaneState>

const IDLE: Lanes = { anthropic: { s: 'idle' }, openai: { s: 'idle' } }

interface Opts {
  work: Work | null
  cur: Version | undefined
  /** 지금 있는 판들. 지워진 판을 나란히 보기에 넣지 않는 데 쓴다 */
  versions: Version[]
  /** 프로젝트 스타일 기준의 검사 설정. 없으면 기본 검사 */
  lintConfig?: LintConfig
  /** 새 판이 생겼을 때. 나란히 볼 판 id 를 함께 넘긴다 */
  onMade: (work: Work, made: Version[], view: string[]) => void
}

export function useLanes({ work, cur, versions, lintConfig, onMade }: Opts) {
  const [keys, setKeys] = useState<Partial<Record<Provider, string>>>({})
  const [loaded, setLoaded] = useState(false)
  const [lanes, setLanes] = useState<Lanes>(IDLE)
  const [extra, setExtra] = useState('')
  const ctl = useRef<AbortController | null>(null)
  const latest = useRef({ work, onMade, lanes, versions })
  latest.current = { work, onMade, lanes, versions }
  // 판 저장은 한 줄로 이어서 한다(두 레인이 같은 작업을 동시에 고쳐 쓰지 않게)
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  useEffect(() => {
    getKeys().then((k) => {
      setKeys(k)
      setLoaded(true)
    })
  }, [])
  // 다른 작업으로 가면 진행 중이던 요청을 끊는다
  useEffect(() => () => ctl.current?.abort(), [])

  const set = (p: Provider, st: LaneState) => setLanes((l) => ({ ...l, [p]: st }))
  const have = PROVIDERS.filter((p) => keys[p])
  const running = PROVIDERS.some((p) => lanes[p].s === 'run')
  const parent = cur
  const open = parent ? openFindings(parent) : []

  const run = useCallback(
    async (which: Provider[]) => {
      if (!parent || !latest.current.work) return
      const from = parent
      const ac = new AbortController()
      ctl.current = ac
      const lane = async (p: Provider) => {
        set(p, { s: 'run', phase: 'sending' })
        try {
          const agent = createApiAgent(p, keys[p]!)
          const out = await agent.fix({
            code: from.code,
            lang: from.lang,
            violations: openFindings(from),
            rules: RULES,
            extra,
            signal: ac.signal,
            onReceiving: () => set(p, { s: 'run', phase: 'receiving' }),
          })
          set(p, { s: 'run', phase: 'checking' })
          const analysis = await analyzeCode(from.lang, out.code, lintConfig)
          if (analysis.parseError) throw new AgentError('not-code', t('pv.parseShort'))
          if (ac.signal.aborted) throw new AgentError('aborted')
          const job = queue.current.then(async () => {
            const r = await addVersion(latest.current.work!, from, SOURCE_OF[p], out.code, analysis, { model: out.model, ms: out.ms, tokens: out.tokens })
            latest.current.work = r.work
            return r
          })
          queue.current = job
          const made = await job
          set(p, { s: 'done', versionId: made.version.id })
          return made.version
        } catch (e) {
          const kind = e instanceof AgentError ? e.kind : 'network'
          set(p, kind === 'aborted' ? { s: 'idle' } : { s: 'fail', kind })
          return null
        }
      }
      const results = await Promise.all(which.map(async (p) => [p, await lane(p)] as const))
      const fresh = new Map(results.flatMap(([p, v]) => (v ? [[p, v.id] as const] : [])))
      if (!fresh.size || !latest.current.work) return
      // 이전에 만든 다른 레인 판이 있으면 같이 나란히 보인다. 순서는 Claude, GPT
      const alive = new Set(latest.current.versions.map((v) => v.id))
      const view = laneView(PROVIDERS, fresh, latest.current.lanes, (id) => alive.has(id))
      const made = results.flatMap(([, v]) => (v ? [v] : []))
      const w = await setCurrent(latest.current.work, view[0])
      latest.current.work = w
      latest.current.onMade(w, made, view)
    },
    [parent, keys, extra, lintConfig],
  )

  return {
    loaded,
    keys,
    have,
    lanes,
    extra,
    setExtra,
    running,
    openCount: open.length,
    run,
    stop: () => ctl.current?.abort(),
  }
}
