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
import type { AuditItem, AuditReport, ContrastLevel } from '../preview/measure'
import { cvdFilter, type Cvd } from '../preview/cvd'
import type { TryEdit } from './fixPick'
import type { StyleSamples } from '../profile/read'
import { itemKey, type Theme } from './measureView'
import { cleanAudit, cleanError, cleanRects, cleanSamples } from './frameMsg'
import { PreviewBoundary } from './PreviewBoundary'
import { PREVIEW_SANDBOX } from './sandbox'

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
  /** 주소로 가져온 판(work.sourceUrl). 미리보기 문서 앞에 스크립트 제한을 붙인다 */
  locked?: boolean
  /** 미리보기 안 화면 모드 */
  theme?: Theme
  /** 렌더 실측의 대비 기준 단계 */
  level?: ContrastLevel
  /** 색약 보기: 미리보기에 씌우는 색 필터(정의는 workbench/Canvas 의 CvdDefs) */
  cvd?: Cvd
  /** 고칠 값 후보를 잠깐 입혀 보는 덮어쓰기. null 이면 원래대로 */
  tryEdit?: TryEdit | null
  /** 렌더 실측이 끝나면 알린다 */
  onAudit?: (r: AuditReport) => void
  /** 처음 그려진 값에서 모은 스타일 측정값(문서마다 한 번) */
  onStyleRead?: (s: StyleSamples) => void
  /** 캔버스에 속이 빈 핀으로 그릴 실측 항목과 점검 목록에서 고른 항목 */
  measured?: AuditItem[]
  measuredFocus?: string | null
  onMeasuredPin?: (key: string) => void
  onPin: (n: number) => void
  onShowCode: () => void
}

// 미리보기 쪽 오류(받은 값이 어긋나 그리다 터지는 경우)가 앱 전체를 내리지 않도록 에러 경계로 감싼다. 판이 바뀌면 경계도 새로 시작한다
export function Frame(props: Props) {
  return (
    <PreviewBoundary key={props.version.id}>
      <FrameView {...props} />
    </PreviewBoundary>
  )
}

// 샌드박스 iframe(allow-scripts 만, 부모 origin 접근 없음). 핀은 iframe 위에 겹친 층에 그린다
function FrameView({ version, width, pins, focus, openRule, tokensCss, locked = false, theme = 'light', level = 'AA', cvd = 'none', tryEdit = null, onAudit, onStyleRead, measured = [], measuredFocus = null, onMeasuredPin, onPin, onShowCode }: Props) {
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
        return buildPreview(version.lang, a, undefined, cssRef.current, undefined, locked)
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
  const themeRef = useRef(theme)
  themeRef.current = theme
  const sendTheme = () => ref.current?.contentWindow?.postMessage({ kiln: 'theme', theme: themeRef.current }, '*')
  useEffect(sendTheme, [theme])
  const levelRef = useRef(level)
  levelRef.current = level
  const sendLevel = () => ref.current?.contentWindow?.postMessage({ kiln: 'level', level: levelRef.current }, '*')
  useEffect(sendLevel, [level])
  const tryRef = useRef(tryEdit)
  tryRef.current = tryEdit
  const sendTry = () => ref.current?.contentWindow?.postMessage({ kiln: 'try', ...tryRef.current }, '*')
  useEffect(sendTry, [tryEdit])
  const onAuditRef = useRef(onAudit)
  onAuditRef.current = onAudit
  const onStyleReadRef = useRef(onStyleRead)
  onStyleReadRef.current = onStyleRead

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow || !e.data?.kiln) return
      if (e.data.type === 'rects') {
        sendTokens()
        if (themeRef.current === 'dark') sendTheme()
        if (levelRef.current !== 'AA') sendLevel()
      }
      // iframe 안은 가져온 코드가 도는 곳이라 모양과 길이를 확인한 값만 받는다
      if (e.data.type === 'audit') {
        const r = cleanAudit(e.data)
        if (r) onAuditRef.current?.(r)
      }
      if (e.data.type === 'styleread') {
        const s = cleanSamples(e.data.samples)
        if (s) onStyleReadRef.current?.(s)
      }
      if (e.data.type === 'rects') {
        const r = cleanRects(e.data)
        if (r) setReport(r)
      } else if (e.data.type === 'error') {
        const m = cleanError(e.data.message)
        if (m) setRunError(m)
      }
    }
    window.addEventListener('message', on)
    return () => window.removeEventListener('message', on)
  }, [])

  const error = built && !built.ok ? built : runError ? { message: runError, line: undefined } : null
  // 미리보기 코드가 보낸 글은 앱 문구와 구별되게 라벨 아래 코드체로 보인다
  const fromPreview = !(built && !built.ok) && runError !== null
  if (error) {
    return (
      <div className="k-perr" role="alert">
        <b>
          <Icon name="alert" size="s" />
          {t('frame.fail')}
        </b>
        {fromPreview ? (
          <div className="k-perr-src">
            <small>{t('frame.runErr')}</small>
            <pre>
              <code>{error.message}</code>
            </pre>
          </div>
        ) : (
          <p>{error.message}{error.line ? t('frame.line', { n: error.line }) : ''}</p>
        )}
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
      <iframe ref={ref} title={t('frame.title', { id: version.id })} sandbox={PREVIEW_SANDBOX} srcDoc={built.srcdoc} style={{ width: '100%', height: h, filter: cvdFilter(cvd) }} />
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
          {measured.map((m, i) => {
            const key = itemKey(m)
            const r = m.rect
            const on = measuredFocus === key
            return (
              <button
                key={key}
                type="button"
                aria-label={t('frame.measurePin', { n: i + 1 })}
                className={`k-pin is-measure ${on ? 'is-focus' : ''}`}
                style={{ left: Math.min(Math.max(r[0] + r[2] - 8, 0), Math.max(width - 20, 0)), top: Math.max(r[1] - 8, 0), width: 16, height: 16 }}
                data-measure={key}
                onClick={() => onMeasuredPin?.(key)}
              />
            )
          })}
          {measuredFocus && measured.find((m) => itemKey(m) === measuredFocus) && (() => {
            const m = measured.find((x) => itemKey(x) === measuredFocus)!
            return <div className="k-outline is-measure" style={{ left: m.rect[0] - 3, top: m.rect[1] - 3, width: m.rect[2] + 6, height: m.rect[3] + 6 }} />
          })()}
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
