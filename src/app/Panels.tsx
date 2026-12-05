import { useEffect, useMemo, useRef, useState } from 'react'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Finding } from '../lint/analyze'
import type { ExceptionRec, Version } from '../store/db'
import { exceptedFindings, openFindings } from '../store/exceptions'
import { lineDiff } from './diff'
import { DEFAULT_REQUEST, errorLine, LANE_OF, MODEL_OF, type Provider } from '../agent'
import { PROVIDERS, useLanes, type Phase } from './useLanes'
import { Icon } from './icons'
import { Button, Dot, Panel, Seg, sevOfScore } from './kit'

import { ruleTitle } from './words'

const ruleTitleOf = (id: string) => {
  const r = RULES.find((x) => x.id === id)
  return r ? ruleTitle(r) : id
}

export type Tab = 'check' | 'ai' | 'code'

interface FixInfo {
  fixed: number
  busy: boolean
}

interface CheckProps {
  cur: Version
  focus: number | null
  fix: FixInfo
  onFix: () => void
  onFocus: (n: number) => void
  /** 위반 하나를 예외로 두는 시트를 연다 */
  onExcept: (f: Finding) => void
  onUnexcept: (rec: ExceptionRec) => void
  /** 펼친 규칙이 바뀌면 알린다(캔버스 핀을 번호와 점으로 가르는 데 쓴다) */
  onOpenRule?: (id: string | undefined) => void
}

function Check({ cur, focus, fix, onFix, onFocus, onExcept, onUnexcept, onOpenRule }: CheckProps) {
  const ro = cur.source === 'fired'
  const open = openFindings(cur)
  const excepted = exceptedFindings(cur)
  const [openG, setOpenG] = useState<string | undefined>(open[0]?.ruleId)
  const focused = open.find((v) => v.n === focus)
  useEffect(() => onOpenRule?.(openG), [openG])
  useEffect(() => {
    if (focused) setOpenG(focused.ruleId)
  }, [focused])
  useEffect(() => {
    if (focus !== null) document.querySelector(`.k-vrow[data-n="${focus}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [focus, openG])
  const errors = open.filter((v) => v.severity === 'error').length
  const warns = open.length - errors
  const groups = RULES.map((r) => ({ r, items: open.filter((v) => v.ruleId === r.id) })).filter((g) => g.items.length)
  // 열어 둔 묶음이 예외 처리로 사라지면 다음 묶음을 연다
  const firstG = groups[0]?.r.id
  useEffect(() => {
    if (openG && !groups.some((g) => g.r.id === openG)) setOpenG(firstG)
  }, [openG, firstG])
  const scoreSev = sevOfScore(cur.score)
  const total = Math.max(errors + warns + excepted.length, 1)
  return (
    <>
      <div className="k-rbody">
        <div className="k-sum">
          <span className={`k-score is-${scoreSev}`}>{cur.score}</span>
          <span className="k-of">/ 100</span>
          <dl>
            <div>
              <dt className="k-muted">꼭 고칠 것</dt>
              <dd className="k-m">{errors}</dd>
            </div>
            <div>
              <dt className="k-muted">살펴볼 것</dt>
              <dd className="k-m">{warns}</dd>
            </div>
            <div>
              <dt className="k-muted">예외</dt>
              <dd className="k-m">{excepted.length}</dd>
            </div>
          </dl>
          <div className="k-sumbar" aria-hidden="true">
            {errors > 0 && <i className="is-err" style={{ flex: errors / total }} />}
            {warns > 0 && <i className="is-warn" style={{ flex: warns / total }} />}
            {excepted.length > 0 && <i style={{ flex: excepted.length / total }} />}
            {errors + warns + excepted.length === 0 && <i className="is-ok" style={{ flex: 1, background: 'var(--ok)' }} />}
          </div>
        </div>
        {open.length === 0 ? (
          <div className="k-zero">
            <b>어긋남 0</b>
            <span>{ro ? '구운 판은 고칠 수 없어요. 고치려면 「여기서 새 판」을 눌러요.' : '굽기를 켤 수 있어요.'}</span>
          </div>
        ) : (
          <ul className="k-groups">
            {groups.map(({ r, items }) => {
              const on = openG === r.id
              return (
                <li key={r.id}>
                  <button type="button" className="k-ghead" aria-expanded={on} onClick={() => setOpenG(on ? undefined : r.id)}>
                    <Icon name={on ? 'chevD' : 'chevR'} />
                    <Dot sev={r.severity === 'error' ? 'err' : 'warn'} />
                    <span className="k-gtitle">{ruleTitle(r)}</span>
                    <span className="k-gcount k-m">{items.length}</span>
                  </button>
                  {on && (
                    <div className="k-gbody">
                      <p className="k-why">{r.why.split(/(?<=[.요])\s/)[0]}</p>
                      <ul>
                        {items.map((v) => (
                          <li key={v.n} className={`k-vrow ${focus === v.n ? 'is-focus' : ''}`} data-n={v.n} onClick={() => onFocus(v.n)}>
                            <span className={`k-num ${v.severity === 'error' ? 'is-err' : 'is-warn'}`}>{v.n}</span>
                            <span className="k-found" title={`${v.message} (${v.line}행)`}>
                              {v.message}
                            </span>
                            {!ro && (
                              <button
                                type="button"
                                className="k-more"
                                aria-label={`어긋남 ${v.n} 예외로 두기`}
                                title="예외로 두기"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onExcept(v)
                                }}
                              >
                                ⋯
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {excepted.length > 0 && (
          <section className="k-ex" aria-label="예외 목록">
            <h3>예외 {excepted.length}</h3>
            {excepted.map(({ finding: v, rec }) => (
              <div key={`${v.n}`} className="k-exrow">
                <div className="k-exline">
                  <span className={`k-num ${v.severity === 'error' ? 'is-err' : 'is-warn'}`}>{v.n}</span>
                  <span className="k-gtitle">{ruleTitleOf(v.ruleId)}</span>
                  {!ro && (
                    <Button variant="ghost" small aria-label={`예외 ${v.n} 풀기`} onClick={() => onUnexcept(rec)}>
                      예외 풀기
                    </Button>
                  )}
                </div>
                <p className="k-why">사유 {rec.reason}</p>
              </div>
            ))}
          </section>
        )}
      </div>
      {!ro && (
        <div className="k-rfoot">
          {fix.fixed > 0 ? (
            <>
              <span>
                <Dot sev={open.length ? 'err' : 'ok'} /> 어긋남 <span className="k-m">{open.length}</span> 남음
              </span>
              <Button variant="primary" disabled={fix.busy} onClick={onFix}>
                안전한 것 자동 고침({fix.fixed}개)
              </Button>
            </>
          ) : (
            <span>자동으로 고칠 것 없음</span>
          )}
        </div>
      )}
    </>
  )
}

const STAGES: { phase: Phase; label: string }[] = [
  { phase: 'sending', label: '보내는 중' },
  { phase: 'receiving', label: '받는 중' },
  { phase: 'checking', label: '점검 중' },
]

function Progress({ phase }: { phase: Phase }) {
  const at = STAGES.findIndex((x) => x.phase === phase)
  return (
    <ol className="k-prog">
      {STAGES.map((x, i) => (
        <li key={x.phase} className={i < at ? 'is-done' : i === at ? 'is-now' : ''}>
          <i />
          {x.label}
        </li>
      ))}
    </ol>
  )
}

interface AiProps {
  cur: Version
  versions: Version[]
  lanes: ReturnType<typeof useLanes>
  /** 설정의 키 칸으로 간다 */
  onKeys: () => void
}

const KeySt = ({ has }: { has: boolean }) => (
  <span className={`k-keyst ${has ? 'is-have' : ''}`}>
    <Dot sev={has ? 'ok' : undefined} />
    {has ? '키 됨' : '키 없음'}
  </span>
)

function Ai({ cur, versions, lanes: L, onKeys }: AiProps) {
  const ro = cur.source === 'fired'
  const lane = (p: Provider) => {
    const st = L.lanes[p]
    const hasKey = !!L.keys[p]
    const made = st.s === 'done' ? versions.find((v) => v.id === st.versionId) : undefined
    return (
      <div className="k-lane" key={p}>
        <div className="k-lane-head">
          <b>{LANE_OF[p]}</b>
          <span className="k-model">{MODEL_OF[p]}</span>
          <KeySt has={hasKey} />
        </div>
        {!hasKey && L.have.length > 0 && (
          <Button small icon="key" onClick={onKeys}>
            키 넣기
          </Button>
        )}
        {st.s === 'run' && <Progress phase={st.phase} />}
        {made && (
          <div className="k-result">
            <span>
              <b>{made.score}</b>점
            </span>
            <span className="k-muted">
              남은 {openFindings(made).length}
              {made.meta ? ` · ${(made.meta.ms / 1000).toFixed(1)}초` : ''}
            </span>
          </div>
        )}
        {st.s === 'fail' && (
          <div className="k-fail" role="alert">
            <span>{errorLine(st.kind)}</span>
            {st.kind === 'bad-key' && (
              <Button small onClick={onKeys}>
                키 확인
              </Button>
            )}
            <Button small disabled={ro || L.running} onClick={() => L.run([p])}>
              다시
            </Button>
          </div>
        )}
      </div>
    )
  }
  if (L.loaded && L.have.length === 0) {
    const none = (name: string, p: Provider) => (
      <div className="k-lane" key={p}>
        <div className="k-lane-head">
          <b>{name}</b>
          <span className="k-model">{MODEL_OF[p]}</span>
          <KeySt has={false} />
        </div>
        <p className="k-note">키를 넣으면 AI 가 나머지를 고쳐요</p>
      </div>
    )
    return (
      <>
        {none('Claude', 'anthropic')}
        {none('GPT', 'openai')}
        <Button variant="primary" block icon="key" onClick={onKeys}>
          키 넣기
        </Button>
        <p className="k-note">키 없이도 자동 고침과 직접 고침으로 굽기까지 갈 수 있어요</p>
        <label className="k-label">
          <span>요청</span>
          <div className="k-input is-off">{DEFAULT_REQUEST}</div>
        </label>
      </>
    )
  }
  const both = L.have.length === 2
  const label = both ? '두 레인에 맡기기' : `${L.have[0] ? LANE_OF[L.have[0]] : ''} 에 맡기기`
  const none = L.openCount === 0
  return (
    <>
      {PROVIDERS.map(lane)}
      <label className="k-label">
        <span>요청</span>
        <div className="k-input is-off">{DEFAULT_REQUEST}</div>
      </label>
      <label className="k-label">
        <span>덧붙일 말</span>
        <textarea className="k-input" rows={2} placeholder="선택" value={L.extra} disabled={ro || L.running} onChange={(e) => L.setExtra(e.target.value)} />
      </label>
      {L.running ? (
        <Button block onClick={L.stop}>
          멈추기
        </Button>
      ) : (
        <Button variant="primary" block icon="spark" disabled={ro || none || !L.loaded} onClick={() => L.run(L.have)}>
          {label}
        </Button>
      )}
      {ro && <p className="k-note">구운 판은 고칠 수 없어요. 고치려면 「여기서 새 판」을 눌러요</p>}
      {!ro && none && <p className="k-note">남은 어긋남 없음</p>}
    </>
  )
}

interface CodeProps {
  cur: Version
  original: Version | undefined
  /** 편집 중인 글. null 이면 보기 모드 */
  draft: string | null
  setDraft: (d: string | null) => void
  saving: boolean
  onSave: () => void
}

function Code({ cur, original, draft, setDraft, saving, onSave }: CodeProps) {
  const [diff, setDiff] = useState(false)
  const [copied, setCopied] = useState(false)
  const canDiff = !!original && original.id !== cur.id
  const lines = useMemo(() => {
    const own = cur.code.split('\n')
    return diff && canDiff ? lineDiff(original!.code.split('\n'), own) : own.map((s) => ({ k: 'ctx' as const, s }))
  }, [cur, original, diff, canDiff])
  const timer = useRef<number>(0)
  const editing = draft !== null
  const locked = cur.source === 'fired'
  return (
    <>
      <div className="k-codebar">
        {editing ? (
          <span className="k-muted">직접 고치는 중</span>
        ) : canDiff ? (
          <Seg
            label="코드 보기 방식"
            small
            value={diff ? 'diff' : 'code'}
            onChange={(v) => setDiff(v === 'diff')}
            options={[
              { value: 'code', label: '코드' },
              { value: 'diff', label: '원본과 비교' },
            ]}
          />
        ) : (
          <span className="k-muted">{cur.source === 'original' ? '원본' : '지금 판'}</span>
        )}
        <span className="k-grow" />
        {!editing && !locked && (
          <Button small onClick={() => setDraft(cur.code)}>
            고치기
          </Button>
        )}
        <Button
          small
          icon={copied ? 'check' : 'copy'}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(cur.code)
            } catch {
              /* 클립보드 권한이 없으면 표시만 */
            }
            setCopied(true)
            window.clearTimeout(timer.current)
            timer.current = window.setTimeout(() => setCopied(false), 1200)
          }}
        >
          {copied ? '복사됨' : '복사'}
        </Button>
      </div>
      {editing && (
        <>
          <textarea className="k-edit" aria-label="코드 편집" spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <p className="k-note">「새 판으로」를 누르면 「직접 고침」 판을 만들고 바로 다시 점검해요</p>
          <div className="k-modal-actions">
            <Button disabled={saving} onClick={() => setDraft(null)}>
              취소
            </Button>
            <Button variant="primary" disabled={saving || draft === cur.code || !draft.trim()} onClick={onSave}>
              새 판으로
            </Button>
          </div>
        </>
      )}
      {!editing && (
        <pre className="k-code">
          {lines.map((l, i) => (
            <div key={i} className={`k-cl is-${l.k}`}>
              <span className="k-ln">{i + 1}</span>
              <span className="k-mark">{l.k === 'del' ? '-' : l.k === 'add' ? '+' : ' '}</span>
              {l.s || ' '}
            </div>
          ))}
        </pre>
      )}
      {locked && <p className="k-note">구운 판은 고칠 수 없어요. 고치려면 「여기서 새 판」을 눌러요</p>}
    </>
  )
}

interface RightProps extends CheckProps {
  versions: Version[]
  lanes: ReturnType<typeof useLanes>
  onKeys: () => void
  tab: Tab
  setTab: (t: Tab) => void
  original: Version | undefined
  draft: string | null
  setDraft: (d: string | null) => void
  saving: boolean
  onSave: () => void
}

const TABS: { value: Tab; label: string; icon: 'checks' | 'spark' | 'code' }[] = [
  { value: 'check', label: '점검', icon: 'checks' },
  { value: 'ai', label: 'AI', icon: 'spark' },
  { value: 'code', label: '코드', icon: 'code' },
]

export function Right({ tab, setTab, original, draft, setDraft, saving, onSave, versions, lanes, onKeys, ...c }: RightProps) {
  const n = openFindings(c.cur).length
  return (
    <Panel
      title={TABS.find((t) => t.value === tab)!.label}
      icon={tab === 'check' ? 'sliders' : tab === 'ai' ? 'spark' : 'code'}
      count={tab === 'check' ? n : undefined}
      className="k-right"
      right={
        <div className="k-seg" role="tablist" aria-label="오른쪽 패널">
          {TABS.map((t) => (
            <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} className={tab === t.value ? 'is-on' : ''} onClick={() => setTab(t.value)}>
              <Icon name={t.icon} />
              {t.label}
            </button>
          ))}
        </div>
      }
    >
      {tab === 'check' && <Check {...c} />}
      {tab === 'ai' && (
        <div className="k-rbody">
          <Ai cur={c.cur} versions={versions} lanes={lanes} onKeys={onKeys} />
        </div>
      )}
      {tab === 'code' && (
        <div className="k-rbody">
          <Code cur={c.cur} original={original} draft={draft} setDraft={setDraft} saving={saving} onSave={onSave} />
        </div>
      )}
    </Panel>
  )
}
