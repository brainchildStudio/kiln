// ST 설정. 키(M2-c)와 저장(이 기기 데이터 지우기)이 실제로 동작한다. 기준 토큰 구역은 M3.
import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { Link, navigate } from '../router'
import { createApiAgent, errorLine, AgentError, type Provider } from '../agent'
import './theme.css'
import './kit.css'
import './st.css'
import { Button, Dot, StatusBar, StatusItem } from './kit'
import { Icon } from './icons'
import { BrandLogo } from './BrandLogo'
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
      ? { sev: 'ok', t: t('st.connected') }
      : ks === 'checking'
        ? { ring: true, t: t('st.checking') }
        : ks === 'wrong'
          ? { sev: 'err', t: err }
          : ks === 'saved'
            ? { t: t('hm.keyYes') }
            : { ring: true, t: t('hm.keyNo') }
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
            {t('st.put')}
          </Button>
          <Button small variant="danger" disabled={!saved} onClick={del}>
            {t('st.remove')}
          </Button>
          <Button small disabled={!saved || ks === 'checking'} onClick={() => saved && check(saved)}>
            {t('st.check')}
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
      setBackup({ kind: 'ok', text: t('st.exported') })
    } catch {
      setBackup({ kind: 'bad', text: t('st.exportFail') })
    } finally {
      setBusy(false)
    }
  }
  const doImport = async (file: File) => {
    setBusy(true)
    setBackup(null)
    try {
      const c = await importText(await file.text())
      setBackup({ kind: 'ok', text: t('st.imported', { p: c.projects, w: c.works, v: c.versions, m: c.models }) })
      setDone(false)
      await load()
    } catch (e) {
      // 검사에서 틀렸으면 아무것도 쓰이지 않았다
      setBackup({ kind: 'bad', text: t('st.importFail', { why: e instanceof BackupError ? e.message : t('st.writeFail') }) })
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
          <BrandLogo />
        </Link>
        <span className="k-crumb" aria-hidden>
          /
        </span>
        <span className="k-cur">{t('c.settings')}</span>
        {from && (
          <Button className="k-back" variant="primary" onClick={() => navigate(from)}>
            {t('st.back')}
          </Button>
        )}
      </header>
      <div className="k-stwrap">
        <nav className="k-stnav" aria-label={t('st.sections')}>
          <h1>{t('c.settings')}</h1>
          <a href="#keys">
            <Icon name="key" />{t('st.keys')}
          </a>
          <a href="#storage">
            <Icon name="save" />
            {t('st.storage')}
          </a>
        </nav>
        <div className="k-stbody">
          {from && (
            <div className="k-hint" role="note">
              <Icon name="spark" />
              <p>
                <b>{t('st.fromAi')}</b> {t('st.fromAiBody')}
              </p>
            </div>
          )}
          <section className={`k-panel k-stsec${from ? ' is-focus' : ''}`} id="keys" aria-labelledby="h-keys">
            <div className="k-ph">
              <h2 id="h-keys">{t('st.keys')}</h2>
              <span className="k-r">{t('st.keysSub')}</span>
            </div>
            <div className="k-pb">
              <p className="k-stnokey" data-testid="st-nokey">
                {t('st.noKey')}
              </p>
              {keys && KEY_ROWS.map((r) => <KeyRow key={r.p} {...r} saved={keys[r.p]} onChange={loadKeys} />)}
              <p className="k-note k-stnote">{t('st.keysNote')}</p>
            </div>
          </section>

          <section className="k-panel k-stsec" id="storage" aria-labelledby="h-store">
            <div className="k-ph">
              <h2 id="h-store">{t('st.storage')}</h2>
              <span className="k-r">{t('st.storageSub')}</span>
            </div>
            <div className="k-pb">
              <dl className="k-facts k-stfacts">
                <div>
                  <dt>{t('st.workCount')}</dt>
                  <dd className="k-m">{works === null ? '-' : t('st.n', { n: count })}</dd>
                </div>
                <div>
                  <dt>{t('st.used')}</dt>
                  <dd className="k-m">{used === null ? '-' : bytes(used)}</dd>
                </div>
              </dl>
              <div className="k-storeacts">
                <Button disabled={busy || count === 0} onClick={doExport}>
                  {t('st.exportAll')}
                </Button>
                <Button disabled={busy} onClick={() => fileIn.current?.click()}>
                  {t('st.importBackup')}
                </Button>
                <input ref={fileIn} type="file" accept="application/json,.json" hidden aria-label={t('st.pickBackup')} onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
              </div>
              {backup && (
                <p className={`k-note k-stnote${backup.kind === 'bad' ? ' is-bad' : ''}`} role="status" data-testid="backup-note">
                  {backup.text}
                </p>
              )}
              <p className="k-note k-stnote">{t('st.backupNote')}</p>
              <div className="k-storeacts">
                {done && count === 0 && (
                  <span className="k-note" role="status">
                    {t('st.cleared')}
                  </span>
                )}
                <span className="k-grow" />
                <Button variant="danger" disabled={count === 0} onClick={() => setSheet(true)}>
                  {t('st.clear')}
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
      <StatusBar>
        <StatusItem icon="lock">{t('st.local')}</StatusItem>
      </StatusBar>
      {sheet && (
        <div className="k-scrim">
          <section className="k-modal" role="alertdialog" aria-modal="true" aria-label={t('st.clear')}>
            <h2>{t('st.clear')}</h2>
            <p>
              <b>{t('st.clearWorks', { n: count })}</b> {t('st.clearAll')}
              <br />
              {t('st.clearKeys')}
              <br />
              {t('st.clearGone')}
            </p>
            <ul className="k-peek">
              {peek.map(({ w, score }) => (
                <li key={w.id}>
                  <span>{w.name}</span>
                  <span className="k-m k-muted">{score === undefined ? '' : t('st.score', { n: score })}</span>
                </li>
              ))}
              {count > peek.length && (
                <li>
                  <span className="k-muted">{t('st.others', { n: count - peek.length })}</span>
                </li>
              )}
            </ul>
            <div className="k-modal-actions">
              <Button onClick={() => setSheet(false)}>{t('c.cancel')}</Button>
              <Button variant="danger" disabled={busy} onClick={clear}>
                {t('st.remove')}
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
