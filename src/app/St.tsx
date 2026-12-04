// ST 설정. 키(M2-c)와 저장(이 기기 데이터 지우기)이 실제로 동작한다. 기준 토큰 구역은 M3.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, navigate } from '../router'
import { createApiAgent, errorLine, AgentError, type Provider } from '../agent'
import '../wire/st/st.css'
import './app.css'
import { clearAll, getKeys, listVersions, listWorks, removeKey, setKey, type Work } from '../store/db'

type KeyState = 'none' | 'saved' | 'checking' | 'ok' | 'wrong'

const mask = (k: string) => `${k.slice(0, 7)}••••••••${k.slice(-4)}`

const KEY_ROWS: { p: Provider; name: string; hint: string }[] = [
  { p: 'anthropic', name: 'Anthropic', hint: 'sk-ant-...' },
  { p: 'openai', name: 'OpenAI', hint: 'sk-...' },
]

function KeyRow({ p, name, hint, saved, onChange }: { p: Provider; name: string; hint: string; saved: string | undefined; onChange: () => void }) {
  const [text, setText] = useState('')
  const [ks, setKs] = useState<KeyState>(saved ? 'saved' : 'none')
  const [err, setErr] = useState('')
  const seq = useRef(0)
  useEffect(() => {
    setKs((s) => (saved ? (s === 'none' ? 'saved' : s) : 'none'))
  }, [saved])
  const check = async (key: string) => {
    const id = ++seq.current
    setKs('checking')
    setErr('')
    try {
      await createApiAgent(p, key).check()
      if (id === seq.current) setKs('ok')
    } catch (e) {
      if (id !== seq.current) return
      setKs('wrong')
      setErr(errorLine(e instanceof AgentError ? e.kind : 'network'))
    }
  }
  const put = async () => {
    const key = text.trim()
    if (!key) return
    await setKey(p, key)
    setText('')
    onChange()
    check(key)
  }
  const del = async () => {
    seq.current++
    await removeKey(p)
    setKs('none')
    setErr('')
    onChange()
  }
  const id = `key-${p}`
  const stat =
    ks === 'ok'
      ? { c: 'ok', t: '연결됨' }
      : ks === 'checking'
        ? { c: 'busy', t: '연결 확인 중' }
        : ks === 'wrong'
          ? { c: 'bad', t: err }
          : ks === 'saved'
            ? { c: '', t: '키 있음' }
            : { c: '', t: '키 없음' }
  return (
    <div className="st-key">
      <label htmlFor={id}>{name}</label>
      <input
        id={id}
        className={`st-input${ks === 'wrong' ? ' err' : saved ? ' saved' : ''}`}
        type={saved ? 'text' : 'password'}
        readOnly={!!saved}
        value={saved ? mask(saved) : text}
        placeholder={hint}
        aria-invalid={ks === 'wrong'}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && put()}
      />
      <div className="st-acts">
        <button type="button" className="st-btn" disabled={!!saved || !text.trim()} onClick={put}>
          넣기
        </button>
        <button type="button" className="st-btn" disabled={!saved} onClick={del}>
          지우기
        </button>
        <button type="button" className="st-btn" disabled={!saved || ks === 'checking'} onClick={() => saved && check(saved)}>
          연결 확인
        </button>
      </div>
      <div className={`st-stat ${stat.c}`} role="status">
        <span className="dot" aria-hidden />
        {stat.t}
      </div>
    </div>
  )
}

const bytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`)

export function St() {
  const [works, setWorks] = useState<Work[] | null>(null)
  const [used, setUsed] = useState<number | null>(null)
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [keys, setKeys] = useState<Partial<Record<Provider, string>> | null>(null)
  // AI 탭에서 왔으면 돌아갈 작업 주소가 history.state 에 있다(F6)
  const [from] = useState<string | null>(() => (window.history.state as { from?: string } | null)?.from ?? null)
  const loadKeys = useCallback(async () => setKeys(await getKeys()), [])

  const load = useCallback(async () => {
    setWorks(await listWorks())
    setUsed((await navigator.storage?.estimate?.())?.usage ?? null)
    await loadKeys()
  }, [loadKeys])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (keys && window.location.hash === '#keys') document.getElementById('keys')?.scrollIntoView()
  }, [keys === null])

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
        {from && (
          <button type="button" className="st-btn primary" onClick={() => navigate(from)}>
            작업으로 돌아가기
          </button>
        )}
      </header>
      <div className="st-wrap">
        <nav className="st-nav" aria-label="설정 구역">
          <h1>설정</h1>
          <a href="#keys">키</a>
          <a href="#storage">저장</a>
        </nav>
        <div className="st-body">
          {from && (
            <div className="st-hint" role="note">
              <b>AI 탭에서 왔어요.</b>
              키를 넣고 연결을 확인하면 작업으로 돌아가 AI 레인을 쓸 수 있어요.
            </div>
          )}
          <section className={`st-sec${from ? ' focus' : ''}`} id="keys" aria-labelledby="h-keys">
            <header>
              <h2 id="h-keys">키</h2>
              <span>AI 레인에 쓰는 내 키</span>
            </header>
            {keys && KEY_ROWS.map((r) => <KeyRow key={r.p} {...r} saved={keys[r.p]} onChange={loadKeys} />)}
            <p className="st-note">키는 이 브라우저에만 저장돼요. 킬른 서버로 보내지 않아요.</p>
          </section>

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
                저장한 키도 함께 지워져요.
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
