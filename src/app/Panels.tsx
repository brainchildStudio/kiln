import { useEffect, useMemo, useRef, useState } from 'react'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Finding } from '../lint/analyze'
import type { ExceptionRec, Version } from '../store/db'
import { exceptedFindings, openFindings } from '../store/exceptions'
import { lineDiff } from './diff'
import { DEFAULT_REQUEST, errorLine, LANE_OF, MODEL_OF, type Provider } from '../agent'
import { PROVIDERS, useLanes, type Phase } from './useLanes'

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
}

function Check({ cur, focus, fix, onFix, onFocus, onExcept, onUnexcept }: CheckProps) {
  const ro = cur.source === 'fired'
  const open = openFindings(cur)
  const excepted = exceptedFindings(cur)
  const [openG, setOpenG] = useState<string | undefined>(open[0]?.ruleId)
  const focused = open.find((v) => v.n === focus)
  useEffect(() => {
    if (focused) setOpenG(focused.ruleId)
  }, [focused])
  useEffect(() => {
    if (focus !== null) document.querySelector(`.wk-vrow[data-n="${focus}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [focus, openG])
  const errors = open.filter((v) => v.severity === 'error').length
  const warns = open.length - errors
  const groups = RULES.map((r) => ({ r, items: open.filter((v) => v.ruleId === r.id) })).filter((g) => g.items.length)
  // 열어 둔 묶음이 예외 처리로 사라지면 다음 묶음을 연다
  const firstG = groups[0]?.r.id
  useEffect(() => {
    if (openG && !groups.some((g) => g.r.id === openG)) setOpenG(firstG)
  }, [openG, firstG])
  return (
    <>
      <div className="wk-sum">
        <div className="wk-score tab">{cur.score}</div>
        <dl>
          <div>
            <dt>오류</dt>
            <dd className="tab">{errors}</dd>
          </div>
          <div>
            <dt>경고</dt>
            <dd className="tab">{warns}</dd>
          </div>
          <div>
            <dt>예외</dt>
            <dd className="tab">{excepted.length}</dd>
          </div>
        </dl>
      </div>
      {ro ? null : fix.fixed > 0 ? (
        <button type="button" className="wk-btn is-block is-accent" disabled={fix.busy} onClick={onFix}>
          안전한 것 자동 고침({fix.fixed}개)
        </button>
      ) : (
        <p className="wk-note">자동으로 고칠 것 없음</p>
      )}
      {open.length === 0 ? (
        <div className="wk-zero">
          <b>위반 0</b>
          <span>{ro ? '구운 판은 고칠 수 없어요. 고치려면 「여기서 새 판」을 눌러요.' : '굽기를 켤 수 있어요.'}</span>
        </div>
      ) : (
        <ul className="wk-groups">
          {groups.map(({ r, items }) => {
            const on = openG === r.id
            return (
              <li key={r.id}>
                <button type="button" className="wk-ghead" aria-expanded={on} onClick={() => setOpenG(on ? undefined : r.id)}>
                  <span className={`wk-caret ${on ? 'is-open' : ''}`} />
                  <span className={`wk-sev is-${r.severity}`} />
                  <span className="wk-gtitle">{r.title}</span>
                  <span className="wk-gcount tab">{items.length}</span>
                </button>
                {on && (
                  <>
                    <p className="wk-why">{r.why.split(/(?<=[.요])\s/)[0]}</p>
                    <ul>
                      {items.map((v) => (
                        <li key={v.n} className={`wk-vrow app-vrow ${focus === v.n ? 'is-focus' : ''}`} data-n={v.n} onClick={() => onFocus(v.n)}>
                          <span className={`wk-num ${v.severity === 'error' ? 'is-err' : 'is-warn'} tab`}>{v.n}</span>
                          <span className="wk-found" title={`${v.message} (${v.line}행)`}>
                            {v.message}
                          </span>
                          {!ro && (
                            <button
                              type="button"
                              className="wk-more"
                              aria-label={`위반 ${v.n} 예외로 두기`}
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
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {excepted.length > 0 && (
        <section className="wk-ex" aria-label="예외 목록">
          <h3 className="wk-h">예외 {excepted.length}</h3>
          {excepted.map(({ finding: v, rec }) => (
            <div key={`${v.n}`} className="wk-exrow">
              <div className="wk-exline">
                <span className={`wk-num ${v.severity === 'error' ? 'is-err' : 'is-warn'} tab`}>{v.n}</span>
                <span className="wk-gtitle">{RULES.find((r) => r.id === v.ruleId)?.title ?? v.ruleId}</span>
                {!ro && (
                  <button type="button" className="wk-btn is-ghost is-sm" aria-label={`예외 ${v.n} 풀기`} onClick={() => onUnexcept(rec)}>
                    예외 풀기
                  </button>
                )}
              </div>
              <p className="wk-why">사유 {rec.reason}</p>
            </div>
          ))}
        </section>
      )}
    </>
  )
}

const STAGES: { phase: Phase; label: string }[] = [
  { phase: 'sending', label: '보내는 중' },
  { phase: 'receiving', label: '받는 중' },
  { phase: 'checking', label: '검사 중' },
]

function Progress({ phase }: { phase: Phase }) {
  const at = STAGES.findIndex((x) => x.phase === phase)
  return (
    <ol className="wk-prog">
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

function Ai({ cur, versions, lanes: L, onKeys }: AiProps) {
  const ro = cur.source === 'fired'
  const lane = (p: Provider) => {
    const st = L.lanes[p]
    const hasKey = !!L.keys[p]
    const made = st.s === 'done' ? versions.find((v) => v.id === st.versionId) : undefined
    return (
      <div className="wk-lane" key={p}>
        <div className="wk-lane-head">
          <b>{LANE_OF[p]}</b>
          <span className="wk-muted">{MODEL_OF[p]}</span>
          <span className="wk-keyst">{hasKey ? '키 됨' : '키 없음'}</span>
        </div>
        {!hasKey && L.have.length > 0 && (
          <button type="button" className="wk-btn is-sm is-accent" onClick={onKeys}>
            키 넣기
          </button>
        )}
        {st.s === 'run' && <Progress phase={st.phase} />}
        {made && (
          <div className="wk-result">
            <span className="tab">
              <b>{made.score}</b>점
            </span>
            <span className="wk-muted">
              남은 {openFindings(made).length}
              {made.meta ? ` · ${(made.meta.ms / 1000).toFixed(1)}초` : ''}
            </span>
          </div>
        )}
        {st.s === 'fail' && (
          <div className="wk-fail" role="alert">
            <span>{errorLine(st.kind)}</span>
            {st.kind === 'bad-key' && (
              <button type="button" className="wk-btn is-sm" onClick={onKeys}>
                키 확인
              </button>
            )}
            <button type="button" className="wk-btn is-sm" disabled={ro || L.running} onClick={() => L.run([p])}>
              다시
            </button>
          </div>
        )}
      </div>
    )
  }
  if (L.loaded && L.have.length === 0) {
    const none = (name: string, p: Provider) => (
      <div className="wk-lane" key={p}>
        <div className="wk-lane-head">
          <b>{name}</b>
          <span className="wk-muted">{MODEL_OF[p]}</span>
          <span className="wk-keyst">키 없음</span>
        </div>
        <p className="wk-note">키를 넣으면 AI 가 나머지를 고쳐요</p>
      </div>
    )
    return (
      <>
        {none('Claude', 'anthropic')}
        {none('GPT', 'openai')}
        <button type="button" className="wk-btn is-block is-accent" onClick={onKeys}>
          키 넣기
        </button>
        <p className="wk-note">키 없이도 자동 고침과 직접 고침으로 굽기까지 갈 수 있어요</p>
        <label className="wk-field is-off">
          <span>요청</span>
          <div className="wk-input">{DEFAULT_REQUEST}</div>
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
      <label className="wk-field">
        <span>요청</span>
        <div className="wk-input">{DEFAULT_REQUEST}</div>
      </label>
      <label className="wk-field">
        <span>덧붙일 말</span>
        <textarea className="wk-input app-extra" rows={2} placeholder="선택" value={L.extra} disabled={ro || L.running} onChange={(e) => L.setExtra(e.target.value)} />
      </label>
      {L.running ? (
        <button type="button" className="wk-btn is-block" onClick={L.stop}>
          멈추기
        </button>
      ) : (
        <button type="button" className="wk-btn is-block is-accent" disabled={ro || none || !L.loaded} onClick={() => L.run(L.have)}>
          {label}
        </button>
      )}
      {ro && <p className="wk-note">구운 판은 고칠 수 없어요. 고치려면 「여기서 새 판」을 눌러요</p>}
      {!ro && none && <p className="wk-note">남은 위반이 없어요</p>}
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
      <div className="wk-codebar">
        {editing ? (
          <span className="wk-muted">직접 고치는 중</span>
        ) : canDiff ? (
          <div className="wk-seg">
            <button type="button" className={diff ? '' : 'is-on'} onClick={() => setDiff(false)}>
              코드
            </button>
            <button type="button" className={diff ? 'is-on' : ''} onClick={() => setDiff(true)}>
              원본과 비교
            </button>
          </div>
        ) : (
          <span className="wk-muted">{cur.source === 'original' ? '원본' : '지금 판'}</span>
        )}
        <span className="wk-grow" />
        {!editing && !locked && (
          <button type="button" className="wk-btn is-sm" onClick={() => setDraft(cur.code)}>
            고치기
          </button>
        )}
        <button
          type="button"
          className="wk-btn is-sm"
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
        </button>
      </div>
      {editing && (
        <>
          <textarea
            className="app-edit"
            aria-label="코드 편집"
            spellCheck={false}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <p className="wk-note">「새 판으로」를 누르면 「직접 고침」 판을 만들고 바로 다시 검사해요</p>
          <div className="wk-sheet-actions">
            <button type="button" className="wk-btn" disabled={saving} onClick={() => setDraft(null)}>
              취소
            </button>
            <button type="button" className="wk-btn is-primary" disabled={saving || draft === cur.code || !draft.trim()} onClick={onSave}>
              새 판으로
            </button>
          </div>
        </>
      )}
      {!editing && <pre className="wk-code">
        {lines.map((l, i) => (
          <div key={i} className={`wk-cl is-${l.k}`}>
            <span className="wk-ln">{i + 1}</span>
            <span className="wk-mark">{l.k === 'del' ? '-' : l.k === 'add' ? '+' : ' '}</span>
            {l.s || ' '}
          </div>
        ))}
      </pre>}
      {locked && <p className="wk-note">구운 판은 고칠 수 없어요. 고치려면 「여기서 새 판」을 눌러요</p>}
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

export function Right({ tab, setTab, original, draft, setDraft, saving, onSave, versions, lanes, onKeys, ...c }: RightProps) {
  const tabs: [Tab, string][] = [
    ['check', '검사'],
    ['ai', 'AI'],
    ['code', '코드'],
  ]
  return (
    <aside className="wk-right">
      <div className="wk-tabs" role="tablist">
        {tabs.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      <div className="wk-rbody">
        {tab === 'check' && <Check {...c} />}
        {tab === 'ai' && <Ai cur={c.cur} versions={versions} lanes={lanes} onKeys={onKeys} />}
        {tab === 'code' && <Code cur={c.cur} original={original} draft={draft} setDraft={setDraft} saving={saving} onSave={onSave} />}
      </div>
    </aside>
  )
}
