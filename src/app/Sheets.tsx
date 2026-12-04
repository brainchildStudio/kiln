// WK 위에 뜨는 시트 셋: SH-EX 예외 사유, SH-FIRE 굽기, 판 삭제 확인. 모양은 와이어(wk.css)의 wk-sheet 그대로
import { useState, type FormEvent } from 'react'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Finding } from '../lint/analyze'
import type { Version } from '../store/db'
import { exceptedFindings, openFindings } from '../store/exceptions'
import { SOURCE_NAME, ZIP_NAME } from '../fire/bundle'

const titleOf = (id: string) => RULES.find((r) => r.id === id)?.title ?? id

export function ExceptionSheet({ target, sameRule, onClose, onSubmit }: { target: Finding; sameRule: number; onClose: () => void; onSubmit: (reason: string, wholeRule: boolean) => void }) {
  const [reason, setReason] = useState('')
  const [whole, setWhole] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (reason.trim()) onSubmit(reason, whole)
  }
  return (
    <div className="wk-scrim">
      <form className="wk-sheet" role="dialog" aria-modal="true" aria-label="예외 사유" onSubmit={submit}>
        <h2>예외 사유</h2>
        <div className="wk-sheet-target">
          <span className={`wk-num ${target.severity === 'error' ? 'is-err' : 'is-warn'} tab`}>{target.n}</span>
          <span>{titleOf(target.ruleId)}</span>
          <span className="wk-muted">{target.line}행</span>
        </div>
        <p className="wk-why app-flush">{target.message}</p>
        <label className="wk-field">
          <span>사유</span>
          <input className="wk-input app-input" aria-label="사유" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="왜 그대로 두는지 한 줄" />
        </label>
        {sameRule > 1 && (
          <label className={`wk-check ${whole ? 'is-on' : ''}`}>
            <input type="checkbox" className="app-sr" checked={whole} onChange={(e) => setWhole(e.target.checked)} />
            <i />
            같은 규칙 전부 적용({sameRule}개)
          </label>
        )}
        <div className="wk-sheet-actions">
          <button type="button" className="wk-btn" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="wk-btn is-primary" disabled={!reason.trim()}>
            예외로 두기
          </button>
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
    ['code', cur.lang === 'react' ? '코드 파일(.tsx)' : '코드 파일(.html)'],
    ['tokens', '토큰 CSS'],
    ['report', '점수 보고서(md)'],
  ]
  return (
    <div className="wk-scrim">
      <div className="wk-sheet" role="dialog" aria-modal="true" aria-label="굽기">
        <h2>굽기</h2>
        <dl className="wk-facts">
          <div>
            <dt>판</dt>
            <dd>{SOURCE_NAME[cur.source]}</dd>
          </div>
          <div>
            <dt>점수</dt>
            <dd className="tab">{cur.score}</dd>
          </div>
          <div>
            <dt>위반</dt>
            <dd className="tab">{openFindings(cur).length}</dd>
          </div>
          <div>
            <dt>예외</dt>
            <dd className="tab">{excepted.length}</dd>
          </div>
        </dl>
        {excepted.map(({ finding: v, rec }) => (
          <p key={v.n} className="wk-exrow wk-why">
            {v.n} {titleOf(v.ruleId)} · 사유 {rec.reason}
          </p>
        ))}
        <ul className="wk-bundle">
          {items.map(([k, label]) => (
            <li key={k}>
              <label className={`wk-check ${parts[k] ? 'is-on' : ''}`}>
                <input type="checkbox" className="app-sr" checked={parts[k]} onChange={(e) => setParts({ ...parts, [k]: e.target.checked })} />
                <i />
                {label}
              </label>
            </li>
          ))}
        </ul>
        {excepted.length > 0 && <p className="wk-note">예외가 있으면 사유 목록이 보고서에 들어가요</p>}
        <p className="wk-note">내려받으면 구운 판이 생기고, 구운 판은 고칠 수 없어요</p>
        <div className="wk-sheet-actions">
          <button type="button" className="wk-btn" onClick={onClose}>
            취소
          </button>
          <button type="button" className="wk-btn is-primary" disabled={busy || !(parts.code || parts.tokens || parts.report)} onClick={() => onFire(parts)}>
            내려받기(zip)
          </button>
        </div>
        <p className="wk-muted wk-fname">{ZIP_NAME(workName)}</p>
      </div>
    </div>
  )
}

export function DeleteVersionSheet({ version, onClose, onDelete }: { version: Version; onClose: () => void; onDelete: () => void }) {
  return (
    <div className="wk-scrim">
      <div className="wk-sheet" role="alertdialog" aria-modal="true" aria-label="판 삭제">
        <h2>판 삭제</h2>
        <p>
          <b>{SOURCE_NAME[version.source]}</b> 판({version.score}점)을 삭제해요.
          <br />
          이 기기에서 지워지고 되살릴 수 없어요.
        </p>
        <div className="wk-sheet-actions">
          <button type="button" className="wk-btn" onClick={onClose}>
            취소
          </button>
          <button type="button" className="wk-btn is-primary app-danger" onClick={onDelete}>
            삭제
          </button>
        </div>
      </div>
    </div>
  )
}
