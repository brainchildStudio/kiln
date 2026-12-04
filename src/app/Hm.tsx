import { useCallback, useEffect, useState } from 'react'
import { Link, navigate } from '../router'
import { Mini, Xfer } from '../wire/hm'
import '../wire/hm/hm.css'
import './app.css'
import { analyzeCode } from '../lint/client'
import example from '../lint/vendor/transfer-confirm.example.tsx?raw'
import { getWork, listVersions, listWorks, newId, removeWork, save, type Version, type Work } from '../store/db'
import { createWork, renameWork } from '../store/works'
import { ImportSheet, type ImportInput } from './ImportSheet'
import { ago } from './time'

export const EXAMPLE_NAME = '송금 확인 화면'
export const EXAMPLE_VIOLATIONS = 42

type Kind = Parameters<typeof Mini>[0]['kind']
interface Row {
  work: Work
  cur: Version | undefined
}

const stageOf = (v: Version | undefined) => (!v || v.source === 'original' ? '가져오기' : v.source === 'fired' ? '굽기' : '다듬기')
const kindOf = (w: Work): Kind => (w.example ? 'xfer' : w.lang === 'html' ? 'html' : 'form')

export async function createExampleWork(): Promise<Work> {
  const analysis = await analyzeCode('react', example)
  const { work } = await createWork({ name: `${EXAMPLE_NAME} (예시 복사)`, lang: 'react', code: example, analysis, example: true })
  return work
}

async function duplicate(work: Work) {
  const vs = await listVersions(work.id)
  const id = newId()
  const map = new Map(vs.map((v) => [v.id, newId()]))
  const copies = vs.map((v) => ({ ...v, id: map.get(v.id)!, workId: id, parentId: v.parentId ? map.get(v.parentId)! : null }))
  const now = Date.now()
  await save({ ...work, id, name: `${work.name} (복제)`, currentId: map.get(work.currentId)!, createdAt: now, updatedAt: now }, copies)
}

export function Hm() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [sheet, setSheet] = useState<'im' | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const [del, setDel] = useState<Work | null>(null)
  const [ren, setRen] = useState<Work | null>(null)
  const [busy, setBusy] = useState(false)
  const [full, setFull] = useState(false)

  const load = useCallback(async () => {
    const works = await listWorks()
    const cur = await Promise.all(works.map(async (w) => (await listVersions(w.id)).find((v) => v.id === w.currentId)))
    setRows(works.map((work, i) => ({ work, cur: cur[i] })))
  }, [])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (!menu) return
    const off = () => setMenu(null)
    window.addEventListener('click', off)
    return () => window.removeEventListener('click', off)
  }, [menu])

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      if ((e as DOMException)?.name === 'QuotaExceededError') setFull(true)
      else throw e
    } finally {
      setBusy(false)
    }
  }
  const startExample = () =>
    guard(async () => {
      navigate(`/w/${(await createExampleWork()).id}`)
    })
  const doImport = (i: ImportInput) =>
    guard(async () => {
      const analysis = await analyzeCode(i.lang, i.code)
      const { work } = await createWork({ ...i, analysis })
      navigate(`/w/${work.id}`)
    })

  const works = rows ?? []
  const first = rows !== null && works.length === 0
  return (
    <div className="hm">
      <header className="hm-bar">
        <div className="hm-mark">
          <i aria-hidden />
          Kiln
        </div>
        <Link to="/settings" className="hm-btn ghost app-link">
          설정
        </Link>
      </header>
      <main className="hm-main">
        <div className="hm-head">
          <h1>{first ? '시작하기' : '작업'}</h1>
          <button type="button" className="hm-btn primary" disabled={full} onClick={() => setSheet('im')}>
            새 작업
          </button>
        </div>
        {full && (
          <div className="hm-notice" role="alert">
            <b>저장 공간 부족</b>
            <span>이 기기의 저장 공간이 가득 차서 새 작업을 저장할 수 없어요. 작업을 지우거나 내보내 주세요.</span>
            <Link to="/settings" className="hm-btn app-link">
              설정
            </Link>
          </div>
        )}
        {rows === null ? null : first ? (
          <section className="hm-hero" aria-label="예시 작업">
            <div className="hm-hero-view">
              <Xfer />
            </div>
            <div className="hm-hero-body">
              <span className="hm-tag">예시</span>
              <h2>{EXAMPLE_NAME}</h2>
              <p>규칙을 일부러 어긴 화면이에요. 키 없이도 가져오기부터 굽기까지 끝까지 해 볼 수 있어요.</p>
              <div className="hm-facts">
                <span>
                  위반 <b>{EXAMPLE_VIOLATIONS}</b>
                </span>
                <span>React + Tailwind</span>
              </div>
              <button type="button" className="hm-btn primary" disabled={busy || full} onClick={startExample}>
                예시로 해 보기
              </button>
              <ol className="hm-steps">
                <li>
                  <b>가져오기</b>
                  <span>AI 가 만든 코드를 붙여 넣으면 바로 점수가 나와요.</span>
                </li>
                <li>
                  <b>다듬기</b>
                  <span>안전한 것은 자동으로 고치고, 나머지는 AI 나 직접 고쳐요.</span>
                </li>
                <li>
                  <b>굽기</b>
                  <span>위반이 없으면 코드, 토큰, 보고서를 묶어 내려받아요.</span>
                </li>
              </ol>
            </div>
          </section>
        ) : (
          <>
            <section className="hm-row" aria-label="예시 작업">
              <div className="hm-thumb">
                <Mini kind="xfer" />
              </div>
              <span className="hm-tag">예시</span>
              <strong>{EXAMPLE_NAME}</strong>
              <span className="sub">
                위반 <b>{EXAMPLE_VIOLATIONS}</b>
              </span>
              <button type="button" className="hm-btn" disabled={busy || full} onClick={startExample}>
                예시로 해 보기
              </button>
            </section>
            <div className="hm-head">
              <h1>
                최근 작업<span>{works.length}</span>
              </h1>
            </div>
            <ul className="hm-grid">
              {works.map(({ work, cur }) => (
                <li key={work.id} className={`hm-card${menu === work.id ? ' on' : ''}`}>
                  <Link to={`/w/${work.id}`} className="hm-thumb app-thumb" >
                    <Mini kind={kindOf(work)} />
                  </Link>
                  <div className="hm-card-info">
                    <strong>
                      <Link to={`/w/${work.id}`} className="app-name">
                        {work.name}
                      </Link>
                    </strong>
                    <button
                      type="button"
                      className={`hm-more${menu === work.id ? ' on' : ''}`}
                      aria-label={`${work.name} 더보기`}
                      aria-haspopup="menu"
                      aria-expanded={menu === work.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        setMenu(menu === work.id ? null : work.id)
                      }}
                    >
                      <span />
                    </button>
                    <div className="hm-meta">
                      <span className={`score${cur?.score === 100 ? ' zero' : ''}`}>{cur ? `${cur.score}점` : '-'}</span>
                      <span>{stageOf(cur)}</span>
                      <span>{ago(work.updatedAt)}</span>
                    </div>
                  </div>
                  {menu === work.id && (
                    <div className="hm-menu" role="menu">
                      <button type="button" role="menuitem" onClick={() => setRen(work)}>
                        이름 바꾸기
                      </button>
                      <button type="button" role="menuitem" onClick={() => guard(async () => { await duplicate(work); await load() })}>
                        복제
                      </button>
                      <hr />
                      <button type="button" role="menuitem" className="del" onClick={() => setDel(work)}>
                        삭제
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
      <footer className="hm-foot">작업은 이 기기에만 저장돼요</footer>
      {sheet === 'im' && <ImportSheet busy={busy} onClose={() => setSheet(null)} onImport={doImport} />}
      {del && (
        <div className="hm-veil">
          <section className="hm-sheet sm" role="alertdialog" aria-modal="true" aria-label="작업 삭제">
            <header>
              <h2>작업 삭제</h2>
              <button type="button" className="hm-x" aria-label="닫기" onClick={() => setDel(null)}>
                ×
              </button>
            </header>
            <div className="hm-sheet-body">
              <p className="msg">
                <b>{del.name}</b> 작업을 삭제해요.
                <br />
                이 기기에서 지워지고 되살릴 수 없어요.
              </p>
            </div>
            <footer>
              <button type="button" className="hm-btn" onClick={() => setDel(null)}>
                취소
              </button>
              <button
                type="button"
                className="hm-btn danger"
                onClick={async () => {
                  await removeWork(del.id)
                  setDel(null)
                  await load()
                }}
              >
                삭제
              </button>
            </footer>
          </section>
        </div>
      )}
      {ren && (
        <div className="hm-veil">
          <section className="hm-sheet sm" role="dialog" aria-modal="true" aria-label="이름 바꾸기">
            <header>
              <h2>이름 바꾸기</h2>
              <button type="button" className="hm-x" aria-label="닫기" onClick={() => setRen(null)}>
                ×
              </button>
            </header>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const v = new FormData(e.currentTarget).get('name') as string
                if (v.trim()) await renameWork((await getWork(ren.id)) ?? ren, v.trim())
                setRen(null)
                await load()
              }}
            >
              <div className="hm-sheet-body">
                <input name="name" className="hm-field app-field val" aria-label="이름" defaultValue={ren.name} autoFocus />
              </div>
              <footer>
                <button type="button" className="hm-btn" onClick={() => setRen(null)}>
                  취소
                </button>
                <button type="submit" className="hm-btn primary">
                  바꾸기
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
