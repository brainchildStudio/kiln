import { useRef, useState } from 'react'
import { t } from '../i18n'
import type { Lang } from '../lint/analyze'
import { Button } from './kit'
import { Icon } from './icons'
import { IMPORT_SOURCES } from './benches'
import { detectLang, guessName } from '../store/works'

const LANGS: [Lang, string][] = [
  ['react', 'React + Tailwind'],
  ['html', 'HTML'],
]

export interface ImportInput {
  name: string
  lang: Lang
  code: string
}

// SH-IM 시안 가져오기. 가져오는 길은 이미지, Figma 프레임, 생성기 결과, 코드 붙여넣기 순이고 지금은 코드 붙여넣기만 동작한다.
//  붙여 넣기 또는 파일 하나(.tsx .jsx .html), 종류는 자동 감지하고 손으로 바꿀 수 있다
export function ImportSheet({ onClose, onImport, busy }: { onClose: () => void; onImport: (i: ImportInput) => void; busy: boolean }) {
  const [code, setCode] = useState('')
  const [lang, setLang] = useState<Lang | null>(null)
  const [manual, setManual] = useState(false)
  const [name, setName] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const set = (c: string, fileLang?: Lang) => {
    setCode(c)
    if (!manual) setLang(fileLang ?? detectLang(c))
  }
  const onFile = async (f: File | undefined) => {
    if (!f) return
    const text = await f.text()
    const fl: Lang = /\.html?$/i.test(f.name) ? 'html' : 'react'
    setManual(false)
    setCode(text)
    setLang(fl)
    if (!name) setName(f.name.replace(/\.[^.]+$/, ''))
  }
  const lines = code ? code.split('\n').length : 0
  const guess = lang && code ? guessName(lang, code) : ''
  return (
    <div className="k-scrim">
      <section className="k-modal k-hm-import" role="dialog" aria-modal="true" aria-label={t('pj.importDraft')}>
        <h2>{t('pj.importDraft')}</h2>
        <div className="k-pj-src" role="group" aria-label={t('im.ways')}>
          {IMPORT_SOURCES.map((o) => (
            <button key={o.key} type="button" className={o.ready ? 'is-on' : 'is-soon'} data-soon={t('c.soon')} disabled={!o.ready} aria-pressed={o.ready}>
              <Icon name={o.icon} />
              {o.label}
              {!o.ready && <i>{t('c.soon')}</i>}
            </button>
          ))}
        </div>
        <div className="k-label">
          <span className="k-hm-lab">
            {t('src.code')}
            <small>{lines ? t('im.lines', { n: lines }) : t('im.kinds')}</small>
          </span>
          <div className={`k-hm-paste${code ? '' : ' is-empty'}`}>
            {!code && (
              <div className="k-hm-paste-hint">
                <b>{t('im.pasteHint')}</b>
                {t('im.pasteSub')}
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
              <input ref={fileRef} type="file" accept=".tsx,.jsx,.html" hidden aria-label={t('im.upload')} onChange={(e) => onFile(e.target.files?.[0])} />
              <small>{t('im.fileKinds')}</small>
            </div>
          </div>
          <label className="k-label">
            <span>{t('c.name')}</span>
            <input className="k-input" aria-label={t('c.name')} value={name} placeholder={guess ? t('im.blankGuess', { name: guess }) : t('im.blankTitle')} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <div className="k-modal-actions">
          <Button onClick={onClose}>{t('c.cancel')}</Button>
          <Button variant="primary" disabled={!code.trim() || !lang || busy} onClick={() => onImport({ code, lang: lang!, name: name.trim() || guess || t('im.untitled') })}>
            {busy ? t('wk.checking') : t('hm.step1')}
          </Button>
        </div>
      </section>
    </div>
  )
}
