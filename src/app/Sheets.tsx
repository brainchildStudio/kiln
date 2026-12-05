// WK 위에 뜨는 시트 셋: SH-EX 예외 사유, SH-FIRE 굽기, 판 삭제 확인. 모양은 시안 D 의 k-modal(kit.css)
import { useState, type FormEvent } from 'react'
import { foundText, ruleTitle } from './words'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Finding } from '../lint/analyze'
import type { Version } from '../store/db'
import { exceptedFindings, openFindings } from '../store/exceptions'
import { SOURCE_NAME, ZIP_NAME } from '../fire/bundle'
import { Button } from './kit'

const titleOf = (id: string) => {
  const r = RULES.find((x) => x.id === id)
  return r ? ruleTitle(r) : id
}

export function ExceptionSheet({ target, sameRule, onClose, onSubmit }: { target: Finding; sameRule: number; onClose: () => void; onSubmit: (reason: string, wholeRule: boolean) => void }) {
  const [reason, setReason] = useState('')
  const [whole, setWhole] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (reason.trim()) onSubmit(reason, whole)
  }
  return (
    <div className="k-scrim">
      <form className="k-modal" role="dialog" aria-modal="true" aria-label="예외 사유" onSubmit={submit}>
        <h2>예외 사유</h2>
        <div className="k-modal-target">
          <span className={`k-num ${target.severity === 'error' ? 'is-err' : 'is-warn'}`}>{target.n}</span>
          <span>{titleOf(target.ruleId)}</span>
          <span className="k-muted">{target.line}행</span>
        </div>
        <p className="k-note">{foundText(target.message)}</p>
        <label className="k-label">
          <span>사유</span>
          <input className="k-input" aria-label="사유" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="왜 그대로 두는지 한 줄" />
        </label>
        {sameRule > 1 && (
          <label className={`k-check ${whole ? 'is-on' : ''}`}>
            <input type="checkbox" className="k-sr" checked={whole} onChange={(e) => setWhole(e.target.checked)} />
            <i />
            같은 지킬 것 전부 적용({sameRule}개)
          </label>
        )}
        <div className="k-modal-actions">
          <Button onClick={onClose}>
            취소
          </Button>
          <Button type="submit" variant="primary" disabled={!reason.trim()}>
            예외로 두기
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
    ['code', cur.lang === 'react' ? '코드 파일(.tsx)' : '코드 파일(.html)'],
    ['tokens', '스타일 기준 파일(CSS)'],
    ['report', '점수 보고서(md)'],
  ]
  return (
    <div className="k-scrim">
      <div className="k-modal" role="dialog" aria-modal="true" aria-label="굽기">
        <h2>굽기</h2>
        <dl className="k-facts">
          <div>
            <dt>판</dt>
            <dd>{SOURCE_NAME[cur.source]}</dd>
          </div>
          <div>
            <dt>점수</dt>
            <dd className="k-m">{cur.score}</dd>
          </div>
          <div>
            <dt>어긋남</dt>
            <dd className="k-m">{openFindings(cur).length}</dd>
          </div>
          <div>
            <dt>예외</dt>
            <dd className="k-m">{excepted.length}</dd>
          </div>
        </dl>
        {excepted.map(({ finding: v, rec }) => (
          <p key={v.n} className="k-exrow-sheet">
            {v.n} {titleOf(v.ruleId)} · 사유 {rec.reason}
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
        {excepted.length > 0 && <p className="k-note">예외가 있으면 사유 목록이 보고서에 들어감</p>}
        <p className="k-note">내려받으면 구운 판이 생김. 구운 판은 고칠 수 없음</p>
        <div className="k-modal-actions">
          <Button onClick={onClose}>
            취소
          </Button>
          <Button variant="primary" disabled={busy || !(parts.code || parts.tokens || parts.report)} onClick={() => onFire(parts)}>
            내려받기(zip)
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
      <div className="k-modal" role="alertdialog" aria-modal="true" aria-label="판 삭제">
        <h2>판 삭제</h2>
        <p>
          <b>{SOURCE_NAME[version.source]}</b> 판({version.score}점) 삭제
          <br />
          이 기기에서 지워지고 되살릴 수 없음
        </p>
        <div className="k-modal-actions">
          <Button onClick={onClose}>
            취소
          </Button>
          <Button variant="danger" onClick={onDelete}>
            삭제
          </Button>
        </div>
      </div>
    </div>
  )
}
