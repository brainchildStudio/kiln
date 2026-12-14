// 작업대 가운데 캔버스: 판마다 미리보기 틀, 아래 도구 알약(핀, 폭, 화면 모드, 색약 보기, 배율)
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import { t } from '../../i18n'
import { sourceName } from '../../fire/bundle'
import type { Version } from '../../store/db'
import { CVD_KINDS, cvdFilterId, cvdMatrix, type Cvd } from '../../preview/cvd'
import { Frame } from '../Frame'
import { Button, Dot, sevOfScore } from '../kit'
import { Icon } from '../icons'
import type { Theme } from '../measureView'

export const GAP = 40
const WIDTHS = [390, 768, 1280]
const CVD_LABEL = { none: 'wk.cvdNone', protan: 'wk.cvdProtan', deutan: 'wk.cvdDeutan', tritan: 'wk.cvdTritan', gray: 'wk.cvdGray' } as const

export type FrameProps = ComponentProps<typeof Frame>

// 색약 보기 필터 정의. 미리보기 iframe 의 CSS filter 가 이름으로 가리킨다
export function CvdDefs() {
  return (
    <svg className="k-cvd-defs" aria-hidden="true" focusable="false">
      <defs>
        {CVD_KINDS.filter((x) => x !== 'none').map((x) => (
          <filter key={x} id={cvdFilterId(x)} colorInterpolationFilters="linearRGB">
            <feColorMatrix type="matrix" values={cvdMatrix(x)!} />
          </filter>
        ))}
      </defs>
    </svg>
  )
}

export function useCanvasWidth() {
  // 콜백 ref: 캔버스는 작업을 읽은 뒤에야 그려지므로 그때 붙여서 잰다
  const [el, setEl] = useState<HTMLElement | null>(null)
  const [w, setW] = useState(900)
  useEffect(() => {
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
  }, [el])
  return [setEl, w] as const
}

export function WidthSeg({ width, onChange }: { width: number; onChange: (w: number) => void }) {
  return (
    <div className="k-seg" role="group" aria-label={t('wk.width')}>
      {WIDTHS.map((x) => (
        <button key={x} type="button" className={width === x ? 'is-on' : ''} aria-pressed={width === x} onClick={() => onChange(x)}>
          <span className="k-m">{x}</span>
        </button>
      ))}
    </div>
  )
}

interface FramesProps {
  shown: Version[]
  curId: string
  /** 다시 재기 횟수. 바뀌면 지금 판의 틀을 새로 그린다 */
  remeasure: number
  zoom: number
  widthOf: (vid: string) => number
  onWidth: (vid: string, w: number) => void
  onFork: () => void
  onUse: (v: Version) => void
  /** 판 하나의 미리보기 틀 속성(폭과 판은 여기서 채운다) */
  frameOf: (v: Version) => Omit<FrameProps, 'version' | 'width'>
}

export function CanvasFrames({ shown, curId, remeasure, zoom, widthOf, onWidth, onFork, onUse, frameOf }: FramesProps) {
  const side = shown.length > 1
  return (
    <div className="k-scroll">
      <div className="k-frames" style={{ zoom, gap: GAP }}>
        {shown.map((v) => (
          <section key={v.id === curId ? `${v.id}:${remeasure}` : v.id} className="k-frame-wrap" style={{ width: widthOf(v.id) }}>
            <div className="k-fhead">
              <Dot sev={sevOfScore(v.score)} />
              <b>{sourceName(v.source)}</b>
              <span className="k-m">{t('st.score', { n: v.score })}</span>
              <span className="k-m">{widthOf(v.id)}</span>
              {v.meta && (
                <span className="k-m" title={t('wk.usage', { model: v.meta.model, n: v.meta.tokens })}>
                  {t('wk.sec', { n: (v.meta.ms / 1000).toFixed(1) })}
                </span>
              )}
              {v.source === 'fired' && <span className="k-chip">{t('wk.readonly')}</span>}
              <span className="k-grow" />
              {v.source === 'fired' && (
                <Button small onClick={onFork}>
                  {t('wk.forkHere')}
                </Button>
              )}
              {side && (
                <>
                  <Button small onClick={() => onUse(v)}>
                    {t('wk.useThis')}
                  </Button>
                  <WidthSeg width={widthOf(v.id)} onChange={(w) => onWidth(v.id, w)} />
                </>
              )}
            </div>
            <div className="k-frame">
              <Frame version={v} width={widthOf(v.id)} {...frameOf(v)} />
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

interface PillProps {
  pins: boolean
  onPins: (on: boolean) => void
  pinCount: number
  /** 판 하나만 볼 때의 폭 고르기. 나란히 볼 때는 틀마다 있어서 비운다 */
  sizer: ReactNode
  theme: Theme
  onTheme: (x: Theme) => void
  cvd: Cvd
  onCvd: (x: Cvd) => void
  zoom: number
}

export function CanvasPill({ pins, onPins, pinCount, sizer, theme, onTheme, cvd, onCvd, zoom }: PillProps) {
  return (
    <div className="k-pill" role="toolbar" aria-label={t('wk.canvasTools')}>
      <button type="button" className={`k-pb2 ${pins ? 'is-on' : ''}`} aria-pressed={pins} onClick={() => onPins(!pins)}>
        <Icon name="pin" />
        {t('wk.pins')} <span className="k-m">{pinCount}</span>
      </button>
      {sizer && (
        <>
          <i className="k-psep" />
          {sizer}
        </>
      )}
      <i className="k-psep" />
      <div className="k-seg" role="group" aria-label={t('wk.theme')}>
        {(['light', 'dark'] as const).map((x) => (
          <button key={x} type="button" className={theme === x ? 'is-on' : ''} aria-pressed={theme === x} onClick={() => onTheme(x)}>
            {t(x === 'light' ? 'wk.themeLight' : 'wk.themeDark')}
          </button>
        ))}
      </div>
      <i className="k-psep" />
      <select className={`k-cvd ${cvd !== 'none' ? 'is-on' : ''}`} aria-label={t('wk.cvd')} title={t('wk.cvd')} value={cvd} onChange={(e) => onCvd(e.target.value as Cvd)}>
        {CVD_KINDS.map((x) => (
          <option key={x} value={x}>
            {t(CVD_LABEL[x])}
          </option>
        ))}
      </select>
      <i className="k-psep" />
      <span className="k-zoom k-m">{Math.round(zoom * 100)}%</span>
      <i className="k-psep" />
      <span className="k-legend">
        <span>
          <Dot sev="err" />
          {t('wk.mustFix')}
        </span>
        <span>
          <Dot sev="warn" />
          {t('wk.review')}
        </span>
      </span>
    </div>
  )
}
