import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { Link, navigate } from '../router'
import { detectLang } from '../store/detectLang'
import { BrandLogo } from './BrandLogo'
import { DropOverlay } from './DropOverlay'
import { Icon, type IconName } from './icons'
import { imageProblem, readDataUrl } from './image'
import { classifyDrop, classifyPaste, looksLikeCode, useDropImport, usePasteImport, type Pasted } from './paste'
import { curOf, loadRows, type Row } from './rows'
import type { StartInput } from './startFromInput'
import { markStyleStart } from './styleStart'
import { normalizeUrl } from './urlImport'
import { Thumb } from './Thumb'
import { ago } from './time'
import './theme.css'
import './kit.css'
import './hm.css'
import './home.css'

type Mode = 'screen' | 'site' | 'style'
const RECENT = 3
const FILE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,.tsx,.jsx,.html,.htm,.md'

const ENTRIES: { key: Mode; icon: IconName; label: () => string; hint: () => string }[] = [
  { key: 'screen', icon: 'eye', label: () => t('home.in.screen'), hint: () => t('home.in.screen.hint') },
  { key: 'site', icon: 'link', label: () => t('home.in.site'), hint: () => t('home.in.site.hint') },
  { key: 'style', icon: 'sliders', label: () => t('home.in.style'), hint: () => t('home.in.style.hint') },
]

const Arrow = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 8h10M9 4l4 4-4 4" />
  </svg>
)

// 시작 길(프로젝트 만들기, 가져오기, 예시)은 누르는 순간에만 받는다. 홈 첫 번들에는 넣지 않는다
const loadStart = () => import('./startFromInput')
const loadProjects = () => import('../store/projects')
const loadExample = () => import('./example')
const loadDesignMd = () => import('../profile/designMd')

const badImage = (f: File) => {
  const p = imageProblem(f)
  return p === 'size' ? t('home.imgBig') : p ? t('home.imgBad') : ''
}

const pinsOf = (r: Row) => r.works.reduce((n, w) => n + (curOf(w, r.vs)?.violations.length ?? 0), 0)

export function Hm() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [mode, setMode] = useState<Mode>('screen')
  const [text, setText] = useState('')
  const [image, setImage] = useState('')
  const [imageName, setImageName] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    loadRows().then(setRows).catch(() => setRows([]))
  }, [])

  const run = async (fn: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setNotice('')
    try {
      await fn()
    } catch (e) {
      setBusy(false)
      setNotice((e as DOMException)?.name === 'QuotaExceededError' ? t('hm.fullBody') : t('home.err'))
    }
  }
  // run 안에서 쓰는 시작 길. 실패는 run 이 알림으로 바꾼다
  const go = async (i: StartInput) => {
    const r = await (await loadStart()).startFromInput(i)
    if (r.error) {
      setBusy(false)
      return setNotice(r.error)
    }
    if (i.kind === 'url' && mode === 'style') {
      const w = /^\/w\/([^/?]+)/.exec(r.to)
      if (w) markStyleStart(w[1])
    }
    navigate(r.to, false, r.entry ? { entry: r.entry } : {})
  }
  const start = (i: StartInput) => run(() => go(i))

  // 붙여넣기와 끌어 놓기는 상자 안팎 어디서든 같은 길로 바로 시작한다
  const onPasted = async (p: Exclude<Pasted, null>, files: File[]) => {
    if (p.kind === 'code') return start({ kind: 'code', lang: p.lang, code: p.code })
    const f = files[p.index]
    const bad = badImage(f)
    if (bad) return setNotice(bad)
    start({ kind: 'image', image: await readDataUrl(f), name: f.name })
  }
  usePasteImport(!busy, onPasted)
  const dragging = useDropImport(!busy, onPasted, () => setNotice(t('dnd.big')))

  const pickFile = async (f: File | undefined) => {
    if (!f) return
    if (/\.md$/i.test(f.name)) {
      return run(async () => {
        const text = await f.text()
        if (!(await loadDesignMd()).isDesignMd(text)) return (setBusy(false), setNotice(t('home.mdBad')))
        return go({ kind: 'design', text })
      })
    }
    const d = classifyDrop([f])
    if (!d) return setNotice(t('home.fileBad'))
    if (d.kind === 'big') return setNotice(t('dnd.big'))
    if (d.kind === 'image') {
      const bad = badImage(f)
      if (bad) return setNotice(bad)
      setImage(await readDataUrl(f))
      setImageName(f.name)
      return setNotice('')
    }
    start({ kind: 'code', lang: d.lang, code: await f.text(), name: f.name })
  }
  const pasteButton = async () => {
    area.current?.focus()
    try {
      const s = await navigator.clipboard.readText()
      if (s) setText(s)
    } catch {
      /* 권한이 없으면 칸에서 직접 붙여넣음 */
    }
  }
  const submit = () => {
    setNotice('')
    if (mode === 'style') {
      if (!text.trim()) return run(async () => navigate(`/p/${(await (await loadProjects()).createProject('')).id}/style`))
      const url = normalizeUrl(text)
      return url ? start({ kind: 'url', url }) : setNotice(t('im.urlErr.bad-url'))
    }
    if (mode === 'site') {
      const url = normalizeUrl(text)
      return url ? start({ kind: 'url', url }) : setNotice(t('im.urlErr.bad-url'))
    }
    if (image) return start({ kind: 'image', image, name: imageName })
    if (!text.trim()) return setNotice(t('home.emptyScreen'))
    run(async () => {
      if ((await loadDesignMd()).isDesignMd(text)) return go({ kind: 'design', text })
      if (!looksLikeCode(text)) return (setBusy(false), setNotice(t('home.notCode')))
      return go({ kind: 'code', lang: detectLang(text) ?? 'react', code: text })
    })
  }
  const onBoxPaste = async (e: React.ClipboardEvent) => {
    if (mode !== 'screen') return
    const files = [...e.clipboardData.files]
    const p = classifyPaste(files, '')
    if (p?.kind !== 'image') return
    e.preventDefault()
    const f = files[p.index]
    const bad = badImage(f)
    if (bad) return setNotice(bad)
    setImage(await readDataUrl(f))
    setImageName(f.name)
    setNotice('')
  }
  const pick = (k: Mode) => {
    setMode(k)
    setText('')
    setImage('')
    setNotice('')
  }
  const example = () =>
    run(async () => {
      const p = await (await loadProjects()).createProject(t('hm.exampleName'))
      navigate(`/w/${(await (await loadExample()).createExampleWork(p.id)).id}`)
    })

  const recent = (rows ?? []).slice(0, RECENT)
  return (
    <div className="kiln-app k-home">
      <header className="k-home-top">
        <Link to="/" className="k-home-brand">
          <BrandLogo />
        </Link>
        <span className="k-home-sp" />
        {rows && rows.length > 0 && (
          <Link to="/projects" className="k-home-tl">
            <Icon name="folder" size="s" />
            {t('c.projects')}
          </Link>
        )}
        <Link to="/settings" className="k-home-tl">
          <Icon name="key" size="s" />
          <span className="k-home-hm">{t('home.keys')}</span>
        </Link>
      </header>
      <main className="k-home-main">
        <div className="k-home-hd">
          <h1>{t('home.title')}</h1>
          <p>{t('home.lead')}</p>
        </div>
        <nav className="k-home-chips" aria-label={t('home.entries')}>
          {ENTRIES.map((e) => (
            <button key={e.key} type="button" className={`k-home-chip${mode === e.key ? ' is-on' : ''}`} aria-pressed={mode === e.key} disabled={busy} onClick={() => pick(e.key)}>
              <span className="k-home-ci">
                <Icon name={e.icon} />
              </span>
              <span>
                <b>{e.label()}</b>
                <small>{e.hint()}</small>
              </span>
            </button>
          ))}
        </nav>
        <form
          className="k-home-box"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <div className={`k-home-drop${dragging ? ' is-on' : ''}`}>
            {mode === 'site' || mode === 'style' ? (
              <input className="k-home-url" type="text" inputMode="url" autoComplete="off" spellCheck={false} aria-label={mode === 'style' ? t('home.styleUrlLabel') : t('home.siteLabel')} placeholder={mode === 'style' ? t('home.styleUrlPh') : t('home.sitePh')} value={text} autoFocus onChange={(e) => setText(e.target.value)} />
            ) : (
              <>
                {image ? (
                  <div className="k-home-img">
                    <img src={image} alt={t('home.imgAlt')} />
                    <span>{imageName || t('home.imgAlt')}</span>
                    <button type="button" aria-label={t('home.imgRemove')} onClick={() => (setImage(''), setImageName(''))}>
                      <Icon name="close" size="s" />
                    </button>
                  </div>
                ) : (
                  <textarea ref={area} aria-label={t('home.boxLabel')} placeholder={t('home.boxPh')} value={text} onChange={(e) => setText(e.target.value)} onPaste={onBoxPaste} />
                )}
              </>
            )}
            <div className="k-home-row">
              {mode === 'screen' && (
                <>
                  <button type="button" className="k-home-ico" onClick={() => file.current?.click()}>
                    <Icon name="download" size="s" className="k-home-up" />
                    {t('home.pickFile')}
                  </button>
                  <button type="button" className="k-home-ico" onClick={pasteButton}>
                    <Icon name="code" size="s" />
                    {t('home.pasteCode')}
                  </button>
                  <input ref={file} type="file" hidden accept={FILE_ACCEPT} aria-label={t('home.pickFile')} onChange={(e) => (pickFile(e.target.files?.[0]), (e.target.value = ''))} />
                </>
              )}
              <span className="k-home-sp" />
              <kbd className="k-home-kbd">⌘ V</kbd>
              <button type="submit" className="k-home-go" disabled={busy}>
                {busy ? t('home.starting') : mode === 'style' ? t('home.styleGo') : t('home.go')}
                <Arrow />
              </button>
            </div>
          </div>
        </form>
        {notice ? (
          <p className="k-home-note is-err" role="alert">
            {notice}
          </p>
        ) : (
          <p className="k-home-note">
            {t('home.note1')} <b>{t('home.note2')}</b>
            {t('home.note3')}
          </p>
        )}
        {rows !== null && (
          <section className="k-home-rec" aria-label={recent.length ? t('home.recent') : t('home.example')}>
            {recent.length > 0 && (
              <div className="k-home-sech">
                <h2>{t('home.recent')}</h2>
                <Link to="/projects">{t('home.all')}</Link>
              </div>
            )}
            <ul className="k-home-grid">
              {recent.map((r) => {
                const first = r.works[0]
                const cur = first && curOf(first, r.vs)
                const n = pinsOf(r)
                return (
                  <li key={r.project.id}>
                    <Link to={`/p/${r.project.id}`} className="k-home-pc">
                      <div className="k-home-th">{cur ? <Thumb lang={cur.lang} code={cur.code} scale={0.34} label={false} locked={!!first.sourceUrl} /> : <span className="k-home-none">{t('hm.noDraft')}</span>}</div>
                      <b>{r.project.name}</b>
                      <span>{r.works.length ? t('home.meta', { n, when: ago(r.last) }) : `${t('hm.noDraft')} · ${ago(r.last)}`}</span>
                    </Link>
                  </li>
                )
              })}
              <li>
                <button type="button" className="k-home-pc is-ex" disabled={busy} onClick={example}>
                  <b>{t('home.example')}</b>
                  <span>{t('home.exampleBody')}</span>
                  <em>
                    {t('home.open')}
                    <Arrow />
                  </em>
                </button>
              </li>
            </ul>
          </section>
        )}
      </main>
      {dragging && <DropOverlay />}
    </div>
  )
}
