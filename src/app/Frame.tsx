import { useEffect, useRef, useState } from 'react'
import { analyzeCode } from '../lint/client'
import type { Analysis, Finding } from '../lint/analyze'
import { buildPreview, type Built } from '../preview/srcdoc'
import type { Version } from '../store/db'
import { openFindings } from '../store/exceptions'

interface Report {
  rects: Record<string, [number, number, number, number]>
  height: number
}

const cache = new Map<string, Promise<Analysis>>()
// 판 코드는 판 id 로 한 번만 분석한다(미리보기용 요소 번호는 코드에서 다시 만든다)
export const analysisOf = (v: Version) => {
  let p = cache.get(v.id)
  if (!p) cache.set(v.id, (p = analyzeCode(v.lang, v.code)))
  return p
}

interface Props {
  version: Version
  width: number
  pins: boolean
  focus: number | null
  onPin: (n: number) => void
  onShowCode: () => void
}

// 샌드박스 iframe(allow-scripts 만, 부모 origin 접근 없음). 핀은 iframe 위에 겹친 층에 그린다
export function Frame({ version, width, pins, focus, onPin, onShowCode }: Props) {
  const [built, setBuilt] = useState<Built | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [runError, setRunError] = useState<string | null>(null)
  const ref = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    let dead = false
    setBuilt(null)
    setReport(null)
    setRunError(null)
    analysisOf(version)
      .then((a) => buildPreview(version.lang, a))
      .then((b) => !dead && setBuilt(b))
      .catch((e) => !dead && setBuilt({ ok: false, message: String(e) }))
    return () => {
      dead = true
    }
  }, [version.id])  // 예외만 바뀌면 미리보기는 다시 그리지 않는다

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow || !e.data?.kiln) return
      if (e.data.type === 'rects') setReport({ rects: e.data.rects, height: e.data.height })
      else if (e.data.type === 'error') setRunError(e.data.message)
    }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])

  const error = built && !built.ok ? built : runError ? { message: runError, line: undefined } : null
  if (error) {
    return (
      <div className="wk-perr" role="alert">
        <b>미리보기 오류</b>
        <p>{error.message}{error.line ? ` (${error.line}행)` : ''}</p>
        <button type="button" className="wk-btn is-sm" onClick={onShowCode}>
          코드 보기
        </button>
      </div>
    )
  }
  if (!built || !built.ok) {
    return (
      <div className="wk-perr is-wait">
        <p>그리는 중</p>
      </div>
    )
  }

  const byEl = new Map<number, Finding[]>()
  for (const f of openFindings(version)) if (f.el !== null) byEl.set(f.el, [...(byEl.get(f.el) ?? []), f])
  const h = Math.max(report?.height ?? 0, 400)
  return (
    <div className="app-ifwrap" style={{ width: width - 2, height: h }}>
      <iframe ref={ref} title={`${version.id} 미리보기`} sandbox="allow-scripts" srcDoc={built.srcdoc} style={{ width: '100%', height: h }} />
      {pins && report && (
        <div className="app-pinlayer">
          {[...byEl].map(([el, fs]) => {
            const r = report.rects[el]
            if (!r) return null
            return (
              <div key={el} className="wk-pins" style={{ left: r[0] + 2, top: Math.max(r[1] - 8, 0) }}>
                {fs.map((f) => (
                  <button
                    key={f.n}
                    type="button"
                    aria-label={`위반 ${f.n}`}
                    className={`wk-pin ${f.severity === 'error' ? 'is-err' : 'is-warn'} ${focus === f.n ? 'is-focus' : ''}`}
                    data-pin={f.n}
                    onClick={() => onPin(f.n)}
                  >
                    {f.n}
                  </button>
                ))}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
