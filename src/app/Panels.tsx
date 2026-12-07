import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Finding } from '../lint/analyze'
import type { ExceptionRec, Version } from '../store/db'
import { exceptedFindings, openFindings } from '../store/exceptions'
import { lineDiff } from './diff'
import { errorLine, LANE_OF, MODEL_OF, type Provider } from '../agent'
import { PROVIDERS, useLanes, type Phase } from './useLanes'
import { t } from '../i18n'
import { Icon, type IconName } from './icons'
import { Button, Dot, Panel, Seg, sevOfScore } from './kit'
import { StyleTab, type StyleTabProps } from './Sy'
import { itemKey, type MeasureView } from './measureView'
import { CONTRAST_LEVELS, MAX_ELEMENTS, type AuditItem, type ContrastLevel } from '../preview/measure'
import { candidatesOf, previewOf, sameValueOf, spanOf, type PickCtx, type TryEdit } from './fixPick'

import { foundText, ruleTitle, ruleWhy } from './words'

const ruleTitleOf = (id: string) => {
  const r = RULES.find((x) => x.id === id)
  return r ? ruleTitle(r) : id
}

export type Tab = 'check' | 'style' | 'ai' | 'code' | 'compare'

interface FixInfo {
  fixed: number
  busy: boolean
}

/** 위반 하나의 고칠 값 후보를 고르는 데 필요한 것 */
export interface PickProps {
  ctx: PickCtx
  /** 지금 판의 코드(미리보기 덮어쓰기와 자리 확인에 쓴다) */
  code: string
  busy: boolean
  /** 후보에 올리거나 떠날 때(null) 미리보기에 덮을 값 */
  onTry: (e: TryEdit | null) => void
  /** 위반 하나(all 이면 같은 값 전부)를 text 로 바꿔 새 판으로 */
  onApply: (f: Finding, text: string, all: boolean) => void
}

interface CheckProps {
  cur: Version
  focus: number | null
  fix: FixInfo
  onFix: () => void
  /** 일 맡기기의 Needs you 작업이면 하단에 Ask again 을 함께 둔다 */
  onAsk?: () => void
  onFocus: (n: number) => void
  /** 위반 하나를 예외로 두는 시트를 연다 */
  onExcept: (f: Finding) => void
  onUnexcept: (rec: ExceptionRec) => void
  /** 펼친 규칙이 바뀌면 알린다(캔버스 핀을 번호와 점으로 가르는 데 쓴다) */
  onOpenRule?: (id: string | undefined) => void
  pick?: PickProps
  /** 렌더 실측의 대비 기준 단계와 바꾸기 */
  level?: ContrastLevel
  onLevel?: (l: ContrastLevel) => void
  /** 렌더 실측(점수와 굽기 조건 밖). 아직 못 쟀으면 없음 */
  measure?: MeasureView | null
  measureFocus?: string | null
  onMeasureFocus?: (key: string | null) => void
  /** 점수가 어느 기준으로 나왔는지 알리는 줄. 예시 작업이면 example, 기본 스타일 기준이면 onRead 로 읽은 스타일을 다시 본다 */
  basis?: { example: boolean; show: boolean; cardUp: boolean; ready: boolean; onRead: () => void }
}

export const measureText = (i: AuditItem, width: number) => {
  if (i.kind === 'contrast') return t('pn.m.contrast', { ratio: (i.ratio ?? 0).toFixed(2), need: i.need ?? 4.5 })
  if (i.kind === 'target') return t('pn.m.target', { w: i.size?.[0] ?? 0, h: i.size?.[1] ?? 0 })
  if (i.tag === 'html') return t('pn.m.overflowRoot', { px: Math.max(0, (i.size?.[0] ?? 0) - (i.size?.[1] ?? 0)) })
  return t('pn.m.overflow', { px: Math.max(0, i.rect[0] + i.rect[2] - width) })
}

function MeasureRows({ items, width, focusKey, onFocus }: { items: AuditItem[]; width: number; focusKey?: string | null; onFocus?: (key: string | null) => void }) {
  return (
    <ul>
      {items.map((i) => {
        const key = itemKey(i)
        return (
          <li key={key} className={`k-vrow ${focusKey === key ? 'is-focus' : ''}`} data-measure={key} onClick={() => onFocus?.(focusKey === key ? null : key)}>
            <span className="k-num is-measure" aria-hidden="true" />
            <span className="k-found" title={measureText(i, width)}>
              {measureText(i, width)}
            </span>
            <span className="k-tag">{i.tag}</span>
          </li>
        )
      })}
    </ul>
  )
}

function Cands({ f, open, pick }: { f: Finding; open: Finding[]; pick: PickProps }) {
  const { ctx, code, busy, onTry, onApply } = pick
  const cands = useMemo(() => candidatesOf(f, ctx), [f, ctx])
  // 접히거나 다른 위반으로 옮기면 미리보기를 원래대로
  useEffect(() => () => onTry(null), [f.n])
  if (!cands.length) return null
  const same = sameValueOf(open, f).length
  const found = !!spanOf(code, f)
  return (
    <div className="k-cands" onClick={(e) => e.stopPropagation()}>
      <b>{t('fx.cands')}</b>
      <ul>
        {cands.map((c) => (
          <li key={c.text} className="k-cand" data-cand={c.text}>
            <button type="button" className="k-cand-v" onMouseEnter={() => onTry(previewOf(code, f, c.text))} onMouseLeave={() => onTry(null)} onFocus={() => onTry(previewOf(code, f, c.text))} onBlur={() => onTry(null)}>
              {c.swatch && <i className="k-cand-sw" style={{ background: c.swatch }} aria-hidden="true" />}
              <span className="k-m">{c.label}</span>
            </button>
            <Button small disabled={!c.ok || !found || busy} aria-label={t('fx.useAria', { value: c.label })} onClick={() => onApply(f, c.text, false)}>
              {t('fx.use')}
            </Button>
            {same > 1 && (
              <Button small disabled={!c.ok || !found || busy} aria-label={t('fx.allAria', { n: same, value: c.label })} onClick={() => onApply(f, c.text, true)}>
                {t('fx.all', { n: same })}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {cands.some((c) => !c.ok) && <small>{t('fx.far')}</small>}
      {!found && <small>{t('fx.stale')}</small>}
      <small>{t('fx.hint')}</small>
    </div>
  )
}

function Check({ cur, focus, fix, onFix, onAsk, onFocus, onExcept, onUnexcept, onOpenRule, pick, level, onLevel, measure, measureFocus, onMeasureFocus, basis }: CheckProps) {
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
        {basis?.example && <p className="k-basis">{t('wk.exampleNote')}</p>}
        {basis?.show && !basis.example && (
          <div className="k-basis">
            <span>{t('wk.basisNote')}</span>
            {basis.cardUp ? (
              <small>{t('wk.basisCardUp')}</small>
            ) : (
              <Button small disabled={!basis.ready} title={basis.ready ? undefined : t('wk.basisWait')} onClick={basis.onRead}>
                {t('wk.basisBtn')}
              </Button>
            )}
          </div>
        )}
        <div className="k-sum">
          <span className={`k-score is-${scoreSev}`}>{cur.score}</span>
          <span className="k-of">/ 100</span>
          <dl>
            <div>
              <dt className="k-muted">{t('wk.mustFix')}</dt>
              <dd className="k-m">{errors}</dd>
            </div>
            <div>
              <dt className="k-muted">{t('wk.review')}</dt>
              <dd className="k-m">{warns}</dd>
            </div>
            <div>
              <dt className="k-muted">{t('wk.exceptions')}</dt>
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
            <b>{t('pn.zero')}</b>
            <span>{ro ? t('pn.roHint') : t('pn.canFire')}</span>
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
                      <p className="k-why">{ruleWhy(r)}</p>
                      <ul>
                        {items.map((v) => (
                          <li key={v.n} className={`k-vrow ${focus === v.n ? 'is-focus' : ''}`} data-n={v.n} onClick={() => onFocus(v.n)}>
                            <span className={`k-num ${v.severity === 'error' ? 'is-err' : 'is-warn'}`}>{v.n}</span>
                            <span className="k-found" title={foundText(v.message) + t('frame.line', { n: v.line })}>
                              {foundText(v.message)}
                            </span>
                            {!ro && (
                              <button
                                type="button"
                                className="k-more"
                                aria-label={t('pn.exceptN', { n: v.n })}
                                title={t('pn.except')}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onExcept(v)
                                }}
                              >
                                {t('pn.exceptShort')}
                              </button>
                            )}
                            {!ro && pick && focus === v.n && <Cands f={v} open={open} pick={pick} />}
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
        {measure && (
          <section className="k-meas" aria-label={t('pn.measure')} data-testid="measure">
            <h3>
              {t('pn.measure')} <span className="k-m">{measure.items.length}</span>
              {level && onLevel && (
                <span className="k-lvl">
                  <Seg label={t('pn.level')} small value={level} onChange={onLevel} options={CONTRAST_LEVELS.map((x) => ({ value: x, label: x }))} />
                </span>
              )}
            </h3>
            <p>{t('pn.measureHint')}</p>
            {level && onLevel && <p>{t('pn.levelHint')}</p>}
            {measure.items.length === 0 ? <p>{t('pn.measureNone')}</p> : <MeasureRows items={measure.items} width={measure.width} focusKey={measureFocus} onFocus={onMeasureFocus} />}
            {measure.truncated && <p>{t('pn.m.truncated', { n: MAX_ELEMENTS })}</p>}
            {measure.skipped > 0 && <p>{t('pn.m.skipped', { n: measure.skipped })}</p>}
          </section>
        )}
        {measure && (
          <section className="k-meas" aria-label={t('pn.dark')} data-testid="dark-only">
            <h3>
              {t('pn.dark')} {measure?.darkOnly && <span className="k-m">{measure.darkOnly.length}</span>}
            </h3>
            {!measure?.darkOnly ? <p>{t('pn.darkHint')}</p> : measure.darkOnly.length === 0 ? <p>{t('pn.darkNone')}</p> : <MeasureRows items={measure.darkOnly} width={measure.width} focusKey={measureFocus} onFocus={onMeasureFocus} />}
          </section>
        )}
        {excepted.length > 0 && (
          <section className="k-ex" aria-label={t('pn.exList')}>
            <h3>{t('wk.exceptions')} {excepted.length}</h3>
            {excepted.map(({ finding: v, rec }) => (
              <div key={`${v.n}`} className="k-exrow">
                <div className="k-exline">
                  <span className={`k-num ${v.severity === 'error' ? 'is-err' : 'is-warn'}`}>{v.n}</span>
                  <span className="k-gtitle">{ruleTitleOf(v.ruleId)}</span>
                  {!ro && (
                    <Button variant="ghost" small aria-label={t('pn.unexceptN', { n: v.n })} onClick={() => onUnexcept(rec)}>
                      {t('pn.unexcept')}
                    </Button>
                  )}
                </div>
                <p className="k-why">{t('pn.reason', { why: rec.reason })}</p>
              </div>
            ))}
          </section>
        )}
      </div>
      {!ro && (
        <div className="k-rfoot">
          {onAsk && <Button onClick={onAsk}>{t('tk.askAgain')}</Button>}
          {fix.fixed > 0 ? (
            <>
              <span>
                <Dot sev={open.length ? 'err' : 'ok'} /> {t('pn.leftPre')} <span className="k-m">{open.length}</span>{t('pn.leftPost')}
              </span>
              <Button variant="primary" disabled={fix.busy} onClick={onFix}>
                {t('pn.autofix', { n: fix.fixed })}
              </Button>
            </>
          ) : open.length > 0 ? (
            // 자동으로 고칠 게 없는데 남은 것이 있으면, 굽기까지 갈 다음 행동을 알려 준다
            <span className="k-rnext">{t('pn.nextSteps', { n: open.length })}</span>
          ) : (
            <span>{t('pn.noAutofix')}</span>
          )}
        </div>
      )}
    </>
  )
}

const STAGES: { phase: Phase; label: string }[] = [
  { phase: 'sending', get label() { return t('pn.sending') } },
  { phase: 'receiving', get label() { return t('pn.receiving') } },
  { phase: 'checking', get label() { return t('wk.checking') } },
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
    {has ? t('pn.keyOk') : t('hm.keyNo')}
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
            {t('pn.addKey')}
          </Button>
        )}
        {st.s === 'run' && <Progress phase={st.phase} />}
        {made && (
          <div className="k-result">
            <span>
              <b>{made.score}</b>{t('hm.pts')}
            </span>
            <span className="k-muted">
              {t('pn.remain', { n: openFindings(made).length })}
              {made.meta ? ` · ${t('wk.sec', { n: (made.meta.ms / 1000).toFixed(1) })}` : ''}
            </span>
          </div>
        )}
        {st.s === 'fail' && (
          <div className="k-fail" role="alert">
            <span>{errorLine(st.kind)}</span>
            {st.kind === 'bad-key' && (
              <Button small onClick={onKeys}>
                {t('pn.checkKey')}
              </Button>
            )}
            <Button small disabled={ro || L.running} onClick={() => L.run([p])}>
              {t('pn.retry')}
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
        <p className="k-note">{t('pn.noKeyNote')}</p>
      </div>
    )
    return (
      <>
        {none('Claude', 'anthropic')}
        {none('GPT', 'openai')}
        <Button variant="primary" block icon="key" onClick={onKeys}>
          {t('pn.addKey')}
        </Button>
        <p className="k-note">{t('pn.noKeyOk')}</p>
        <label className="k-label">
          <span>{t('pn.request')}</span>
          <div className="k-input is-off">{t('pn.requestText')}</div>
        </label>
      </>
    )
  }
  const both = L.have.length === 2
  const label = both ? t('pn.runBoth') : t('pn.runOne', { name: L.have[0] ? LANE_OF[L.have[0]] : '' })
  const none = L.openCount === 0
  return (
    <>
      {PROVIDERS.map(lane)}
      <label className="k-label">
        <span>{t('pn.request')}</span>
        <div className="k-input is-off">{t('pn.requestText')}</div>
      </label>
      <label className="k-label">
        <span>{t('pn.extra')}</span>
        <textarea className="k-input" rows={2} placeholder={t('pn.optional')} value={L.extra} disabled={ro || L.running} onChange={(e) => L.setExtra(e.target.value)} />
      </label>
      {L.running ? (
        <Button block onClick={L.stop}>
          {t('pn.stop')}
        </Button>
      ) : (
        <Button variant="primary" block icon="spark" disabled={ro || none || !L.loaded} onClick={() => L.run(L.have)}>
          {label}
        </Button>
      )}
      {ro && <p className="k-note">{t('pn.roHint')}</p>}
      {!ro && none && <p className="k-note">{t('pn.noneLeft')}</p>}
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
          <span className="k-muted">{t('pn.editingNow')}</span>
        ) : canDiff ? (
          <Seg
            label={t('pn.codeView')}
            small
            value={diff ? 'diff' : 'code'}
            onChange={(v) => setDiff(v === 'diff')}
            options={[
              { value: 'code', label: t('hm.code') },
              { value: 'diff', label: t('pn.vsOriginal') },
            ]}
          />
        ) : (
          <span className="k-muted">{cur.source === 'original' ? t('pn.original') : t('pn.thisVersion')}</span>
        )}
        <span className="k-grow" />
        {!editing && !locked && (
          <Button small onClick={() => setDraft(cur.code)}>
            {t('pn.edit')}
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
          {copied ? t('pn.copied') : t('pn.copy')}
        </Button>
      </div>
      {editing && (
        <>
          <textarea className="k-edit" aria-label={t('pn.codeEdit')} spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <p className="k-note">{t('pn.editNote')}</p>
          <div className="k-modal-actions">
            <Button disabled={saving} onClick={() => setDraft(null)}>
              {t('c.cancel')}
            </Button>
            <Button variant="primary" disabled={saving || draft === cur.code || !draft.trim()} onClick={onSave}>
              {t('pn.toNew')}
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
      {locked && <p className="k-note">{t('pn.roHint')}</p>}
    </>
  )
}

interface RightProps extends CheckProps {
  /** 일 맡기기로 만든 작업이면 점검 탭 위에 붙는 일의 상태 */
  note?: ReactNode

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
  styleTab: StyleTabProps
  /** 주소로 가져온 작업이면 비교 탭의 내용. 없으면 탭도 없다 */
  compare?: ReactNode
}

const TABS: { value: Tab; label: string; icon: IconName }[] = [
  { value: 'compare', get label() { return t('cmp.tab') }, icon: 'layers' },
  { value: 'check', get label() { return t('pn.tabCheck') }, icon: 'checks' },
  { value: 'style', get label() { return t('sy.tab') }, icon: 'sliders' },
  { value: 'ai', label: 'AI', icon: 'spark' },
  { value: 'code', get label() { return t('hm.code') }, icon: 'code' },
]

export function Right({ tab, setTab, original, draft, setDraft, saving, onSave, versions, lanes, onKeys, styleTab, note, compare, ...c }: RightProps) {
  const n = openFindings(c.cur).length
  const tabs = TABS.filter((x) => x.value !== 'compare' || compare)
  const now = tabs.find((x) => x.value === tab) ?? tabs[0]
  return (
    <Panel
      title={now.label}
      icon={now.icon}
      count={tab === 'check' ? n : undefined}
      className="k-right"
      right={
        <div className="k-seg" role="tablist" aria-label={t('pn.rightPanel')}>
          {tabs.map((x) => (
            <button key={x.value} type="button" role="tab" aria-selected={tab === x.value} className={tab === x.value ? 'is-on' : ''} onClick={() => setTab(x.value)}>
              <Icon name={x.icon} />
              {x.label}
            </button>
          ))}
        </div>
      }
    >
      {tab === 'compare' && compare}
      {tab === 'check' && note && <div className="k-tk-side">{note}</div>}
      {tab === 'check' && <Check {...c} />}
      {tab === 'style' && <StyleTab {...styleTab} />}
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
