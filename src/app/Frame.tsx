import { useEffect, useRef, useState } from 'react'
import { analyzeCode } from '../lint/client'
import type { Analysis, Finding } from '../lint/analyze'
import { buildPreview, type Built } from '../preview/srcdoc'
import type { Version } from '../store/db'
import { openFindings } from '../store/exceptions'
import { Icon } from './icons'
import { Button } from './kit'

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
  /** 오른쪽 검사 목록에서 펼친 규칙. 그 규칙의 핀만 번호로 보이고 나머지는 점 */
  openRule?: string
  onPin: (n: number) => void
  onShowCode: () => void
}

// 샌드박스 iframe(allow-scripts 만, 부모 origin 접근 없음). 핀은 iframe 위에 겹친 층에 그린다
export function Frame({ version, width, pins, focus, openRule, onPin, onShowCode }: Props) {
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
      <div className="k-perr" role="alert">
        <b>
          <Icon name="alert" size="s" />
          미리보기 오류
        </b>
        <p>{error.message}{error.line ? ` (${error.line}행)` : ''}</p>
        <Button small onClick={onShowCode}>
          코드 보기
        </Button>
      </div>
    )
  }
  if (!built || !built.ok) {
    return (
      <div className="k-perr is-wait">
        <p>그리는 중</p>
      </div>
    )
  }

  const byEl = new Map<number, Finding[]>()
  for (const f of openFindings(version)) if (f.el !== null) byEl.set(f.el, [...(byEl.get(f.el) ?? []), f])
  const h = Math.max(report?.height ?? 0, 400)
  const focused = focus === null ? undefined : openFindings(version).find((f) => f.n === focus)
  const fr = focused && focused.el !== null ? report?.rects[focused.el] : undefined
  return (
    <div className="k-ifwrap" style={{ width, height: h }}>
      <iframe ref={ref} title={`${version.id} 미리보기`} sandbox="allow-scripts" srcDoc={built.srcdoc} style={{ width: '100%', height: h }} />
      {pins && report && (
        <div className={`k-pinlayer ${focus !== null ? 'has-focus' : ''}`}>
          {pins && fr && (
            <>
              <div className="k-outline" style={{ left: fr[0] - 3, top: fr[1] - 3, width: fr[2] + 6, height: fr[3] + 6 }} />
              <div className="k-dim" style={fr[1] < 28 ? { left: Math.max(fr[0] - 3, 2), top: fr[1] + fr[3] + 8, transform: 'none', margin: 0 } : { left: Math.max(fr[0] - 3, 2), top: fr[1] - 3 }}>
                {fr[2]} × {fr[3]}
              </div>
            </>
          )}
          {[...byEl].map(([el, fs]) => {
            const r = report.rects[el]
            if (!r) return null
            return (
              <div key={el} className="k-pins" style={{ right: Math.max(width - (r[0] + r[2]) - 6, 2), top: Math.max(r[1] - 8, 2) }}>
                {fs.map((f) => (
                  <button
                    key={f.n}
                    type="button"
                    aria-label={`위반 ${f.n}`}
                    className={`k-pin ${f.severity === 'error' ? 'is-err' : 'is-warn'} ${focus === f.n ? 'is-focus' : f.ruleId === openRule ? '' : 'is-dot'}`}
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
