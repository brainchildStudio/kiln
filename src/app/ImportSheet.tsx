import { useRef, useState } from 'react'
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
      <section className="k-modal k-hm-import" role="dialog" aria-modal="true" aria-label="시안 가져오기">
        <h2>시안 가져오기</h2>
        <div className="k-pj-src" role="group" aria-label="가져오는 길">
          {IMPORT_SOURCES.map((o) => (
            <button key={o.key} type="button" className={o.ready ? 'is-on' : 'is-soon'} disabled={!o.ready} aria-pressed={o.ready}>
              <Icon name={o.icon} />
              {o.label}
              {!o.ready && <i>준비 중</i>}
            </button>
          ))}
        </div>
        <div className="k-label">
          <span className="k-hm-lab">
            코드 붙여넣기
            <small>{lines ? `${lines}줄` : 'React + Tailwind 또는 HTML'}</small>
          </span>
          <div className={`k-hm-paste${code ? '' : ' is-empty'}`}>
            {!code && (
              <div className="k-hm-paste-hint">
                <b>AI 가 만든 코드를 붙여 넣기</b>
                v0, Lovable, Stitch, Claude 어느 쪽이든 괜찮아요.
              </div>
            )}
            <textarea className="k-input" aria-label="코드" spellCheck={false} value={code} onChange={(e) => set(e.target.value)} />
          </div>
        </div>
        <div className="k-hm-detect">
          <div className={`k-seg${lang ? '' : ' is-off'}`} role="radiogroup" aria-label="코드 종류">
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
          {!lang ? <span>붙여 넣으면 자동으로 감지해요.</span> : <span>{manual ? '직접 고름' : '자동 감지'} · 틀리면 눌러서 바꿀 수 있어요.</span>}
        </div>
        <div className="k-hm-two">
          <div className="k-label">
            <span>파일</span>
            <div className="k-hm-file">
              <Button small onClick={() => fileRef.current?.click()}>
                파일 올리기
              </Button>
              <input ref={fileRef} type="file" accept=".tsx,.jsx,.html" hidden aria-label="파일 올리기" onChange={(e) => onFile(e.target.files?.[0])} />
              <small>.tsx .jsx .html 하나</small>
            </div>
          </div>
          <label className="k-label">
            <span>이름</span>
            <input className="k-input" aria-label="이름" value={name} placeholder={guess ? `비우면 「${guess}」으로 정해져요` : '비우면 첫 제목에서 정해져요'} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <div className="k-modal-actions">
          <Button onClick={onClose}>취소</Button>
          <Button variant="primary" disabled={!code.trim() || !lang || busy} onClick={() => onImport({ code, lang: lang!, name: name.trim() || guess || '이름 없는 작업' })}>
            {busy ? '점검 중' : '가져오기'}
          </Button>
        </div>
      </section>
    </div>
  )
}
