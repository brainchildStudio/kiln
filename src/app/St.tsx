// ST 설정. M2-b 에서는 저장(이 기기 데이터 지우기)만 실제로 동작한다. 키와 기준 토큰 구역은 AI 단계에서 붙인다.
import { useCallback, useEffect, useState } from 'react'
import { Link } from '../router'
import '../wire/st/st.css'
import './app.css'
import { clearAll, listVersions, listWorks, type Work } from '../store/db'

const bytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`)

export function St() {
  const [works, setWorks] = useState<Work[] | null>(null)
  const [used, setUsed] = useState<number | null>(null)
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  const load = useCallback(async () => {
    setWorks(await listWorks())
    setUsed((await navigator.storage?.estimate?.())?.usage ?? null)
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const clear = async () => {
    setBusy(true)
    try {
      await clearAll()
      setSheet(false)
      setDone(true)
      await load()
    } finally {
      setBusy(false)
    }
  }
  const count = works?.length ?? 0
  const [peek, setPeek] = useState<{ w: Work; score?: number }[]>([])
  useEffect(() => {
    if (!sheet || !works) return
    Promise.all(works.slice(0, 2).map(async (w) => ({ w, score: (await listVersions(w.id)).find((x) => x.id === w.currentId)?.score }))).then(setPeek)
  }, [sheet, works])

  return (
    <div className="st">
      <header className="st-bar">
        <div className="st-bar-l">
          <Link to="/">
            <i aria-hidden />
            Kiln
          </Link>
          <span className="sep">/</span>
          <span className="cur">설정</span>
        </div>
      </header>
      <div className="st-wrap">
        <nav className="st-nav" aria-label="설정 구역">
          <h1>설정</h1>
          <a href="#storage" className="on">
            저장
          </a>
        </nav>
        <div className="st-body">
          <section className="st-sec" id="storage" aria-labelledby="h-store">
            <header>
              <h2 id="h-store">저장</h2>
              <span>이 기기에만 있어요</span>
            </header>
            <div className="st-pad st-store">
              <div className="st-fig">
                <small>작업 수</small>
                <b>{works === null ? '-' : `${count}개`}</b>
              </div>
              <div className="st-fig">
                <small>쓴 용량</small>
                <b>{used === null ? '-' : bytes(used)}</b>
              </div>
            </div>
            <div className="st-store-acts">
              {done && count === 0 && (
                <span className="st-note" role="status">
                  이 기기 데이터를 지웠어요
                </span>
              )}
              <span className="sp" />
              <button type="button" className="st-btn danger-line" disabled={count === 0} onClick={() => setSheet(true)}>
                이 기기 데이터 지우기
              </button>
            </div>
          </section>
        </div>
      </div>
      <footer className="st-foot">작업은 이 기기에만 저장돼요</footer>
      {sheet && (
        <div className="st-veil">
          <section className="st-sheet" role="alertdialog" aria-modal="true" aria-label="이 기기 데이터 지우기">
            <header>
              <h2>이 기기 데이터 지우기</h2>
              <button type="button" className="st-x" aria-label="닫기" onClick={() => setSheet(false)}>
                ×
              </button>
            </header>
            <div className="st-sheet-body">
              <p>
                <b>작업 {count}개</b>를 모두 지워요.
                <br />
                이 기기에서 지워지고 되살릴 수 없어요.
              </p>
              <ul>
                {peek.map(({ w, score }) => (
                  <li key={w.id}>
                    <span>{w.name}</span>
                    <span>{score === undefined ? '' : `${score}점`}</span>
                  </li>
                ))}
                {count > peek.length && (
                  <li>
                    <span>그 밖의 작업 {count - peek.length}개</span>
                    <span />
                  </li>
                )}
              </ul>
            </div>
            <footer>
              <button type="button" className="st-btn" onClick={() => setSheet(false)}>
                취소
              </button>
              <button type="button" className="st-btn danger" disabled={busy} onClick={clear}>
                지우기
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}
