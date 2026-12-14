import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { REF_IMAGE_TYPES, type Provider } from '../agent'
import { t } from '../i18n'
import type { Lang } from '../lint/analyze'
import { Button } from './kit'
import { Icon } from './icons'
import { IMPORT_SOURCES, type ImportSource } from './benches'
import { GeneratorError, cleanSource, codeFromZip } from './generator'
import { detectLang, guessName } from '../store/works'
import { imageProblem, readDataUrl } from './image'
import { whoOf } from './Tk'
import { readImageStyle, readImageWithAi, visionProvider } from './readImage'
import { getFigmaToken, getKeys, setFigmaToken } from '../store/db'
import { fetchFigmaFrame, figmaHtml, parseFigmaUrl } from '../figma/rest'
import { samplesFromNodes } from '../profile/figmaSamples'
import { useDropImport, usePasteImport } from './paste'
import { importFromUrl } from './urlImport'
import { StyleReadCard } from './StyleReadCard'
import type { StyleRead, StyleSamples } from '../profile/read'
import type { StyleOverrides } from '../profile/style'
import './kit.css'
import './hm.css'
import './pj.css'

/** Figma 공식 도움말: 접속 키(개인 액세스 토큰) 만드는 법 */
const FIGMA_KEY_HELP = 'https://help.figma.com/hc/en-us/articles/8085703771159-Manage-personal-access-tokens'

const LANGS: [Lang, string][] = [
  ['react', 'React + Tailwind'],
  ['html', 'HTML'],
]

export interface ImportInput {
  name: string
  lang: Lang
  code: string
  /** 주소로 가져왔을 때 그 주소 */
  sourceUrl?: string
  /** 측정값을 이미 아는 첫 판(Figma 프레임) */
  samples?: StyleSamples
}

/** 그림으로 시안을 만들 때 넘기는 것 */
export interface ImageInput {
  name: string
  /** 그림(data URL) */
  ref: string
  agents: Provider[]
}

/** 시트를 열 때 미리 채워 둘 것(붙여넣기, 키 설정에서 돌아온 임시 저장) */
export interface Prefill {
  code?: string
  lang?: Lang
  image?: string
  name?: string
  agents?: Provider[]
  /** 주소 가져오기에 미리 채울 주소와, 앞서 실패한 안내 */
  url?: string
  urlError?: string
  /** Figma 가져오기에 미리 채울 프레임 주소 */
  figmaUrl?: string
}

type Pick = 'anthropic' | 'openai' | 'both'
const PICKS: Record<Pick, Provider[]> = { anthropic: ['anthropic'], openai: ['openai'], both: ['anthropic', 'openai'] }
const NAMES = { anthropic: 'Claude', openai: 'GPT', both: '' } as const
const pickOf = (a?: Provider[]): Pick => (a && a.length > 1 ? 'both' : (a?.[0] ?? 'anthropic'))

// SH-IM 시안 가져오기. 가져오는 길은 이미지, 주소, Figma 프레임, 생성기 결과, 코드 붙여넣기 순이고 모두 동작한다.
//  붙여 넣기 또는 파일 하나(.tsx .jsx .html), 종류는 자동 감지하고 손으로 바꿀 수 있다
export function ImportSheet({ onClose, onImport, onImage, busy, error, initial = 'code', prefill, has, onApplyStyle }: { onClose: () => void; onImport: (i: ImportInput) => void; onImage: (i: ImageInput) => void; busy: boolean; error?: string; initial?: ImportSource['key']; prefill?: Prefill; has: Record<Provider, boolean>; /** 그림에서 읽은 스타일을 키 없이 프로젝트에 적용한다 */ onApplyStyle?: (o: StyleOverrides) => Promise<void> }) {
  const [source, setSource] = useState<ImportSource['key']>(prefill?.image ? 'image' : prefill?.code ? 'code' : prefill?.url ? 'url' : initial)
  const [image, setImage] = useState(prefill?.image ?? '')
  const [imgErr, setImgErr] = useState<'type' | 'size' | 'apply' | ''>('')
  const [pick, setPick] = useState<Pick>(pickOf(prefill?.agents))
  const imgRef = useRef<HTMLInputElement>(null)
  const [imgRead, setImgRead] = useState<StyleRead | null>(null)
  const [swatches, setSwatches] = useState<string[]>([])
  const [applying, setApplying] = useState(false)
  // AI 읽기는 저장된 진짜 키가 있을 때만 보인다(시험용 가짜 레인은 키가 없으므로 뺌)
  const [realKeys, setRealKeys] = useState<Partial<Record<Provider, string>>>({})
  const [aiBusy, setAiBusy] = useState(false)
  const [aiErr, setAiErr] = useState('')
  const [aiDone, setAiDone] = useState(false)
  useEffect(() => {
    getKeys().then(setRealKeys).catch(() => {})
  }, [])
  const aiRead = async () => {
    if (!imgRead) return
    setAiBusy(true)
    setAiErr('')
    try {
      setImgRead(await readImageWithAi(image, imgRead, realKeys))
      setAiDone(true)
    } catch (e) {
      setAiErr(e instanceof Error ? e.message : t('err.network'))
    } finally {
      setAiBusy(false)
    }
  }
  useEffect(() => {
    let dead = false
    setImgRead(null)
    setSwatches([])
    setAiDone(false)
    setAiErr('')
    if (image)
      readImageStyle(image).then((r) => {
        if (dead) return
        setImgRead(r?.read ?? null)
        setSwatches(r?.swatches ?? [])
      })
    return () => {
      dead = true
    }
  }, [image])
  const applyStyle = async () => {
    if (!imgRead || !onApplyStyle) return
    setApplying(true)
    try {
      await onApplyStyle(imgRead.overrides)
    } catch {
      setImgErr('apply')
    } finally {
      setApplying(false)
    }
  }
  const img = source === 'image'
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const gen = source === 'generator'
  const web = source === 'url'
  const [url, setUrl] = useState(prefill?.url ?? '')
  const [urlErr, setUrlErr] = useState(prefill?.urlError ?? '')
  const [fetching, setFetching] = useState(false)
  const goUrl = async () => {
    if (!url.trim()) return
    setFetching(true)
    setUrlErr('')
    const r = await importFromUrl(url, name)
    setFetching(false)
    if (r.ok) onImport(r.input)
    else setUrlErr(r.error)
  }
  const fig = source === 'figma'
  const [figUrl, setFigUrl] = useState(prefill?.figmaUrl ?? '')
  const [figToken, setFigToken] = useState('')
  const [savedToken, setSavedToken] = useState('')
  const [changeToken, setChangeToken] = useState(false)
  const [figErr, setFigErr] = useState('')
  useEffect(() => {
    getFigmaToken().then(setSavedToken).catch(() => {})
  }, [])
  const goFigma = async () => {
    const ref = parseFigmaUrl(figUrl)
    if (!ref) return setFigErr(t('im.figUrlBad'))
    const token = (savedToken && !changeToken ? savedToken : figToken).trim()
    setFetching(true)
    setFigErr('')
    const r = await fetchFigmaFrame(token, ref.fileKey, ref.nodeId)
    if (!r.ok) {
      setFetching(false)
      return setFigErr(r.error)
    }
    if (token !== savedToken) {
      await setFigmaToken(token).catch(() => {})
      setSavedToken(token)
      setChangeToken(false)
    }
    setFetching(false)
    const nm = name.trim() || r.name
    onImport({ lang: 'html', code: figmaHtml(nm, r.imageDataUrl ?? r.imageUrl ?? ''), sourceUrl: figUrl.trim(), name: nm, samples: samplesFromNodes([r.root]).samples })
  }
  const [code, setCode] = useState(prefill?.code ?? '')
  const [lang, setLang] = useState<Lang | null>(prefill?.lang ?? (prefill?.code ? detectLang(prefill.code) : null))
  const [manual, setManual] = useState(false)
  const [name, setName] = useState(prefill?.name ?? '')
  const fileRef = useRef<HTMLInputElement>(null)

  const set = (c: string, fileLang?: Lang) => {
    setCode(c)
    if (!manual) setLang(fileLang ?? detectLang(c))
  }
  const onFile = async (f: File | undefined) => {
    if (!f) return
    setNote('')
    setErr('')
    if (gen && /\.zip$/i.test(f.name)) {
      try {
        const m = codeFromZip(new Uint8Array(await f.arrayBuffer()))
        setManual(false)
        setCode(m.code)
        setLang('react')
        setNote(t('im.zipMerged', { n: m.files, entry: m.entry }))
        if (!name) setName(f.name.replace(/\.[^.]+$/, ''))
      } catch (e) {
        setErr(e instanceof GeneratorError ? e.message : t('gen.badZip'))
      }
      return
    }
    const text = await f.text()
    const fl: Lang = /\.html?$/i.test(f.name) ? 'html' : 'react'
    setManual(false)
    setCode(text)
    setLang(fl)
    if (!name) setName(f.name.replace(/\.[^.]+$/, ''))
  }
  const onPicture = async (f: File | undefined) => {
    if (!f) return
    const bad = imageProblem(f)
    setImgErr(bad ?? '')
    if (bad) return
    setImage(await readDataUrl(f))
    if (!name) setName(f.name.replace(/\.[^.]+$/, ''))
  }
  // 그림 길에서는 Cmd+V 와 끌어 놓기로도 그림을 받는다
  const onDropped = (p: { kind: string; index?: number }, files: File[]) => p.kind === 'image' && p.index !== undefined && onPicture(files[p.index])
  usePasteImport(img, onDropped)
  useDropImport(img, onDropped)
  // 탭 목록: 좌우 화살표로 고를 수 있는 가져오기 길 사이를 옮긴다
  const onTabKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const ready = IMPORT_SOURCES.filter((o) => o.ready)
    const at = ready.findIndex((o) => o.key === source)
    const next = ready[(at + step + ready.length) % ready.length]
    e.preventDefault()
    setSource(next.key)
    document.getElementById(`im-tab-${next.key}`)?.focus()
  }
  const agents = PICKS[pick]
  const missing = agents.filter((p) => !has[p])
  const lines = code ? code.split('\n').length : 0
  const guess = lang && code ? guessName(lang, code) : ''
  return (
    <div className="k-scrim">
      <section className="k-modal k-hm-import" role="dialog" aria-modal="true" aria-label={t('pj.importDraft')}>
        <h2>{t('pj.importDraft')}</h2>
        <div className="k-pj-src" role="tablist" aria-label={t('im.ways')} onKeyDown={onTabKey}>
          {IMPORT_SOURCES.map((o) => (
            <button key={o.key} id={`im-tab-${o.key}`} type="button" role="tab" className={o.ready ? (o.key === source ? 'is-on' : '') : 'is-soon'} data-soon={t('c.soon')} disabled={!o.ready} aria-selected={o.key === source} aria-controls="im-panel" tabIndex={o.key === source ? 0 : -1} onClick={() => setSource(o.key)}>
              <Icon name={o.icon} />
              {o.label}
              {!o.ready && <i>{t('c.soon')}</i>}
            </button>
          ))}
        </div>
        <div className="k-im-panel" id="im-panel" role="tabpanel" aria-labelledby={`im-tab-${source}`}>
        {img ? (
          <>
        <div className="k-label">
          <span className="k-hm-lab">
            {t('src.image')}
            <small>{t('im.imgSub')}</small>
          </span>
          <div className={`k-hm-paste k-hm-img${image ? '' : ' is-empty'}`}>
            {image ? (
              <img src={image} alt={t('im.imgAlt')} />
            ) : (
              <div className="k-hm-paste-hint">
                <b>{t('im.imgHint')}</b>
                {t('im.imgSub')}
              </div>
            )}
          </div>
        </div>
        <div className="k-hm-detect">
          <Button small onClick={() => imgRef.current?.click()}>
            {image ? t('im.imgChange') : t('im.imgPick')}
          </Button>
          <input ref={imgRef} type="file" accept={REF_IMAGE_TYPES.join(',')} hidden aria-label={t('im.imgPick')} onChange={(e) => (onPicture(e.target.files?.[0]), (e.target.value = ''))} />
          <span>{t('im.imgAgent')}</span>
          <div className="k-seg" role="group" aria-label={t('im.imgAgent')}>
            {(['anthropic', 'openai', 'both'] as const).map((v) => (
              <button key={v} type="button" className={pick === v ? 'is-on' : ''} aria-pressed={pick === v} onClick={() => setPick(v)}>
                {v === 'both' ? t('tk.both') : NAMES[v]}
              </button>
            ))}
          </div>
        </div>
        <label className="k-label">
          <span>{t('c.name')}</span>
          <input className="k-input" aria-label={t('c.name')} value={name} placeholder={t('im.imgName')} onChange={(e) => setName(e.target.value)} />
        </label>
        <p className="k-hm-zip">{t('im.imgNote')}</p>
        {imgRead && onApplyStyle && <StyleReadCard read={imgRead} swatches={swatches} source="image" busy={applying} onApply={applyStyle} onDismiss={() => setImgRead(null)} ai={visionProvider(realKeys) ? { onRead: aiRead, busy: aiBusy, error: aiErr, done: aiDone } : undefined} />}
        {imgErr && (
          <p className="k-hm-zip is-err" role="alert">
            {imgErr === 'type' ? t('im.imgType') : imgErr === 'size' ? t('im.imgBig') : t('wk.actionFail')}
          </p>
        )}
        {error && (
          <p className="k-hm-zip is-err" role="alert">
            {error}
          </p>
        )}
        {image && missing.length > 0 && <p className="k-hm-zip">{t('tk.keyMissing', { who: whoOf(missing) })}</p>}
          </>
        ) : web ? (
          <>
        <label className="k-label">
          <span className="k-hm-lab">
            {t('src.url')}
            <small>{t('im.urlSub')}</small>
          </span>
          <input className="k-input" type="url" inputMode="url" autoFocus spellCheck={false} aria-label={t('src.url')} value={url} placeholder="https://example.com" onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !busy && !fetching && goUrl()} />
        </label>
        <label className="k-label">
          <span>{t('c.name')}</span>
          <input className="k-input" aria-label={t('c.name')} value={name} placeholder={t('im.urlName')} onChange={(e) => setName(e.target.value)} />
        </label>
        <p className="k-hm-zip">{t('im.urlNote')}</p>
        {urlErr && (
          <p className="k-hm-zip is-err" role="alert">
            {urlErr}
          </p>
        )}
          </>
        ) : fig ? (
          <>
        <label className="k-label">
          <span className="k-hm-lab">
            {t('src.figma')}
            <small>{t('im.figSub')}</small>
          </span>
          <input className="k-input" type="url" inputMode="url" autoFocus spellCheck={false} aria-label={t('src.figma')} value={figUrl} placeholder="https://www.figma.com/design/..." onChange={(e) => setFigUrl(e.target.value)} />
        </label>
        {savedToken && !changeToken ? (
          <div className="k-hm-detect">
            <span>{t('im.figTokenSaved')}</span>
            <Button small onClick={() => setChangeToken(true)}>
              {t('im.figTokenChange')}
            </Button>
          </div>
        ) : (
          <label className="k-label">
            <span className="k-hm-lab">
              {t('im.figToken')}
              <small>
                {t('im.figTokenHelp')}{' '}
                <a href={FIGMA_KEY_HELP} target="_blank" rel="noopener noreferrer">
                  {t('im.figTokenHow')}
                </a>
              </small>
            </span>
            <input className="k-input" type="password" autoComplete="off" spellCheck={false} aria-label={t('im.figToken')} value={figToken} onChange={(e) => setFigToken(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !busy && !fetching && goFigma()} />
          </label>
        )}
        <label className="k-label">
          <span>{t('c.name')}</span>
          <input className="k-input" aria-label={t('c.name')} value={name} placeholder={t('im.figName')} onChange={(e) => setName(e.target.value)} />
        </label>
        <p className="k-hm-zip">{t('im.figNote')}</p>
        {figErr && (
          <p className="k-hm-zip is-err" role="alert">
            {figErr}
          </p>
        )}
          </>
        ) : (
          <>
        <div className="k-label">
          <span className="k-hm-lab">
            {gen ? t('src.generator') : t('src.code')}
            <small>{lines ? t('im.lines', { n: lines }) : t('im.kinds')}</small>
          </span>
          <div className={`k-hm-paste${code ? '' : ' is-empty'}`}>
            {!code && (
              <div className="k-hm-paste-hint">
                <b>{gen ? t('im.genHint') : t('im.pasteHint')}</b>
                {gen ? t('im.genSub') : t('im.pasteSub')}
              </div>
            )}
            <textarea className="k-input" aria-label={t('hm.code')} spellCheck={false} value={code} onChange={(e) => set(e.target.value)} />
          </div>
        </div>
        <div className="k-hm-detect">
          <div className={`k-seg${lang ? '' : ' is-off'}`} role="radiogroup" aria-label={t('im.kind')}>
            {LANGS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={lang === k ? 'is-on' : ''}
                role="radio"
                aria-checked={lang === k}
                onClick={() => {
                  setLang(k)
                  setManual(true)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {!lang ? <span>{t('im.autoWhenPasted')}</span> : <span>{manual ? t('im.manual') : t('im.auto')} · {t('im.change')}</span>}
        </div>
        <div className="k-hm-two">
          <div className="k-label">
            <span>{t('im.file')}</span>
            <div className="k-hm-file">
              <Button small onClick={() => fileRef.current?.click()}>
                {t('im.upload')}
              </Button>
              <input ref={fileRef} type="file" accept={gen ? '.zip,.tsx,.jsx,.html' : '.tsx,.jsx,.html'} hidden aria-label={t('im.upload')} onChange={(e) => onFile(e.target.files?.[0])} />
              {gen && <small>{t('im.genKinds')}</small>}
            </div>
          </div>
          <label className="k-label">
            <span>{t('c.name')}</span>
            <input className="k-input" aria-label={t('c.name')} value={name} placeholder={guess ? t('im.blankGuess', { name: guess }) : t('im.blankTitle')} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
          </>
        )}
        {!img && !web && !fig && note && <p className="k-hm-zip">{note}</p>}
        {!img && !web && !fig && err && (
          <p className="k-hm-zip is-err" role="alert">
            {err}
          </p>
        )}
        </div>
        <div className="k-modal-actions">
          <Button onClick={onClose}>{t('c.cancel')}</Button>
          {img ? (
            <Button variant={missing.length ? undefined : 'primary'} disabled={!image || busy} onClick={() => onImage({ ref: image, agents, name: name.trim() || t('im.imgName') })}>
              {t('im.imgGo')}
            </Button>
          ) : web ? (
            <Button variant="primary" disabled={!url.trim() || busy || fetching} onClick={goUrl}>
              {fetching ? t('im.urlFetching') : busy ? t('wk.checking') : t('im.urlGo')}
            </Button>
          ) : fig ? (
            <Button variant="primary" disabled={!figUrl.trim() || !(savedToken && !changeToken ? savedToken : figToken).trim() || busy || fetching} onClick={goFigma}>
              {fetching ? t('im.urlFetching') : busy ? t('wk.checking') : t('im.figGo')}
            </Button>
          ) : (
            <Button variant="primary" disabled={!code.trim() || !lang || busy} onClick={() => onImport({ code: gen ? cleanSource(code) : code, lang: lang!, name: name.trim() || guess || t('im.untitled') })}>
              {busy ? t('wk.checking') : t('hm.step1')}
            </Button>
          )}
        </div>
      </section>
    </div>
  )
}
