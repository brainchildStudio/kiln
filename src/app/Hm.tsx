import { useEffect, useRef, useState } from 'react'
import { t } from '../i18n'
import { Link, navigate } from '../router'
import { detectLang } from '../store/detectLang'
import { BrandLogo } from './BrandLogo'
import { DropOverlay } from './DropOverlay'
import { Icon } from './icons'
import { Button } from './kit'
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

const RECENT = 3
const FILE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,.tsx,.jsx,.html,.htm,.md'

/** 곁길(사이트 주소, 스타일 만들기)은 주 입력과 따로 쓰는 작은 입력칸이다 */
type Side = 'site' | 'style'
/** 알림이 어느 입력 아래에 뜨는지 */
type Note = { msg: string; at: 'main' | Side } | null

const Arrow = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 8h10M9 4l4 4-4 4" />
  </svg>
)

// 시작 길(프로젝트 만들기, 가져오기, 예시)은 누르는 순간에만 받는다. 홈 첫 번들에는 넣지 않는다
const loadStart = () => import('./startFromInput')
const loadProjects = () => import('../store/projects')
const loadStartExample = () => import('./startExample')
const loadDesignMd = () => import('../profile/designMd')

const badImage = (f: File) => {
  const p = imageProblem(f)
  return p === 'size' ? t('home.imgBig') : p ? t('home.imgBad') : ''
}

const pinsOf = (r: Row) => r.works.reduce((n, w) => n + (curOf(w, r.vs)?.violations.length ?? 0), 0)

export function Hm() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [side, setSide] = useState<Side | null>(null)
  const [text, setText] = useState('')
  const [sideText, setSideText] = useState('')
  const [image, setImage] = useState('')
  const [imageName, setImageName] = useState('')
  const [note, setNote] = useState<Note>(null)
  const [busy, setBusy] = useState(false)
  const [exampleBusy, setExampleBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const fail = (msg: string, at: 'main' | Side = 'main') => setNote({ msg, at })

  useEffect(() => {
    loadRows().then(setRows).catch(() => setRows([]))
  }, [])

  const run = async (fn: () => Promise<void>, at: 'main' | Side = 'main') => {
    if (busy) return
    setBusy(true)
    setNote(null)
    try {
      await fn()
    } catch (e) {
      setBusy(false)
      fail((e as DOMException)?.name === 'QuotaExceededError' ? t('hm.fullBody') : t('home.err'), at)
    }
  }
  // run 안에서 쓰는 시작 길. 실패는 run 이 알림으로 바꾼다
  const go = async (i: StartInput, at: 'main' | Side = 'main') => {
    const r = await (await loadStart()).startFromInput(i)
    if (r.error) {
      setBusy(false)
      return fail(r.error, at)
    }
    if (i.kind === 'url' && at === 'style') {
      const w = /^\/w\/([^/?]+)/.exec(r.to)
      if (w) markStyleStart(w[1])
    }
    navigate(r.to, false, r.entry ? { entry: r.entry } : {})
  }
  const start = (i: StartInput, at: 'main' | Side = 'main') => run(() => go(i, at), at)

  // 붙여넣기와 끌어 놓기는 상자 안팎 어디서든 같은 길로 바로 시작한다
  const onPasted = async (p: Exclude<Pasted, null>, files: File[]) => {
    if (p.kind === 'code') return start({ kind: 'code', lang: p.lang, code: p.code })
    const f = files[p.index]
    const bad = badImage(f)
    if (bad) return fail(bad)
    start({ kind: 'image', image: await readDataUrl(f), name: f.name })
  }
  usePasteImport(!busy, onPasted)
  const dragging = useDropImport(!busy, onPasted, () => fail(t('dnd.big')))

  const pickFile = async (f: File | undefined) => {
    if (!f) return
    if (/\.md$/i.test(f.name)) {
      return run(async () => {
        const text = await f.text()
        if (!(await loadDesignMd()).isDesignMd(text)) return (setBusy(false), fail(t('home.mdBad')))
        return go({ kind: 'design', text })
      })
    }
    const d = classifyDrop([f])
    if (!d) return fail(t('home.fileBad'))
    if (d.kind === 'big') return fail(t('dnd.big'))
    if (d.kind === 'image') {
      const bad = badImage(f)
      if (bad) return fail(bad)
      setImage(await readDataUrl(f))
      setImageName(f.name)
      return setNote(null)
    }
    start({ kind: 'code', lang: d.lang, code: await f.text(), name: f.name })
  }
  const pasteButton = async () => {
    area.current?.focus()
    try {
      const s = await navigator.clipboard.readText()
      if (!s.trim()) return fail(t('home.pasteEmpty'))
      setText(s)
      setNote(null)
    } catch {
      fail(t('home.pasteFail'))
    }
  }
  const submit = () => {
    setNote(null)
    if (image) return start({ kind: 'image', image, name: imageName })
    if (!text.trim()) {
      area.current?.focus()
      return fail(t('home.emptyScreen'))
    }
    run(async () => {
      if ((await loadDesignMd()).isDesignMd(text)) return go({ kind: 'design', text })
      if (!looksLikeCode(text)) return (setBusy(false), fail(t('home.notCode')))
      return go({ kind: 'code', lang: detectLang(text) ?? 'react', code: text })
    })
  }
  const submitSide = () => {
    if (!side) return
    setNote(null)
    // 스타일 만들기는 주소가 없어도 시작한다(스타일 화면으로)
    if (side === 'style' && !sideText.trim()) return run(async () => navigate(`/p/${(await (await loadProjects()).createProject('')).id}/style`), 'style')
    const url = normalizeUrl(sideText)
    return url ? start({ kind: 'url', url }, side) : fail(t('im.urlErr.bad-url'), side)
  }
  const onBoxPaste = async (e: React.ClipboardEvent) => {
    const files = [...e.clipboardData.files]
    const p = classifyPaste(files, '')
    if (p?.kind !== 'image') return
    e.preventDefault()
    const f = files[p.index]
    const bad = badImage(f)
    if (bad) return fail(bad)
    setImage(await readDataUrl(f))
    setImageName(f.name)
    setNote(null)
  }
  const openSide = (k: Side) => {
    setSide(side === k ? null : k)
    setSideText('')
    setNote(null)
  }
  // 예시는 시안까지 만들어져야 열린다. 중간에 실패하면 시안 없는 프로젝트를 남기지 않고(startExample) 오류를 보인다
  const example = async () => {
    if (busy) return
    setBusy(true)
    setExampleBusy(true)
    setNote(null)
    try {
      navigate(await (await loadStartExample()).startExample())
    } catch (e) {
      setBusy(false)
      setExampleBusy(false)
      fail((e as DOMException)?.name === 'QuotaExceededError' ? t('hm.fullBody') : t('home.exampleErr'))
    }
  }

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
        <form
          className="k-home-box"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <div className={`k-home-drop${dragging ? ' is-on' : ''}`}>
            {image ? (
              <div className="k-home-img">
                <img src={image} alt={t('home.imgAlt')} />
                <span>{imageName || t('home.imgAlt')}</span>
                <button type="button" aria-label={t('home.imgRemove')} onClick={() => (setImage(''), setImageName(''))}>
                  <Icon name="close" size="s" />
                </button>
              </div>
            ) : (
              <textarea ref={area} aria-label={t('home.boxLabel')} aria-invalid={note?.at === 'main' && !text.trim() ? true : undefined} placeholder={t('home.boxPh')} value={text} onChange={(e) => setText(e.target.value)} onPaste={onBoxPaste} />
            )}
            <div className="k-home-row">
              <button type="button" className="k-home-ico" disabled={busy} onClick={() => file.current?.click()}>
                <Icon name="download" size="s" className="k-home-up" />
                {t('home.pickFile')}
              </button>
              <button type="button" className="k-home-ico" disabled={busy} onClick={pasteButton}>
                <Icon name="code" size="s" />
                {t('home.pasteCode')}
              </button>
              <input ref={file} type="file" hidden accept={FILE_ACCEPT} aria-label={t('home.pickFile')} onChange={(e) => (pickFile(e.target.files?.[0]), (e.target.value = ''))} />
              <span className="k-home-sp" />
              <kbd className="k-home-kbd">⌘ V</kbd>
              <Button variant="primary" type="submit" className="k-home-go" disabled={busy}>
                {busy && !exampleBusy ? t('home.starting') : t('home.go')}
                <Arrow />
              </Button>
            </div>
          </div>
        </form>
        {note?.at === 'main' && (
          <p className="k-home-note is-err" role="alert">
            {note.msg}
          </p>
        )}
        <nav className="k-home-alt" aria-label={t('home.entries')}>
          <button type="button" className="k-home-link" aria-expanded={side === 'site'} disabled={busy} onClick={() => openSide('site')}>
            <Icon name="link" size="s" />
            {t('home.siteLink')}
          </button>
          <button type="button" className="k-home-link" aria-expanded={side === 'style'} disabled={busy} onClick={() => openSide('style')}>
            <Icon name="sliders" size="s" />
            {t('home.styleLink')}
          </button>
        </nav>
        {side && (
          <form
            className="k-home-side"
            onSubmit={(e) => {
              e.preventDefault()
              submitSide()
            }}
          >
            <input
              className="k-input k-home-url"
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              aria-label={side === 'style' ? t('home.styleUrlLabel') : t('home.siteLabel')}
              placeholder={side === 'style' ? t('home.styleUrlPh') : t('home.sitePh')}
              value={sideText}
              autoFocus
              onChange={(e) => setSideText(e.target.value)}
            />
            <Button type="submit" disabled={busy}>
              {side === 'style' ? t('home.styleGo') : t('home.siteGo')}
            </Button>
          </form>
        )}
        {note && note.at !== 'main' && (
          <p className="k-home-note is-err" role="alert">
            {note.msg}
          </p>
        )}
        {!note && (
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
            <ul className={`k-home-grid${recent.length ? '' : ' is-solo'}`}>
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
                <button type="button" className="k-home-pc is-ex" disabled={busy} aria-busy={exampleBusy || undefined} onClick={example}>
                  <b>{exampleBusy ? t('home.exampleBusy') : t('home.example')}</b>
                  <span>{t('home.exampleBody')}</span>
                  {!exampleBusy && (
                    <em>
                      {t('home.open')}
                      <Arrow />
                    </em>
                  )}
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
