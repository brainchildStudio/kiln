import type { ReactNode } from 'react'
import { RULE_BY_ID, type ElId, type Violation } from './data'

// 판 프레임 안 미리보기. 실제 iframe 대신 와이어 수준 그림이고, 위반 핀은 요소 위에 붙는다.
// 고쳐진 위반은 그림에도 반영한다(버튼 높이, 버튼 문구).
interface Props {
  open: Violation[]
  pins: boolean
  focus?: number
}

export function Preview({ open, pins, focus }: Props) {
  const at = (el: ElId) => open.filter((v) => v.el === el)
  const has = (el: ElId, rule: string) => open.some((v) => v.el === el && v.rule === rule)
  const El = ({ id, cls, children }: { id: ElId; cls: string; children?: ReactNode }) => (
    <div className={`wk-pv ${cls}`}>
      {children}
      {pins && at(id).length > 0 && (
        <div className="wk-pins">
          {at(id).map((v) => (
            <span
              key={v.n}
              className={`wk-pin ${RULE_BY_ID[v.rule].sev === 'error' ? 'is-err' : 'is-warn'} ${focus === v.n ? 'is-focus' : ''}`}
              data-pin={v.n}
            >
              {v.n}
            </span>
          ))}
        </div>
      )}
    </div>
  )
  return (
    <div className="wk-pv-root">
      <El id="root" cls="wk-pv-page">
        <El id="card" cls="wk-pv-card">
          <El id="lbl1" cls="wk-pv-lbl">받는 분</El>
          <El id="name" cls="wk-pv-name">이서아 · 새온은행 1002-***-4821</El>
          <El id="lbl2" cls="wk-pv-lbl">보낼 금액</El>
          <El id="amount" cls="wk-pv-amount">500,000원</El>
          <El id="fee" cls="wk-pv-fee">수수료 0원 · 오늘 안에 도착해요</El>
        </El>
        <El id="input" cls="wk-pv-input">받는 분께 남길 메모</El>
        <El id="row" cls="wk-pv-row">
          <El id="next" cls={`wk-pv-btn ${has('next', 'touch/min-44') ? 'is-h36' : 'is-h44'}`}>
            {has('next', 'copy/button-noun') ? '다음으로' : '다음'}
          </El>
          <El id="send" cls={`wk-pv-btn is-main ${has('send', 'touch/min-44') ? 'is-h32' : 'is-h44'}`}>
            {has('send', 'copy/button-noun') ? '송금하기' : '송금'}
          </El>
        </El>
        <El id="icon" cls="wk-pv-icon">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" />
          </svg>
        </El>
        <El id="note" cls="wk-pv-note">송금 후에는 취소할 수 없습니다.</El>
      </El>
    </div>
  )
}
