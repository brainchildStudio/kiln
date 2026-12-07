// 비교 탭: 주소로 가져온 사이트가 내 스타일 기준과 얼마나 맞는지. 위는 점수 고리와 칸별 비율, 아래는 값 줄과 화면 점검.
// 미리보기는 캔버스의 것을 그대로 쓰고, 여기는 값과 핀 연결만 맡는다. 계산은 profile/compare.ts.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { looksClientRendered } from '../../api/_lib/spa.ts'
import { t } from '../i18n'
import { CATS, compareStyle, diffCompare, fixesOf, pct, type CatKey, type Compare, type ColorRow, type NumRow } from '../profile/compare'
import { tokenLabel } from '../profile/tokenName'
import { READ_KEYS, readStyle, type StyleSamples } from '../profile/read'
import type { StyleDials, StyleOverrides } from '../profile/style'
import type { AuditItem, AuditReport } from '../preview/measure'
import { itemKey } from './measureView'
import { measureText } from './Panels'
import { Button } from './kit'
import './cmp.css'

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}
const UNIT: Record<string, string> = { hue: '°', radius: 'px', scale: '%', unit: 'px' }
const LABEL = { hue: 'sy.hue', radius: 'sy.radius', scale: 'sy.scale', unit: 'sy.unit' } as const

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}

const sevOf = (v: number) => (v >= 85 ? 'ok' : v >= 60 ? 'warn' : 'err')

function Ring({ value }: { value: number }) {
  const R = 40
  const C = 2 * Math.PI * R
  return (
    <div className={`k-cmp-ring is-${sevOf(value)}`} role="img" aria-label={`${value}%`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={R} className="k-cmp-track" />
        <circle cx="50" cy="50" r={R} className="k-cmp-arc" strokeDasharray={`${(C * value) / 100} ${C}`} transform="rotate(-90 50 50)" />
      </svg>
      <b className="k-m">
        {value}
        <small>%</small>
      </b>
    </div>
  )
}

const Sign = ({ ok }: { ok: boolean }) => (
  <span className={`k-cmp-sign ${ok ? 'is-ok' : 'is-off'}`}>
    <span aria-hidden="true">{ok ? '=' : '≠'}</span>
    <span className="k-sr">{ok ? t('cmp.same') : t('cmp.differs')}</span>
  </span>
)
const Sw = ({ hex }: { hex: string }) => <i className="k-cmp-sw" style={{ background: hex }} aria-hidden="true" />
const Share = ({ v }: { v: number }) => (
  <span className="k-cmp-share k-m">
    <i style={{ width: `${Math.max(4, Math.round(v * 100))}%` }} aria-hidden="true" />
    {Math.round(v * 100)}%
  </span>
)

function Section({ id, title, note, ok, off, few, children }: { id: CatKey; title: string; note: string; ok: number; off: number; few?: string; children: ReactNode }) {
  return (
    <section className="k-cmp-sec" data-cat={id} aria-label={title}>
      <header>
        <h3>{title}</h3>
        <span className="k-cmp-chips">
          {few && (
            <span className="k-cmp-chip is-few" title={few}>
              {t('cmp.few')}
            </span>
          )}
          <span className="k-cmp-chip is-ok">{t('cmp.ok', { n: ok })}</span>
          <span className="k-cmp-chip is-warn">{t('cmp.off', { n: off })}</span>
        </span>
        <span className="k-cmp-note">{note}</span>
      </header>
      <ul>{children}</ul>
    </section>
  )
}

const fewOf = (c: { enough: boolean; count: number; min: number }) => (c.enough ? undefined : t('cmp.fewTip', { n: c.count, m: c.min }))

const numText = (v: number, pill: string) => (v >= 999 ? pill : `${v}px`)

function NumRows({ rows, kind }: { rows: NumRow[]; kind: 'step' | 'grid' }) {
  const pill = t('cmp.pill')
  return (
    <>
      {rows.map((r) => (
        <li key={r.value} className={r.match ? '' : 'is-off'} data-match={r.match ? '1' : '0'}>
          <span className="k-cmp-mine">
            <b className="k-m">{r.match ? numText(r.value, pill) : `→ ${numText(r.snap, pill)}`}</b>
            <small>{r.match ? (kind === 'step' ? t('cmp.stepIn') : t('cmp.gridIn')) : kind === 'step' ? t('cmp.stepNear') : t('cmp.gridNear')}</small>
          </span>
          <Sign ok={r.match} />
          <span className="k-cmp-site">
            <b className="k-m">{numText(r.value, pill)}</b>
            <Share v={r.share} />
          </span>
        </li>
      ))}
    </>
  )
}

function ColorRows({ rows }: { rows: ColorRow[] }) {
  return (
    <>
      {rows.map((r) => (
        <li key={r.hex} className={r.match ? '' : 'is-off'} data-match={r.match ? '1' : '0'}>
          <span className="k-cmp-mine">
            <Sw hex={r.tokenHex} />
            <span className="k-cmp-txt">
              <b title={r.token}>{tokenLabel(r.token)}</b>
              <small className="k-m">
                {r.match ? '' : '→ '}
                {r.tokenHex}
                {r.theme === 'dark' ? ` ${t('cmp.dark')}` : ''}
              </small>
            </span>
          </span>
          <Sign ok={r.match} />
          <span className="k-cmp-site">
            <Sw hex={r.hex} />
            <b className="k-m">{r.hex}</b>
            <Share v={r.share} />
          </span>
        </li>
      ))}
    </>
  )
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const deltaClass = (d: number | null) => (d === null || d === 0 ? '' : d > 0 ? 'is-up' : 'is-down')
const valText = (v: string | number) => (typeof v === 'number' ? (v >= 999 ? t('cmp.pill') : `${v}px`) : v)

/** 지난번(또는 기준선)과 지금 측정의 차이: 칸별 일치율 변화와 새로 생기거나 사라진 다른 값 */
function Drift({ kind, diff }: { kind: 'prev' | 'base'; diff: ReturnType<typeof diffCompare> }) {
  const sc = diff.score
  return (
    <section className="k-cmp-sec k-cmp-diff" data-cat="diff" aria-label={t(kind === 'base' ? 'cmp.diff.base' : 'cmp.diff.prev')}>
      <header>
        <h3>{t(kind === 'base' ? 'cmp.diff.base' : 'cmp.diff.prev')}</h3>
        <span className="k-cmp-note">
          {t('cmp.diff.score', { a: sc.prev === null ? t('cmp.diff.noScore') : `${sc.prev}%`, b: sc.cur === null ? t('cmp.diff.noScore') : `${sc.cur}%` })}
          {sc.delta !== null && sc.delta !== 0 && <b className={`k-cmp-delta k-m ${deltaClass(sc.delta)}`}> {t('cmp.diff.pts', { d: signed(sc.delta) })}</b>}
        </span>
      </header>
      {!diff.changed ? (
        <p className="k-cmp-empty">{t('cmp.diff.same')}</p>
      ) : (
        <ul>
          {CATS.map((k) => {
            const c = diff.cats[k]
            if (c.delta === null && !c.added.length && !c.removed.length) return null
            return (
              <li key={k} data-cat={k}>
                <span className="k-cmp-dk">{t(`cmp.cat.${k}` as 'cmp.cat.color')}</span>
                <span className="k-cmp-dv k-m">
                  {c.prev === null ? '-' : `${c.prev}%`} → {c.cur === null ? '-' : `${c.cur}%`}
                  {c.delta !== null && c.delta !== 0 && <b className={`k-cmp-delta ${deltaClass(c.delta)}`}> {t('cmp.diff.pts', { d: signed(c.delta) })}</b>}
                </span>
                <span className="k-cmp-dl">
                  {c.added.length > 0 && (
                    <span className="k-cmp-dg is-added" title={t('cmp.diff.added')}>
                      <small>{t('cmp.diff.added')}</small>
                      {c.added.map((v) => (
                        <em key={`a${v}`} className="k-m">
                          {typeof v === 'string' && <Sw hex={v} />}
                          {valText(v)}
                        </em>
                      ))}
                    </span>
                  )}
                  {c.removed.length > 0 && (
                    <span className="k-cmp-dg is-removed" title={t('cmp.diff.removed')}>
                      <small>{t('cmp.diff.removed')}</small>
                      {c.removed.map((v) => (
                        <em key={`r${v}`} className="k-m">
                          {typeof v === 'string' && <Sw hex={v} />}
                          {valText(v)}
                        </em>
                      ))}
                    </span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export interface CmpProps {
  url: string
  /** 저장된 스타일 기준 */
  dials: StyleDials
  accent: string
  /** 그려진 화면에서 모은 측정값. 아직 없으면 null */
  samples: StyleSamples | null
  /** 가져온 HTML. 자바스크립트로만 그리는 페이지인지 판정에 쓴다 */
  code?: string
  /** 지금 테마의 렌더 실측. 아직 없으면 undefined */
  audit: AuditReport | undefined
  focusKey: string | null
  onFocus: (key: string | null) => void
  adopting: boolean
  /** toStyle 이면 적용한 뒤 스타일 화면으로 간다(「이 사이트처럼 시작」) */
  onAdopt: (o: StyleOverrides, toStyle: boolean) => void
  /** 홈 「스타일 만들기」에서 막 만든 작업: 측정이 끝나면 시작 제안을 바로 띄운다 */
  autoStart?: boolean
  onStartDismiss?: () => void
  /** 차이를 견줄 이전 측정. 기준선으로 고정한 판이 있으면 그 판, 아니면 직전에 받아 온 판. 없으면 null */
  ref0?: { kind: 'prev' | 'base'; samples: StyleSamples } | null
  /** 지금 판이 기준선인지, 고정할 수 있는지(측정이 있음) */
  pinned?: boolean
  onPin?: () => void
  onUnpin?: () => void
  rechecking: boolean
  onRecheck: () => void
  /** 다시 확인의 결과 안내 */
  note: string
}

export function Cmp({ url, dials, accent, samples, code, audit, focusKey, onFocus, adopting, onAdopt, autoStart, onStartDismiss, ref0, pinned, onPin, onUnpin, rechecking, onRecheck, note }: CmpProps) {
  const cmp: Compare | null = useMemo(() => (samples ? compareStyle(samples, dials, accent) : null), [samples, dials, accent])
  const [confirm, setConfirm] = useState<false | 'adopt' | 'start'>(false)
  const read = useMemo(() => (samples ? readStyle(samples) : null), [samples])
  const changes = READ_KEYS.filter((k) => read?.overrides[k] !== undefined && read.overrides[k] !== dials[k])
  const diff = useMemo(() => (cmp && ref0 ? diffCompare(compareStyle(ref0.samples, dials, accent), cmp) : null), [cmp, ref0, dials, accent])
  const autoed = useRef(false)
  useEffect(() => {
    if (autoStart && read && changes.length > 0 && !autoed.current) {
      autoed.current = true
      setConfirm('start')
    }
  })
  const fewCat = !!cmp && CATS.some((k) => cmp[k].ratio !== null && !cmp[k].enough)
  const items = audit?.items ?? []
  const host = hostOf(url)
  const total = cmp ? cmp.ok + cmp.off : 0
  const spa = useMemo(() => (code ? looksClientRendered(code) : false), [code])

  const doExport = () => {
    if (!cmp) return
    const f = fixesOf(cmp, dials, accent, host)
    download(`${host}-fixes.json`, f.json, 'application/json')
    window.setTimeout(() => download(`${host}-fixes.css`, f.css, 'text/css'), 200)
  }
  const kindLabel = (i: AuditItem) => t(`cmp.a.${i.kind}` as 'cmp.a.contrast')

  const tile = (k: CatKey) => {
    const v = cmp ? pct(cmp[k].ratio) : null
    const few = !!cmp && v !== null && !cmp[k].enough
    return (
      <li key={k} data-cat={k} data-few={few ? '1' : undefined} className={v === null ? '' : few ? 'is-few' : `is-${sevOf(v)}`} title={few ? t('cmp.fewTip', { n: cmp[k].count, m: cmp[k].min }) : undefined}>
        <span>{t(`cmp.cat.${k}` as 'cmp.cat.color')}</span>
        <b className="k-m">{v === null ? '-' : few ? t('cmp.few') : `${v}%`}</b>
      </li>
    )
  }

  return (
    <div className="k-rbody k-cmp" aria-label={t('cmp.title')}>
      <div className="k-cmp-top">
        {cmp && cmp.score !== null ? <Ring value={cmp.score} /> : <div className="k-cmp-ring is-wait" aria-hidden="true" />}
        <div className="k-cmp-head">
          <h3>{!samples ? t('cmp.measuring') : cmp && cmp.score !== null ? t('cmp.head', { n: cmp.score }) : cmp?.sparse ? t('cmp.headFew') : t('cmp.headNone')}</h3>
          {cmp && cmp.score !== null && (
            <p>
              {t('cmp.sum', { n: total, m: cmp.ok })}
              {audit ? `. ${t('cmp.issues', { n: items.length })}` : ''}
            </p>
          )}
          {spa && (
            <p className="k-cmp-spa" role="note">
              {t('cmp.spa')}
            </p>
          )}
          <small>{host === 'figma.com' || host.endsWith('.figma.com') ? t('cmp.fromFigma') : t('cmp.from', { host })}</small>
        </div>
      </div>
      <ul className="k-cmp-tiles" aria-label={t('cmp.tiles')}>
        {CATS.map(tile)}
      </ul>
      <div className="k-cmp-actions">
        <Button variant="primary" icon="download" disabled={!cmp || cmp.off === 0} title={cmp && cmp.off === 0 ? t('cmp.exportNone') : undefined} onClick={doExport}>
          {t('cmp.export')}
        </Button>
        <Button icon="sliders" disabled={changes.length === 0 || adopting} title={changes.length === 0 ? t('cmp.adoptNone') : undefined} onClick={() => setConfirm('adopt')}>
          {t('cmp.adopt')}
        </Button>
        <Button icon="sliders" disabled={changes.length === 0 || adopting} title={changes.length === 0 ? t('cmp.adoptNone') : undefined} onClick={() => setConfirm('start')}>
          {t('cmp.startStyle')}
        </Button>
        {onPin && (pinned ? (
          <Button variant="ghost" icon="check" onClick={onUnpin}>
            {t('cmp.unpin')}
          </Button>
        ) : (
          <Button variant="ghost" icon="pin" disabled={!samples} onClick={onPin}>
            {t('cmp.pin')}
          </Button>
        ))}
        <Button variant="ghost" icon="search" disabled={rechecking} onClick={onRecheck}>
          {rechecking ? t('cmp.rechecking') : t('cmp.recheck')}
        </Button>
      </div>
      {note && (
        <p className="k-cmp-msg" role="status">
          {note}
        </p>
      )}

      {pinned && <p className="k-cmp-pinned">{t('cmp.pinned')}</p>}
      {diff && ref0 ? <Drift kind={ref0.kind} diff={diff} /> : onPin && samples && <p className="k-cmp-empty k-cmp-diffwait">{t('cmp.diff.wait')}</p>}

      {cmp && (
        <>
          <div className="k-cmp-cols" aria-hidden="true">
            <span>{t('cmp.rowsHead')}</span>
            <span />
            <span>{t('cmp.site')}</span>
          </div>
          {cmp.color.rows.length > 0 && (
            <Section id="color" title={t('cmp.cat.color')} note={cmp.color.ratio === 1 ? t('cmp.colorAllIn') : t('cmp.colorNote', { n: 100 - (pct(cmp.color.ratio) ?? 0) })} ok={cmp.color.ok} off={cmp.color.off} few={fewOf(cmp.color)}>
              <ColorRows rows={cmp.color.rows} />
            </Section>
          )}
          {cmp.radius.rows.length > 0 && (
            <Section id="radius" title={t('cmp.cat.radius')} note={t('cmp.radiusNote', { r: dials.radius, steps: cmp.steps.radius.filter((s) => s < 999).join(' ') })} ok={cmp.radius.ok} off={cmp.radius.off} few={fewOf(cmp.radius)}>
              <NumRows rows={cmp.radius.rows} kind="step" />
            </Section>
          )}
          {cmp.font.rows.length > 0 && (
            <Section id="font" title={t('cmp.cat.font')} note={t('cmp.fontNote', { steps: cmp.steps.font.join(' ') })} ok={cmp.font.ok} off={cmp.font.off} few={fewOf(cmp.font)}>
              <NumRows rows={cmp.font.rows} kind="step" />
            </Section>
          )}
          {cmp.space.rows.length > 0 && (
            <Section id="space" title={t('cmp.cat.space')} note={t('cmp.spaceNote', { u: dials.unit })} ok={cmp.space.ok} off={cmp.space.off} few={fewOf(cmp.space)}>
              <NumRows rows={cmp.space.rows} kind="grid" />
            </Section>
          )}
        </>
      )}

      <section className="k-cmp-sec k-cmp-audit" data-cat="audit" aria-label={t('pn.tabCheck')}>
        <header>
          <h3>{t('pn.tabCheck')}</h3>
          <span className="k-cmp-note">{t('cmp.auditSub')}</span>
        </header>
        {!audit ? (
          <p className="k-cmp-empty">{t('cmp.auditWait')}</p>
        ) : items.length === 0 ? (
          <p className="k-cmp-empty">{t('cmp.auditNone')}</p>
        ) : (
          <ul>
            {items.map((i, n) => {
              const key = itemKey(i)
              return (
                <li key={key} className={focusKey === key ? 'is-focus' : ''}>
                  <button type="button" aria-pressed={focusKey === key} aria-label={`${t('cmp.jump', { n: n + 1 })}: ${kindLabel(i)}`} onClick={() => onFocus(focusKey === key ? null : key)}>
                    <span className={`k-num ${i.kind === 'target' ? 'is-warn' : ''}`}>{n + 1}</span>
                    <b>{kindLabel(i)}</b>
                    <span className="k-cmp-detail">{measureText(i, audit.width)}</span>
                    <span className="k-cmp-tag">{i.tag}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {confirm && read && (
        <div className="k-scrim">
          <div className="k-modal" role="dialog" aria-modal="true" aria-label={t(confirm === 'start' ? 'cmp.startTitle' : 'cmp.adoptTitle')}>
            <h2>{t(confirm === 'start' ? 'cmp.startTitle' : 'cmp.adoptTitle')}</h2>
            <p className="k-note">{t(confirm === 'start' ? 'cmp.startBody' : 'cmp.adoptBody')}</p>
            {fewCat && <p className="k-note" role="note">{t('cmp.adoptFew')}</p>}
            <ul className="k-cmp-changes">
              {changes.map((k) => (
                <li key={k}>
                  <span>{t(LABEL[k])}</span>
                  <b className="k-m">
                    {dials[k]}
                    {UNIT[k]} → {read.overrides[k]}
                    {UNIT[k]}
                  </b>
                </li>
              ))}
            </ul>
            <div className="k-modal-actions">
              <Button onClick={() => (setConfirm(false), confirm === 'start' && onStartDismiss?.())}>{t('c.cancel')}</Button>
              <Button
                variant="primary"
                disabled={adopting}
                onClick={() => {
                  onAdopt(read.overrides, confirm === 'start')
                  setConfirm(false)
                }}
              >
                {adopting ? t('cmp.adoptBusy') : t('cmp.adoptGo')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
