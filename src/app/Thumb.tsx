import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { PREVIEW_SANDBOX } from './sandbox'

// 동시에 떠 있을 수 있는 미리보기 프레임 수. 프레임마다 작은 페이지 하나를 돌리므로 카드가 많아도 이 수까지만 띄운다
// (이전 사이드 프로젝트 스튜디오의 목록 썸네일 방식을 옮김: 보이는 동안만, 동시에 몇 개까지)
const MAX_LIVE = 6
const live = new Set<symbol>()
const waiting: symbol[] = []
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l))
const release = (key: symbol) => {
  live.delete(key)
  const at = waiting.indexOf(key)
  if (at >= 0) waiting.splice(at, 1)
  while (live.size < MAX_LIVE && waiting.length) live.add(waiting.shift()!)
  notify()
}

/** 화면에 보이는 동안만 프레임 자리(최대 MAX_LIVE)를 얻는다. 보이지 않게 되면 돌려준다 */
function useLiveSlot(visible: boolean): boolean {
  const [key] = useState(() => Symbol('thumb'))
  useEffect(() => {
    if (!visible) return
    if (live.size < MAX_LIVE) live.add(key)
    else waiting.push(key)
    notify()
    return () => release(key)
  }, [visible, key])
  return useSyncExternalStore(subscribe, () => live.has(key)) && visible
}

// 실제 작업 코드로 만든 미리보기. 화면에 들어오면 한 번 만들고(만든 결과는 보관), 프레임은 보이는 동안 자리를 얻었을 때만 띄운다.
// 못 만들면 언어 표시만 남긴다. 샌드박스 iframe 은 클릭을 받지 않는다
export function Thumb({ lang, code, scale = 0.5, label = true, locked = false }: { lang: 'react' | 'html'; code: string; scale?: number; label?: boolean; locked?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [seen, setSeen] = useState(false)
  const [doc, setDoc] = useState<string | null>(null)
  const slot = useLiveSlot(visible)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      if (!e) return
      setVisible(e.isIntersecting)
      if (e.isIntersecting) setSeen(true)
    }, { rootMargin: '120px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!seen) return
    let dead = false
    // 점검기(worker)와 미리보기 조립은 카드가 화면에 들어온 뒤에만 받는다. 홈 첫 번들에는 넣지 않는다
    Promise.all([import('../lint/client'), import('../preview/srcdoc')])
      .then(async ([{ analyzeCode }, { buildPreview }]) => buildPreview(lang, await analyzeCode(lang, code), undefined, undefined, undefined, locked))
      .then((b) => !dead && b.ok && setDoc(b.srcdoc))
      .catch(() => {})
    return () => {
      dead = true
    }
  }, [seen, lang, code, locked])
  return (
    <div ref={box} className="k-hm-thumb" style={{ ['--s' as string]: scale }}>
      {label && <span className="k-hm-lang k-m">{lang === 'html' ? 'HTML' : 'React'}</span>}
      {doc && slot && (
        <div className="k-hm-ph">
          <iframe title="" aria-hidden tabIndex={-1} sandbox={PREVIEW_SANDBOX} srcDoc={doc} />
        </div>
      )}
    </div>
  )
}
