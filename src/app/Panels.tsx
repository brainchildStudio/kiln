import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '../router'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Version } from '../store/db'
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
}

function Check({ cur, focus, fix, onFix, onFocus }: CheckProps) {
  const [openG, setOpenG] = useState<string | undefined>(cur.violations[0]?.ruleId)
  const focused = cur.violations.find((v) => v.n === focus)
  useEffect(() => {
    if (focused) setOpenG(focused.ruleId)
  }, [focused])
  useEffect(() => {
    if (focus !== null) document.querySelector(`.wk-vrow[data-n="${focus}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [focus, openG])
  const errors = cur.violations.filter((v) => v.severity === 'error').length
  const warns = cur.violations.length - errors
  const groups = RULES.map((r) => ({ r, items: cur.violations.filter((v) => v.ruleId === r.id) })).filter((g) => g.items.length)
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
            <dd className="tab">{cur.exceptions.length}</dd>
          </div>
        </dl>
      </div>
      {fix.fixed > 0 ? (
        <button type="button" className="wk-btn is-block is-accent" disabled={fix.busy} onClick={onFix}>
          안전한 것 자동 고침({fix.fixed}개)
        </button>
      ) : (
        <p className="wk-note">자동으로 고칠 것 없음</p>
      )}
      {cur.violations.length === 0 ? (
        <div className="wk-zero">
          <b>위반 0</b>
          <span>남은 위반이 없어요.</span>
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

function Code({ cur, original }: { cur: Version; original: Version | undefined }) {
  const [diff, setDiff] = useState(false)
  const [copied, setCopied] = useState(false)
  const canDiff = !!original && original.id !== cur.id
  const lines = useMemo(() => {
    const own = cur.code.split('\n')
    return diff && canDiff ? lineDiff(original!.code.split('\n'), own) : own.map((s) => ({ k: 'ctx' as const, s }))
  }, [cur, original, diff, canDiff])
  const timer = useRef<number>(0)
  return (
    <>
      <div className="wk-codebar">
        {canDiff ? (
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
      <pre className="wk-code">
        {lines.map((l, i) => (
          <div key={i} className={`wk-cl is-${l.k}`}>
            <span className="wk-ln">{i + 1}</span>
            <span className="wk-mark">{l.k === 'del' ? '-' : l.k === 'add' ? '+' : ' '}</span>
            {l.s || ' '}
          </div>
        ))}
      </pre>
    </>
  )
}

interface RightProps extends CheckProps {
  tab: Tab
  setTab: (t: Tab) => void
  original: Version | undefined
}

export function Right({ tab, setTab, original, ...c }: RightProps) {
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
        {tab === 'code' && <Code cur={c.cur} original={original} />}
      </div>
    </aside>
  )
}
