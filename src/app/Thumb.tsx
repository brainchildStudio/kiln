import { useEffect, useRef, useState } from 'react'
import { analyzeCode } from '../lint/client'
import { buildPreview } from '../preview/srcdoc'

// 실제 작업 코드로 만든 미리보기. 보일 때 한 번만 만들고, 못 만들면 언어 표시만 남긴다. 샌드박스 iframe 은 클릭을 받지 않는다
export function Thumb({ lang, code, scale = 0.5, label = true }: { lang: 'react' | 'html'; code: string; scale?: number; label?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  const [doc, setDoc] = useState<string | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el || seen) return
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setSeen(true), { rootMargin: '120px' })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  useEffect(() => {
    if (!seen) return
    let dead = false
    analyzeCode(lang, code)
      .then((a) => buildPreview(lang, a))
      .then((b) => !dead && b.ok && setDoc(b.srcdoc))
      .catch(() => {})
    return () => {
      dead = true
    }
  }, [seen, lang, code])
  return (
    <div ref={box} className="k-hm-thumb" style={{ ['--s' as string]: scale }}>
      {label && <span className="k-hm-lang k-m">{lang === 'html' ? 'HTML' : 'React'}</span>}
      {doc && (
        <div className="k-hm-ph">
          <iframe title="" aria-hidden tabIndex={-1} sandbox="allow-scripts" srcDoc={doc} />
        </div>
      )}
    </div>
  )
}
