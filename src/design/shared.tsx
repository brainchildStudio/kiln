import { Fragment, type ReactNode } from 'react'
import { Link } from '../router'

/** `코드` 표시만 풀어 준다 */
export function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : <Fragment key={i}>{part}</Fragment>))}
    </>
  )
}

export function PageHead({ current, title, meta, children }: { current: 'ia' | 'flow'; title: string; meta: string; children?: ReactNode }) {
  return (
    <>
      <nav className="topbar" aria-label="판 이동">
        <Link to="/" className="brand">
          킬른
        </Link>
        <Link to="/design/ia" className={current === 'ia' ? 'on' : ''}>
          IA 판
        </Link>
        <Link to="/design/flow" className={current === 'flow' ? 'on' : ''}>
          Flow 판
        </Link>
      </nav>
      <header className="pagehead">
        <h1>{title}</h1>
        <p>{meta}</p>
        {children}
      </header>
    </>
  )
}

export function Table({ head, rows, className }: { head: string[]; rows: ReactNode[][]; className?: string }) {
  return (
    <table className={`tbl ${className ?? ''}`}>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
