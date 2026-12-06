import { useEffect, useRef, useState } from 'react'
import { analyzeCode } from '../lint/client'
import type { Analysis } from '../lint/analyze'
import { buildPreview, type Built } from '../preview/srcdoc'
import type { Version } from '../store/db'
import { openFindings } from '../store/exceptions'
import { t } from '../i18n'
import { Icon } from './icons'
import { Button } from './kit'
import { clusterPins, placePins } from './pins'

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
  /** 프로젝트 스타일 기준의 토큰 CSS. 바뀌면 미리보기는 다시 그리지 않고 토큰만 갈아 끼운다 */
  tokensCss?: string
  onPin: (n: number) => void
  onShowCode: () => void
}

// 샌드박스 iframe(allow-scripts 만, 부모 origin 접근 없음). 핀은 iframe 위에 겹친 층에 그린다
export function Frame({ version, width, pins, focus, openRule, tokensCss, onPin, onShowCode }: Props) {
  const [built, setBuilt] = useState<Built | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [runError, setRunError] = useState<string | null>(null)
  const ref = useRef<HTMLIFrameElement>(null)
  const cssRef = useRef(tokensCss)
  cssRef.current = tokensCss
  const appliedRef = useRef(tokensCss)

  useEffect(() => {
    let dead = false
    setBuilt(null)
    setReport(null)
    setRunError(null)
    analysisOf(version)
      .then((a) => {
        appliedRef.current = cssRef.current
        return buildPreview(version.lang, a, undefined, cssRef.current)
      })
      .then((b) => !dead && setBuilt(b))
      .catch((e) => !dead && setBuilt({ ok: false, message: String(e) }))
    return () => {
      dead = true
    }
  }, [version.id])  // 예외만 바뀌면 미리보기는 다시 그리지 않는다

  const sendTokens = () => {
    if (cssRef.current === undefined || cssRef.current === appliedRef.current) return
    appliedRef.current = cssRef.current
    ref.current?.contentWindow?.postMessage({ kiln: 'tokens', css: cssRef.current }, '*')
  }
  useEffect(sendTokens, [tokensCss])

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow || !e.data?.kiln) return
      if (e.data.type === 'rects') sendTokens()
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
          {t('frame.fail')}
        </b>
        <p>{error.message}{error.line ? t('frame.line', { n: error.line }) : ''}</p>
        <Button small onClick={onShowCode}>
          {t('frame.code')}
        </Button>
      </div>
    )
  }
  if (!built || !built.ok) {
    return (
      <div className="k-perr is-wait">
        <p>{t('frame.wait')}</p>
      </div>
    )
  }

  const h = Math.max(report?.height ?? 0, 400)
  const placed = report ? placePins(clusterPins(openFindings(version), report.rects, focus, openRule), width, h) : []
  const focused = focus === null ? undefined : openFindings(version).find((f) => f.n === focus)
  const fr = focused && focused.el !== null ? report?.rects[focused.el] : undefined
  return (
    <div className="k-ifwrap" style={{ width, height: h }}>
      <iframe ref={ref} title={t('frame.title', { id: version.id })} sandbox="allow-scripts" srcDoc={built.srcdoc} style={{ width: '100%', height: h }} />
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
          {placed.map((c) => {
            const f = c.rep
            const extra = c.members.length - 1
            const inCluster = focus !== null && c.members.some((m) => m.n === focus)
            const numbered = inCluster || c.members.some((m) => m.ruleId === openRule)
            // 초점이 이 무더기에 있으면 다시 누를 때 다음 위반으로, 아니면 대표 위반으로
            const next = inCluster ? c.members[(c.members.findIndex((m) => m.n === focus) + 1) % c.members.length] : f
            return (
              <button
                key={c.key}
                type="button"
                aria-label={extra > 0 ? t('frame.pinMore', { n: f.n, k: extra }) : t('frame.pin', { n: f.n })}
                className={`k-pin ${f.severity === 'error' ? 'is-err' : 'is-warn'} ${inCluster ? 'is-focus' : numbered ? '' : 'is-dot'} ${c.side === 'left' ? 'is-left' : ''}`}
                style={{ left: c.x, top: c.y, width: c.w, height: c.h }}
                data-pin={f.n}
                data-count={c.members.length}
                onClick={() => onPin(next.n)}
              >
                <span className="k-pin-n">{f.n}</span>
                {extra > 0 && numbered && <span className="k-pin-more">+{extra}</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
