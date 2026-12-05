// ST 설정. 키(M2-c)와 저장(이 기기 데이터 지우기)이 실제로 동작한다. 기준 토큰 구역은 M3.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, navigate } from '../router'
import { createApiAgent, errorLine, AgentError, type Provider } from '../agent'
import './theme.css'
import './kit.css'
import './st.css'
import { Button, Dot, StatusBar, StatusItem } from './kit'
import { Icon } from './icons'
import { BackupError, backupFileName, backupText, exportAll, importText } from '../store/backup'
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
  const stat: { sev?: 'ok' | 'err'; ring?: boolean; t: string } =
    ks === 'ok'
      ? { sev: 'ok', t: '연결됨' }
      : ks === 'checking'
        ? { ring: true, t: '연결 확인 중' }
        : ks === 'wrong'
          ? { sev: 'err', t: err }
          : ks === 'saved'
            ? { t: '키 있음' }
            : { ring: true, t: '키 없음' }
  return (
    <div className="k-keyrow">
      <label htmlFor={id}>{name}</label>
      <div className="k-keyline">
        <input
          id={id}
          className={`k-input k-keyin${saved ? ' is-off' : ''}${ks === 'wrong' ? ' is-bad' : ''}`}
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
        <div className="k-keyacts">
          <Button small variant="primary" disabled={!!saved || !text.trim()} onClick={put}>
            넣기
          </Button>
          <Button small variant="danger" disabled={!saved} onClick={del}>
            지우기
          </Button>
          <Button small disabled={!saved || ks === 'checking'} onClick={() => saved && check(saved)}>
            연결 확인
          </Button>
        </div>
      </div>
      <div className={`k-keystat${ks === 'wrong' ? ' is-bad' : ''}${ks === 'checking' ? ' is-busy' : ''}`} role="status">
        <Dot sev={stat.sev} ring={stat.ring} />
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
  const [backup, setBackup] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null)
  const fileIn = useRef<HTMLInputElement>(null)
  const doExport = async () => {
    setBusy(true)
    try {
      const url = URL.createObjectURL(new Blob([backupText(await exportAll())], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = backupFileName()
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setBackup({ kind: 'ok', text: '백업 파일 저장 완료. 키는 들어 있지 않음' })
    } catch {
      setBackup({ kind: 'bad', text: '백업 파일을 만들지 못함' })
    } finally {
      setBusy(false)
    }
  }
  const doImport = async (file: File) => {
    setBusy(true)
    setBackup(null)
    try {
      const c = await importText(await file.text())
      setBackup({ kind: 'ok', text: `가져오기 완료: 프로젝트 ${c.projects}, 작업 ${c.works}, 판 ${c.versions}, 3D 파일 ${c.models}` })
      setDone(false)
      await load()
    } catch (e) {
      // 검사에서 틀렸으면 아무것도 쓰이지 않았다
      setBackup({ kind: 'bad', text: `가져오지 못함, 아무것도 바뀌지 않음. ${e instanceof BackupError ? e.message : '저장소에 쓰지 못함.'}` })
    } finally {
      setBusy(false)
      if (fileIn.current) fileIn.current.value = ''
    }
  }
  const count = works?.length ?? 0
  const [peek, setPeek] = useState<{ w: Work; score?: number }[]>([])
  useEffect(() => {
    if (!sheet || !works) return
    Promise.all(works.slice(0, 2).map(async (w) => ({ w, score: (await listVersions(w.id)).find((x) => x.id === w.currentId)?.score }))).then(setPeek)
  }, [sheet, works])

  return (
    <div className="kiln-app k-st">
      <header className="k-top">
        <Link to="/" className="k-brand">
          <Icon name="kiln" />
          Kiln
        </Link>
        <span className="k-crumb" aria-hidden>
          /
        </span>
        <span className="k-cur">설정</span>
        {from && (
          <Button className="k-back" variant="primary" onClick={() => navigate(from)}>
            작업으로 돌아가기
          </Button>
        )}
      </header>
      <div className="k-stwrap">
        <nav className="k-stnav" aria-label="설정 구역">
          <h1>설정</h1>
          <a href="#keys">
            <Icon name="key" />키
          </a>
          <a href="#storage">
            <Icon name="save" />
            저장
          </a>
        </nav>
        <div className="k-stbody">
          {from && (
            <div className="k-hint" role="note">
              <Icon name="spark" />
              <p>
                <b>AI 탭에서 왔어요.</b> 키를 넣고 연결을 확인하면 작업으로 돌아가 AI 레인을 쓸 수 있어요.
              </p>
            </div>
          )}
          <section className={`k-panel k-stsec${from ? ' is-focus' : ''}`} id="keys" aria-labelledby="h-keys">
            <div className="k-ph">
              <h2 id="h-keys">키</h2>
              <span className="k-r">AI 레인에 쓰는 내 키</span>
            </div>
            <div className="k-pb">
              {keys && KEY_ROWS.map((r) => <KeyRow key={r.p} {...r} saved={keys[r.p]} onChange={loadKeys} />)}
              <p className="k-note k-stnote">키는 이 브라우저에만 저장돼요. 킬른 서버로 보내지 않아요.</p>
            </div>
          </section>

          <section className="k-panel k-stsec" id="storage" aria-labelledby="h-store">
            <div className="k-ph">
              <h2 id="h-store">저장</h2>
              <span className="k-r">이 기기에만 있어요</span>
            </div>
            <div className="k-pb">
              <dl className="k-facts k-stfacts">
                <div>
                  <dt>작업 수</dt>
                  <dd className="k-m">{works === null ? '-' : `${count}개`}</dd>
                </div>
                <div>
                  <dt>쓴 용량</dt>
                  <dd className="k-m">{used === null ? '-' : bytes(used)}</dd>
                </div>
              </dl>
              <div className="k-storeacts">
                <Button disabled={busy || count === 0} onClick={doExport}>
                  전체 내보내기
                </Button>
                <Button disabled={busy} onClick={() => fileIn.current?.click()}>
                  백업 가져오기
                </Button>
                <input ref={fileIn} type="file" accept="application/json,.json" hidden aria-label="백업 파일 고르기" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
              </div>
              {backup && (
                <p className={`k-note k-stnote${backup.kind === 'bad' ? ' is-bad' : ''}`} role="status" data-testid="backup-note">
                  {backup.text}
                </p>
              )}
              <p className="k-note k-stnote">백업 파일에는 프로젝트, 작업, 판, 3D 파일, 스튜디오 문서가 들어가고 키는 들어가지 않음. 가져오면 같은 번호는 덮어쓰고 나머지는 그대로 남음.</p>
              <div className="k-storeacts">
                {done && count === 0 && (
                  <span className="k-note" role="status">
                    이 기기 데이터를 지웠어요
                  </span>
                )}
                <span className="k-grow" />
                <Button variant="danger" disabled={count === 0} onClick={() => setSheet(true)}>
                  이 기기 데이터 지우기
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
      <StatusBar>
        <StatusItem icon="lock">작업은 이 기기에만 저장돼요</StatusItem>
      </StatusBar>
      {sheet && (
        <div className="k-scrim">
          <section className="k-modal" role="alertdialog" aria-modal="true" aria-label="이 기기 데이터 지우기">
            <h2>이 기기 데이터 지우기</h2>
            <p>
              <b>작업 {count}개</b>를 모두 지워요.
              <br />
              저장한 키도 함께 지워져요.
              <br />
              이 기기에서 지워지고 되살릴 수 없어요.
            </p>
            <ul className="k-peek">
              {peek.map(({ w, score }) => (
                <li key={w.id}>
                  <span>{w.name}</span>
                  <span className="k-m k-muted">{score === undefined ? '' : `${score}점`}</span>
                </li>
              ))}
              {count > peek.length && (
                <li>
                  <span className="k-muted">그 밖의 작업 {count - peek.length}개</span>
                </li>
              )}
            </ul>
            <div className="k-modal-actions">
              <Button onClick={() => setSheet(false)}>취소</Button>
              <Button variant="danger" disabled={busy} onClick={clear}>
                지우기
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
