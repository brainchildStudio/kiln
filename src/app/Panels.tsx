import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '../router'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Finding } from '../lint/analyze'
import type { ExceptionRec, Version } from '../store/db'
import { exceptedFindings, openFindings } from '../store/exceptions'
import { lineDiff } from './diff'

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

function Ai() {
  const Lane = ({ name }: { name: string }) => (
    <div className="wk-lane">
      <div className="wk-lane-head">
        <b>{name}</b>
        <span className="wk-muted">기본 모델</span>
        <span className="wk-keyst">키 없음</span>
      </div>
      <p className="wk-note">키를 넣으면 AI 가 나머지를 고쳐요</p>
    </div>
  )
  return (
    <>
      <Lane name="Claude" />
      <Lane name="GPT" />
      <Link to="/settings#keys" className="wk-btn is-block is-accent app-blocklink">
        키 넣기
      </Link>
      <p className="wk-note">키 없이도 자동 고침과 직접 고침으로 굽기까지 갈 수 있어요</p>
      <label className="wk-field is-off">
        <span>요청</span>
        <div className="wk-input">남은 위반 전부 고쳐 줘</div>
      </label>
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
  tab: Tab
  setTab: (t: Tab) => void
  original: Version | undefined
  draft: string | null
  setDraft: (d: string | null) => void
  saving: boolean
  onSave: () => void
}

export function Right({ tab, setTab, original, draft, setDraft, saving, onSave, ...c }: RightProps) {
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
        {tab === 'ai' && <Ai />}
        {tab === 'code' && <Code cur={c.cur} original={original} draft={draft} setDraft={setDraft} saving={saving} onSave={onSave} />}
      </div>
    </aside>
  )
}
