import { FLOWS, FLOW_TOTAL_NOTE, isSheet, type Chip, type Flow, type FlowStep } from './flow-data'
import { Inline, PageHead, Table } from './shared'
import './design.css'

const SHOT_URLS = import.meta.glob<string>('./shots/*.webp', { eager: true, query: '?url', import: 'default' })

function wireHref(shot: string): string {
  const id = shot.slice(0, shot.indexOf('-'))
  return `/wire/${id}?state=${shot.slice(id.length + 1)}`
}

function Chips({ chips }: { chips: Chip[] }) {
  if (!chips.length) return null
  return (
    <ul className="fx-chips">
      {chips.map((c) => (
        <li key={c.text} className={`chip-${c.k}`}>
          {c.k === 'flow' && c.to ? <a href={`#${c.to}`}>{c.text}</a> : c.text}
        </li>
      ))}
    </ul>
  )
}

function Step({ flow, step }: { flow: Flow; step: FlowStep }) {
  const sheet = isSheet(step.sid)
  return (
    <li id={`${flow.id}-${step.n}`} className={`fx-step${sheet ? ' sheet' : ''}`}>
      <div className="fx-no">
        <b>{step.n}</b>
        <span>{step.sid}</span>
        {sheet && <i>시트</i>}
      </div>
      {step.shot && SHOT_URLS[`./shots/${step.shot}.webp`] ? (
        <a className="fx-shot-link" href={wireHref(step.shot)} aria-label={`${step.screen} 와이어 열기`}>
          <img className="fx-shot" src={SHOT_URLS[`./shots/${step.shot}.webp`]} alt={step.screen} loading="lazy" />
        </a>
      ) : (
        <div className="fx-shot empty" role="img" aria-label={`${step.screen} 캡처 자리`}>
          {step.screen}
        </div>
      )}
      <code className="fx-route">{step.route}</code>
      {step.tap && (
        <p className="fx-tap">
          <em>누르는 것</em>
          {step.tap}
        </p>
      )}
      <Chips chips={step.chips} />
    </li>
  )
}

function Strip({ flow }: { flow: Flow }) {
  return (
    <section id={flow.id} className="fx-strip" aria-label={`${flow.id} ${flow.title}`}>
      <header>
        <h2>
          <b>{flow.id}</b>
          {flow.title}
        </h2>
        <span className="meta">
          {flow.tasks} · {flow.steps.length}단계
        </span>
        {flow.spine && <i className="spine">척추</i>}
      </header>
      {flow.who && <p className="fx-who">누가·언제: {flow.who}</p>}
      <ol className="fx-steps">
        {flow.steps.map((st) => (
          <Step key={st.n} flow={flow} step={st} />
        ))}
      </ol>
      {(flow.shootState || flow.ends) && (
        <dl className="fx-foot">
          {flow.shootState && (
            <div>
              <dt>찍기 위한 상태</dt>
              <dd>
                <Inline text={flow.shootState} />
              </dd>
            </div>
          )}
          {flow.ends && (
            <div>
              <dt>끝나는 곳</dt>
              <dd>{flow.ends}</dd>
            </div>
          )}
        </dl>
      )}
    </section>
  )
}

export function FlowBoard() {
  return (
    <div className="board flow">
      <PageHead current="flow" title="킬른 Flow (M2 화면 작업대, 기획판, 2026-12-04)" meta="정본 KILN-FLOW.md, 칸 윗부분은 와이어 캡처(누르면 그 화면으로). IA 7절 제안 1·2 반영, 확정이 아니면 F1 · F6 이 바뀜">
        <ul className="legend" aria-label="범례">
          <li>
            <span className="swatch k-sheet" />
            <b>시트</b>
            <span>점선 칸</span>
          </li>
          <li>
            <span className="swatch chip-flow" />
            <b>→ Fn</b>
            <span>다른 흐름으로 이어짐</span>
          </li>
          <li>
            <span className="swatch chip-out" />
            <b>바깥</b>
            <span>흐름 밖 화면</span>
          </li>
          <li>
            <span className="swatch chip-note" />
            <b>덧붙임</b>
            <span>갈림길과 설명</span>
          </li>
        </ul>
      </PageHead>

      <section className="tables flow-list">
        <h2>흐름 목록</h2>
        <Table
          head={['번호', '흐름', '단계 수', '과업', '척추']}
          rows={FLOWS.map((f) => [
            <a key="i" href={`#${f.id}`}>
              {f.id}
            </a>,
            f.title,
            f.stepCount,
            f.tasks,
            f.spine ? <i key="s" className="spine">척추</i> : '',
          ])}
        />
        <p className="total">
          {FLOW_TOTAL_NOTE}
        </p>
      </section>

      <div className="fx-strips">
        {FLOWS.map((f) => (
          <Strip key={f.id} flow={f} />
        ))}
      </div>
    </div>
  )
}
