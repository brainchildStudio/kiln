import { useRef, useState } from 'react'
import type { Lang } from '../lint/analyze'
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

// SH-IM 가져오기. 붙여 넣기 또는 파일 하나(.tsx .jsx .html), 종류는 자동 감지하고 손으로 바꿀 수 있다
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
    <div className="hm-veil">
      <section className="hm-sheet" role="dialog" aria-modal="true" aria-label="가져오기">
        <header>
          <h2>가져오기</h2>
          <button type="button" className="hm-x" aria-label="닫기" onClick={onClose}>
            ×
          </button>
        </header>
        <div className="hm-sheet-body">
          <div>
            <div className="hm-lab">
              코드
              <small>{lines ? `${lines}줄` : 'React + Tailwind 또는 HTML'}</small>
            </div>
            <div className={`hm-paste app-paste${code ? '' : ' empty'}`}>
              {!code && (
                <div className="app-paste-hint">
                  <b>AI 가 만든 코드를 붙여 넣기</b>
                  v0, Lovable, Stitch, Claude 어느 쪽이든 괜찮아요.
                </div>
              )}
              <textarea aria-label="코드" spellCheck={false} value={code} onChange={(e) => set(e.target.value)} />
            </div>
          </div>
          <div className="hm-detect">
            <span className={`hm-seg${lang ? '' : ' off'}`} role="radiogroup" aria-label="코드 종류">
              {LANGS.map(([k, label]) => (
                <span
                  key={k}
                  className={lang === k ? 'on' : ''}
                  role="radio"
                  aria-checked={lang === k}
                  tabIndex={0}
                  onClick={() => {
                    setLang(k)
                    setManual(true)
                  }}
                >
                  {label}
                </span>
              ))}
            </span>
            {!lang ? (
              <span>붙여 넣으면 자동으로 감지해요.</span>
            ) : (
              <span>
                <em>{manual ? '직접 고름' : '자동 감지'}</em> · 틀리면 눌러서 바꿀 수 있어요.
              </span>
            )}
          </div>
          <div className="hm-two">
            <div>
              <div className="hm-lab">파일</div>
              <div className="hm-file">
                <button type="button" className="hm-btn" onClick={() => fileRef.current?.click()}>
                  파일 올리기
                </button>
                <input ref={fileRef} type="file" accept=".tsx,.jsx,.html" hidden aria-label="파일 올리기" onChange={(e) => onFile(e.target.files?.[0])} />
                <small>.tsx .jsx .html 하나</small>
              </div>
            </div>
            <div>
              <div className="hm-lab">이름</div>
              <input className="hm-field app-field" aria-label="이름" value={name} placeholder={guess ? `비우면 「${guess}」으로 정해져요` : '비우면 첫 제목에서 정해져요'} onChange={(e) => setName(e.target.value)} />
            </div>
          </div>
        </div>
        <footer>
          <button type="button" className="hm-btn" onClick={onClose}>
            취소
          </button>
          <button type="button" className="hm-btn primary" disabled={!code.trim() || !lang || busy} onClick={() => onImport({ code, lang: lang!, name: name.trim() || guess || '이름 없는 작업' })}>
            {busy ? '검사 중' : '가져오기'}
          </button>
        </footer>
      </section>
    </div>
  )
}
