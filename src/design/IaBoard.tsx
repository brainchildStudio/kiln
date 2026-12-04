import {
  IA_COLUMNS,
  IA_DECISIONS,
  IA_LATER,
  IA_LEGEND,
  IA_OVERLAPS,
  IA_ROUTES,
  IA_STATES,
  IA_VERSION_MODEL,
  allIaCells,
  type IaCell,
  type IaColumn,
  type IaGroup,
} from './ia-data'
import { Inline, PageHead, Table } from './shared'
import './design.css'

function Cell({ cell }: { cell: IaCell }) {
  return (
    <div id={`c-${cell.id}`} className={`ia-cell k-${cell.kind}`}>
      <div className="ia-cell-head">
        <b>{cell.t}</b>
        {cell.q?.map((n) => (
          <span key={n} className="qnum" title={`결정 필요 ${n}`}>
            {n}
          </span>
        ))}
        {cell.tag && <i className="ia-tag">{cell.tag}</i>}
      </div>
      {cell.from && <p className="ia-from">← {cell.from}</p>}
      {cell.lines?.map((l) => (
        <p key={l} className="ia-line">
          {l}
        </p>
      ))}
      {cell.go?.map((g) => (
        <a key={g.label} className="ia-go" href={`#c-${g.to}`}>
          → {g.label}
        </a>
      ))}
      {cell.kids?.length ? (
        <div className="ia-kids">
          {cell.kids.map((k) => (
            <Cell key={k.id} cell={k} />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function Group({ group }: { group: IaGroup }) {
  return (
    <section id={`c-${group.id}`} className="ia-group">
      {group.title && (
        <h3>
          {group.title}
          {group.sub && <small>{group.sub}</small>}
        </h3>
      )}
      <div className="ia-cells">
        {group.cells.map((x) => (
          <Cell key={x.id} cell={x} />
        ))}
      </div>
    </section>
  )
}

function Column({ col }: { col: IaColumn }) {
  const lanes = col.lanes ?? 1
  return (
    <section id={`c-${col.id}`} className={`ia-col lanes-${lanes}`} aria-label={col.label}>
      <header>
        <h2>
          {col.label}
          {col.tag && <i className="ia-tag">{col.tag}</i>}
        </h2>
        {col.route && <code className="ia-route">{col.route}</code>}
        {col.question && <p>{col.question}</p>}
      </header>
      <div className="ia-lanes">
        {Array.from({ length: lanes }, (_, i) => (
          <div key={i} className="ia-lane">
            {col.groups
              .filter((g) => (g.lane ?? 0) === i)
              .map((g) => (
                <Group key={g.id} group={g} />
              ))}
          </div>
        ))}
      </div>
    </section>
  )
}

export function IaBoard() {
  const cells = allIaCells()
  const qCells = (n: number) => cells.filter((x) => x.q?.includes(n)).map((x) => x.id)
  return (
    <div className="board ia">
      <PageHead current="ia" title="킬른 IA (M2 화면 작업대, 기획판, 2026-12-04)" meta="정본 KILN-IA.md, 코드 없는 기획판. 칸 안 「→」는 다른 칸으로 가는 이동 경로이고, 누르면 해당 칸으로 이동">
        <ul className="legend" aria-label="범례">
          {IA_LEGEND.map((l) => (
            <li key={l.mark}>
              <span className={`swatch k-${l.kind}`} />
              <b>{l.mark}</b>
              <span>{l.text}</span>
            </li>
          ))}
          <li>
            <span className="qnum">1</span>
            <b>[결정 필요]</b>
            <span>판 아래 표에 모음, 제안만 적어 둔 확정 전 항목</span>
          </li>
        </ul>
      </PageHead>

      <div className="ia-board" role="group" aria-label="IA 판">
        {IA_COLUMNS.map((col) => (
          <Column key={col.id} col={col} />
        ))}
      </div>

      <div className="tables">
        <section>
          <h2>결정 필요</h2>
          <Table
            head={['#', '무엇', '제안', '붙은 칸']}
            rows={IA_DECISIONS.map((d) => [
              <span key="n" className="qnum">
                {d.n}
              </span>,
              d.what,
              d.proposal,
              <span key="c" className="cells">
                {qCells(d.n).map((id) => (
                  <a key={id} href={`#c-${id}`}>
                    {id}
                  </a>
                ))}
              </span>,
            ])}
          />
        </section>
        <section>
          <h2>같은 일을 하는 진입점 (겹침 표)</h2>
          <Table head={['일', '진입점', '비고']} rows={IA_OVERLAPS.map((o) => [o.job, o.entry, o.note])} />
        </section>
        <section>
          <h2>상태 (화면마다 꼭 그릴 것)</h2>
          <Table head={['화면', '상태']} rows={IA_STATES.map((s) => [s.screen, s.states])} />
        </section>
        <section>
          <h2>주소</h2>
          <Table head={['주소', '화면']} rows={IA_ROUTES.map((r) => [<code key="p">{r.path}</code>, <Inline key="s" text={r.screen} />])} />
        </section>
        <section>
          <h2>판(버전) 모델</h2>
          <Table
            head={['칸', '뜻']}
            rows={IA_VERSION_MODEL.map((m) => [<Inline key="f" text={m.field} />, <Inline key="m" text={m.meaning} />])}
          />
        </section>
        <section>
          <h2>M3 이후 자리 (그리지 않음)</h2>
          <ul className="plain">
            {IA_LATER.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
