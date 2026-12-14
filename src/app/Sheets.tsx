// WK 위에 뜨는 시트 셋: SH-EX 예외 사유, SH-FIRE 굽기, 판 삭제 확인. 모양은 시안 D 의 k-modal(kit.css)
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { t } from '../i18n'
import { foundText, ruleTitle } from './words'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Finding } from '../lint/analyze'
import type { Version } from '../store/db'
import { exceptedFindings, openFindings } from '../store/exceptions'
import { sourceName, ZIP_NAME } from '../fire/bundle'
import { Button } from './kit'

const titleOf = (id: string) => {
  const r = RULES.find((x) => x.id === id)
  return r ? ruleTitle(r) : id
}

// recent: 이 작업에서 쓴 직전 사유(최근 순). 첫 칸은 미리 채워 두어 같은 사유면 Enter 한 번으로 끝난다
// others: 이 규칙 밖에 남은 위반을 규칙별로 센 것. 「남은 규칙도」 를 켜면 이 전부가 같은 사유로 예외가 된다(기본 꺼짐, 목록과 건수가 먼저 보인다)
interface ExceptionSheetProps {
  target: Finding
  sameRule: number
  others?: { ruleId: string; n: number }[]
  recent?: string[]
  onClose: () => void
  onSubmit: (reason: string, wholeRule: boolean, allRules: boolean) => void
}

export function ExceptionSheet({ target, sameRule, others = [], recent: recentAll = [], onClose, onSubmit }: ExceptionSheetProps) {
  const recent = recentAll.slice(0, 3)
  const [reason, setReason] = useState(recent[0] ?? '')
  const [whole, setWhole] = useState(true)
  const [all, setAll] = useState(false)
  const otherN = others.reduce((a, o) => a + o.n, 0)
  // 남은 규칙까지 켜면 같은 규칙도 당연히 함께라서 앞 칸은 켜진 채 잠긴다
  const total = all ? sameRule + otherN : whole ? sameRule : 1
  const input = useRef<HTMLInputElement>(null)
  // 미리 채운 사유는 선택해 두어, 새로 적으면 바로 바뀐다
  useEffect(() => input.current?.select(), [])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (reason.trim()) onSubmit(reason, whole || all, all)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onClose()
  }
  const pick = (r: string) => {
    setReason(r)
    input.current?.focus()
  }
  return (
    <div className="k-scrim">
      <form className="k-modal" role="dialog" aria-modal="true" aria-label={t('sh.exTitle')} onSubmit={submit} onKeyDown={onKeyDown}>
        <h2>{t('sh.exTitle')}</h2>
        <div className="k-modal-target">
          <span className={`k-num ${target.severity === 'error' ? 'is-err' : 'is-warn'}`}>{target.n}</span>
          <span>{titleOf(target.ruleId)}</span>
          <span className="k-muted">{t('sh.line', { n: target.line })}</span>
        </div>
        <p className="k-note">{foundText(target.message)}</p>
        <label className="k-label">
          <span>{t('sh.reason')}</span>
          <input ref={input} className="k-input" aria-label={t('sh.reason')} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('sh.reasonPh')} />
        </label>
        {recent.length > 0 && (
          <div className="k-reasons" role="group" aria-label={t('sh.recent')}>
            <span className="k-muted">{t('sh.recent')}</span>
            {recent.map((r) => (
              <button key={r} type="button" className={`k-chip k-reason ${r === reason.trim() ? 'is-solid' : ''}`} aria-pressed={r === reason.trim()} title={r} onClick={() => pick(r)}>
                {r}
              </button>
            ))}
          </div>
        )}
        {sameRule > 1 && (
          <label className={`k-check ${whole || all ? 'is-on' : ''}`}>
            <input type="checkbox" className="k-sr" checked={whole || all} disabled={all} onChange={(e) => setWhole(e.target.checked)} />
            <i />
            {t('sh.sameRule', { n: sameRule })}
          </label>
        )}
        {others.length > 0 && (
          <>
            <label className={`k-check ${all ? 'is-on' : ''}`}>
              <input type="checkbox" className="k-sr" checked={all} onChange={(e) => setAll(e.target.checked)} />
              <i />
              {t('sh.allRules', { r: others.length, n: otherN })}
            </label>
            {all && (
              <p className="k-note k-allnote" role="status">
                {t('sh.allList', { list: others.map((o) => t('sh.allItem', { rule: titleOf(o.ruleId), n: o.n })).join(', ') })}
              </p>
            )}
          </>
        )}
        <div className="k-modal-actions">
          <Button onClick={onClose}>
            {t('c.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={!reason.trim()}>
            {all ? t('sh.exceptTotal', { n: total }) : t('pn.except')}
          </Button>
        </div>
      </form>
    </div>
  )
}

export interface Parts {
  code: boolean
  tokens: boolean
  report: boolean
}

export function FireSheet({ workName, cur, busy, onClose, onFire }: { workName: string; cur: Version; busy: boolean; onClose: () => void; onFire: (parts: Parts) => void }) {
  const [parts, setParts] = useState<Parts>({ code: true, tokens: true, report: true })
  const excepted = exceptedFindings(cur)
  const items: [keyof Parts, string][] = [
    ['code', cur.lang === 'react' ? t('sh.codeTsx') : t('sh.codeHtml')],
    ['tokens', t('sh.tokens')],
    ['report', t('sh.report')],
  ]
  return (
    <div className="k-scrim">
      <div className="k-modal" role="dialog" aria-modal="true" aria-label={t('hm.step3')}>
        <h2>{t('hm.step3')}</h2>
        <dl className="k-facts">
          <div>
            <dt>{t('wk.versions')}</dt>
            <dd>{sourceName(cur.source)}</dd>
          </div>
          <div>
            <dt>{t('wk.score')}</dt>
            <dd className="k-m">{cur.score}</dd>
          </div>
          <div>
            <dt>{t('wk.issues')}</dt>
            <dd className="k-m">{openFindings(cur).length}</dd>
          </div>
          <div>
            <dt>{t('wk.exceptions')}</dt>
            <dd className="k-m">{excepted.length}</dd>
          </div>
        </dl>
        {excepted.map(({ finding: v, rec }) => (
          <p key={v.n} className="k-exrow-sheet">
            {v.n} {titleOf(v.ruleId)} · {t('pn.reason', { why: rec.reason })}
          </p>
        ))}
        <ul className="k-bundle">
          {items.map(([k, label]) => (
            <li key={k}>
              <label className={`k-check ${parts[k] ? 'is-on' : ''}`}>
                <input type="checkbox" className="k-sr" checked={parts[k]} onChange={(e) => setParts({ ...parts, [k]: e.target.checked })} />
                <i />
                {label}
              </label>
            </li>
          ))}
        </ul>
        {excepted.length > 0 && <p className="k-note">{t('sh.reportNote')}</p>}
        <p className="k-note">{t('sh.fireNote')}</p>
        <div className="k-modal-actions">
          <Button onClick={onClose}>
            {t('c.cancel')}
          </Button>
          <Button variant="primary" disabled={busy || !(parts.code || parts.tokens || parts.report)} onClick={() => onFire(parts)}>
            {t('sh.download')}
          </Button>
        </div>
        <p className="k-fname">{ZIP_NAME(workName)}</p>
      </div>
    </div>
  )
}

export function DeleteVersionSheet({ version, onClose, onDelete }: { version: Version; onClose: () => void; onDelete: () => void }) {
  return (
    <div className="k-scrim">
      <div className="k-modal" role="alertdialog" aria-modal="true" aria-label={t('wk.vDel')}>
        <h2>{t('wk.vDel')}</h2>
        <p>
          <b>{sourceName(version.source)}</b> {t('sh.delBody', { n: version.score })}
          <br />
          {t('st.clearGone')}
        </p>
        <div className="k-modal-actions">
          <Button onClick={onClose}>
            {t('c.cancel')}
          </Button>
          <Button variant="danger" onClick={onDelete}>
            {t('c.delete')}
          </Button>
        </div>
      </div>
    </div>
  )
}
