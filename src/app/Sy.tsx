// 스타일 편집: 다이얼 다섯과 대비 자동 고침, 내보내기. 편집은 프로젝트 스타일 화면(Sb) 한 곳에서만 한다. 값은 그 화면이 쥐고, 여기는 보여 주고 알린다.
import { useMemo, useRef, useState } from 'react'
import { strToU8, zipSync } from 'fflate'
import { t } from '../i18n'
import { DIAL_RANGE, EXPORT_FILES, exportsOf, type ExportKind, type StyleDials } from '../profile/style'
import { checkDesignMd } from '../profile/exportFormats'
import { encodeStyle } from '../profile/styleCode'
import { Icon } from './icons'
import { Button, Seg, Switch } from './kit'
import './sy.css'

export interface StyleTabProps {
  dials: StyleDials
  onChange: (next: StyleDials) => void
  accent: string
  edited: boolean
  saving: boolean
  onReset: () => void
  onSave: () => void
  /** 엔진이 대비를 맞추려고 고친 토큰 수 */
  fixed: number
}

function Dial({ id, name, tag, value, min, max, onChange, label }: { id: string; name: string; tag: string; value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="k-sy-dial">
      <div className="k-sy-dh">
        <label htmlFor={`sy-${id}`}>{name}</label>
        <small className="k-m k-sy-tag">{tag}</small>
        <span className="k-m k-sy-v">{label}</span>
      </div>
      <input id={`sy-${id}`} className={`k-sy-range ${id === 'hue' ? 'is-hue' : ''}`} type="range" min={min} max={max} step={1} value={value} aria-label={t('sy.dial', { name })} data-testid={`dial-${id}`} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  )
}

export function StyleTab({ dials, onChange, accent, edited, saving, onReset, onSave, fixed }: StyleTabProps) {
  const [kind, setKind] = useState<ExportKind>('css')
  const [copied, setCopied] = useState(false)
  const timer = useRef<number>(0)
  const files = useMemo(() => exportsOf(dials, accent), [dials, accent])
  const issues = useMemo(() => checkDesignMd(files.md), [files])
  const set = (p: Partial<StyleDials>) => onChange({ ...dials, ...p })
  const R = DIAL_RANGE
  const motionLabel = { off: t('sy.off'), calm: t('sy.calm'), lively: t('sy.lively') }

  const styleCode = encodeStyle(dials, accent)
  const [codeCopied, setCodeCopied] = useState(false)
  const copyText = async (text: string, done: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      /* 클립보드 권한이 없으면 표시만 */
    }
    done(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => done(false), 1200)
  }
  const copy = () => copyText(files[kind], setCopied)
  const downloadAll = () => {
    const zip = zipSync(Object.fromEntries((Object.keys(EXPORT_FILES) as ExportKind[]).map((k) => [EXPORT_FILES[k], strToU8(files[k])])))
    const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'kiln-style.zip'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 10000)
  }

  return (
    <>
      <div className="k-rbody k-sy">
        <Dial id="hue" name={t('sy.hue')} tag="accent.hue" min={R.hue[0]} max={R.hue[1]} value={dials.hue} onChange={(hue) => set({ hue })} label={`${dials.hue}°`} />
        <Dial id="radius" name={t('sy.radius')} tag="radius" min={R.radius[0]} max={R.radius[1]} value={dials.radius} onChange={(radius) => set({ radius })} label={`${dials.radius}px`} />
        <Dial id="scale" name={t('sy.scale')} tag="scale" min={R.scale[0]} max={R.scale[1]} value={dials.scale} onChange={(scale) => set({ scale })} label={`${dials.scale}%`} />
        <Dial id="unit" name={t('sy.unit')} tag="space.unit" min={R.unit[0]} max={R.unit[1]} value={dials.unit} onChange={(unit) => set({ unit })} label={`${dials.unit}px`} />
        <div className="k-sy-dial">
          <div className="k-sy-dh">
            <span>{t('sy.motion')}</span>
            <small className="k-m k-sy-tag">motion.level</small>
            <span className="k-m k-sy-v">{motionLabel[dials.motion]}</span>
          </div>
          <Seg label={t('sy.motion')} value={dials.motion} onChange={(motion) => set({ motion })} options={(['off', 'calm', 'lively'] as const).map((m) => ({ value: m, label: motionLabel[m] }))} />
        </div>
        <div className="k-sy-dial k-sy-fix">
          <div>
            <div className="k-sy-dh">
              <span>{t('sy.fix')}</span>
            </div>
            <p className="k-m k-sy-note">{dials.fix ? t('sy.fixOn', { n: fixed }) : t('sy.fixOff')}</p>
          </div>
          <Switch on={dials.fix} onChange={(fix) => set({ fix })} label={t('sy.fix')} />
        </div>

        <details className="k-sy-export" data-testid="sy-export">
        <summary>{t('sy.export')}</summary>
        <div className="k-sy-tabs" role="tablist" aria-label={t('sy.exportFiles')}>
          {(Object.keys(EXPORT_FILES) as ExportKind[]).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} className={`k-m ${kind === k ? 'is-on' : ''}`} onClick={() => setKind(k)}>
              {EXPORT_FILES[k]}
            </button>
          ))}
        </div>
        <pre className="k-sy-code k-m" tabIndex={0} data-testid="sy-code">
          {files[kind]}
        </pre>
        {kind === 'json' && <p className="k-m k-sy-note">{t('sy.dtcg')}</p>}
        <p className={`k-m k-sy-note ${issues.length ? 'is-warn' : ''}`} data-testid="sy-check">
          {issues.length ? t('sy.checkBad', { n: issues.length, first: issues[0].detail }) : t('sy.checkOk')}
        </p>
        <div className="k-sy-actions">
          <Button small icon={copied ? 'check' : 'copy'} onClick={copy}>
            {copied ? t('pn.copied') : t('pn.copy')}
          </Button>
          <Button small variant="primary" icon="download" onClick={downloadAll}>
            {t('sy.allFiles')}
          </Button>
        </div>
        <div className="k-sec k-sy-sec">{t('sy.figma')}</div>
        <div className="k-sy-fcode">
          <code className="k-m" data-testid="sy-style-code">
            {styleCode}
          </code>
          <Button small icon={codeCopied ? 'check' : 'copy'} onClick={() => copyText(styleCode, setCodeCopied)}>
            {codeCopied ? t('pn.copied') : t('pn.copy')}
          </Button>
        </div>
        <p className="k-m k-sy-note">{t('sy.figmaHint')}</p>
        </details>
      </div>
      <div className="k-sy-foot">
        <span className="k-m k-sy-state">{edited ? t('sy.edited') : t('sy.saved')}</span>
        <span className="k-grow" />
        <Button small disabled={!edited || saving} onClick={onReset}>
          {t('sy.reset')}
        </Button>
        <Button small variant="primary" disabled={!edited || saving} onClick={onSave}>
          {saving ? t('sy.saving') : t('sy.save')}
        </Button>
      </div>
    </>
  )
}

/** 왼쪽 아래 「AI 에이전트에서 쓰기」 카드. 둘 다 준비 중 */
export function AgentsCard({ dials }: { dials: StyleDials }) {
  const rows = [
    { name: t('sy.mcp'), body: t('sy.mcpBody'), icon: 'link' as const },
    { name: t('sy.skill'), body: t('sy.skillBody'), icon: 'code' as const },
  ]
  return (
    <div className="k-pb k-sy-agents">
      {rows.map((r) => (
        <div key={r.name} className="k-sy-ag is-soon" aria-disabled="true">
          <Icon name={r.icon} />
          <span>
            <b>{r.name}</b>
            <small>{r.body}</small>
          </span>
          <i>{t('sy.soon')}</i>
        </div>
      ))}
      <p className="k-sy-same k-m">{t('sy.same', { hue: dials.hue, radius: dials.radius, scale: dials.scale, unit: dials.unit })}</p>
    </div>
  )
}
