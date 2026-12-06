import { useEffect, useRef, useState } from 'react'
import { REF_IMAGE_TYPES, type Provider } from '../agent'
import { t, type Key } from '../i18n'
import type { Lang } from '../lint/analyze'
import { Button } from './kit'
import { Icon } from './icons'
import { IMPORT_SOURCES, type ImportSource } from './benches'
import { GeneratorError, cleanSource, codeFromZip } from './generator'
import { detectLang, guessName } from '../store/works'
import { imageProblem, readDataUrl } from './image'
import { whoOf } from './Tk'
import { readImageStyle, readImageWithAi, visionProvider } from './readImage'
import { getKeys } from '../store/db'
import { StyleReadCard } from './StyleReadCard'
import type { StyleRead } from '../profile/read'
import type { StyleOverrides } from '../profile/style'

const LANGS: [Lang, string][] = [
  ['react', 'React + Tailwind'],
  ['html', 'HTML'],
]

export interface ImportInput {
  name: string
  lang: Lang
  code: string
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
}

const URL_ERRORS = ['bad-url', 'blocked', 'timeout', 'too-big', 'not-html', 'too-many-redirects', 'http-error', 'fetch-failed']

type Pick = 'anthropic' | 'openai' | 'both'
const PICKS: Record<Pick, Provider[]> = { anthropic: ['anthropic'], openai: ['openai'], both: ['anthropic', 'openai'] }
const NAMES = { anthropic: 'Claude', openai: 'GPT', both: '' } as const
const pickOf = (a?: Provider[]): Pick => (a && a.length > 1 ? 'both' : (a?.[0] ?? 'anthropic'))

// SH-IM 시안 가져오기. 가져오는 길은 이미지, Figma 프레임, 생성기 결과, 코드 붙여넣기 순이고 이미지, 생성기 결과, 코드 붙여넣기가 동작한다.
//  붙여 넣기 또는 파일 하나(.tsx .jsx .html), 종류는 자동 감지하고 손으로 바꿀 수 있다
export function ImportSheet({ onClose, onImport, onImage, busy, error, initial = 'code', prefill, has, onApplyStyle }: { onClose: () => void; onImport: (i: ImportInput) => void; onImage: (i: ImageInput) => void; busy: boolean; error?: string; initial?: ImportSource['key']; prefill?: Prefill; has: Record<Provider, boolean>; /** 그림에서 읽은 스타일을 키 없이 프로젝트에 적용한다 */ onApplyStyle?: (o: StyleOverrides) => Promise<void> }) {
  const [source, setSource] = useState<ImportSource['key']>(prefill?.image ? 'image' : prefill?.code ? 'code' : initial)
  const [image, setImage] = useState(prefill?.image ?? '')
  const [imgErr, setImgErr] = useState<'type' | 'size' | 'apply' | ''>('')
  const [pick, setPick] = useState<Pick>(pickOf(prefill?.agents))
  const imgRef = useRef<HTMLInputElement>(null)
  const [imgRead, setImgRead] = useState<StyleRead | null>(null)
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
    setAiDone(false)
    setAiErr('')
    if (image) readImageStyle(image).then((r) => !dead && setImgRead(r))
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
  const [url, setUrl] = useState('')
  const [urlErr, setUrlErr] = useState('')
  const [fetching, setFetching] = useState(false)
  // 주소의 페이지를 서버가 대신 받아 오면 HTML 작업으로 가져온다. 이름은 직접 쓴 것, 페이지 제목, 주소의 호스트 순
  const goUrl = async () => {
    const raw = url.trim()
    if (!raw) return
    setFetching(true)
    setUrlErr('')
    try {
      const res = await fetch(`/api/page?url=${encodeURIComponent(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`)}`)
      const j = (await res.json().catch(() => null)) as { html?: string; finalUrl?: string; title?: string; error?: string } | null
      if (!res.ok || !j?.html) return setUrlErr(t(`im.urlErr.${j?.error && URL_ERRORS.includes(j.error) ? j.error : 'fetch-failed'}` as Key))
      const host = new URL(j.finalUrl ?? raw).hostname
      onImport({ lang: 'html', code: j.html, name: name.trim() || j.title || host })
    } catch {
      setUrlErr(t('im.urlErr.network'))
    } finally {
      setFetching(false)
    }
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
  const agents = PICKS[pick]
  const missing = agents.filter((p) => !has[p])
  const lines = code ? code.split('\n').length : 0
  const guess = lang && code ? guessName(lang, code) : ''
  return (
    <div className="k-scrim">
      <section className="k-modal k-hm-import" role="dialog" aria-modal="true" aria-label={t('pj.importDraft')}>
        <h2>{t('pj.importDraft')}</h2>
        <div className="k-pj-src" role="group" aria-label={t('im.ways')}>
          {IMPORT_SOURCES.map((o) => (
            <button key={o.key} type="button" className={o.ready ? (o.key === source ? 'is-on' : '') : 'is-soon'} data-soon={t('c.soon')} disabled={!o.ready} aria-pressed={o.key === source} onClick={() => setSource(o.key)}>
              <Icon name={o.icon} />
              {o.label}
              {!o.ready && <i>{t('c.soon')}</i>}
            </button>
          ))}
        </div>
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
        {imgRead && onApplyStyle && <StyleReadCard read={imgRead} source="image" busy={applying} onApply={applyStyle} onDismiss={() => setImgRead(null)} ai={visionProvider(realKeys) ? { onRead: aiRead, busy: aiBusy, error: aiErr, done: aiDone } : undefined} />}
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
        {missing.length > 0 && <p className="k-hm-zip is-err">{t('tk.keyMissing', { who: whoOf(missing) })}</p>}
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
              <small>{gen ? t('im.genKinds') : t('im.fileKinds')}</small>
            </div>
          </div>
          <label className="k-label">
            <span>{t('c.name')}</span>
            <input className="k-input" aria-label={t('c.name')} value={name} placeholder={guess ? t('im.blankGuess', { name: guess }) : t('im.blankTitle')} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
          </>
        )}
        {!img && !web && note && <p className="k-hm-zip">{note}</p>}
        {!img && !web && err && (
          <p className="k-hm-zip is-err" role="alert">
            {err}
          </p>
        )}
        <div className="k-modal-actions">
          <Button onClick={onClose}>{t('c.cancel')}</Button>
          {img ? (
            <Button variant="primary" disabled={!image || busy} onClick={() => onImage({ ref: image, agents, name: name.trim() || t('im.imgName') })}>
              {t('im.imgGo')}
            </Button>
          ) : web ? (
            <Button variant="primary" disabled={!url.trim() || busy || fetching} onClick={goUrl}>
              {fetching ? t('im.urlFetching') : busy ? t('wk.checking') : t('im.urlGo')}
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
