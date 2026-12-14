// 작업대 왼쪽 패널: 판 목록, 더 가져오기, 스타일 요약
import { t } from '../../i18n'
import { Link } from '../../router'
import { sourceName } from '../../fire/bundle'
import type { Version } from '../../store/db'
import { colorsOf, type ResolvedStyle } from '../../store/projects'
import { openFindings } from '../../store/exceptions'
import { isProtected } from '../../store/works'
import { IMPORT_SOURCES, type ImportSource } from '../benches'
import { Icon, type IconName } from '../icons'
import { Dot, Panel, Switch, sevOfScore } from '../kit'
import { ago } from '../time'

const ICON: Record<Version['source'], IconName> = { original: 'clip', autofix: 'wand', 'lane:claude': 'spark', 'lane:gpt': 'spark', manual: 'code', fired: 'flame', image: 'eye', site: 'search' }

const depthOf = (v: Version, byId: Map<string, Version>) => {
  let d = 0
  for (let p = v.parentId ? byId.get(v.parentId) : undefined; p; p = p.parentId ? byId.get(p.parentId) : undefined) d++
  return d
}

interface VersionsProps {
  versions: Version[]
  byId: Map<string, Version>
  curId: string
  /** 캔버스에 나란히 놓인 판(둘 이상일 때만 표시) */
  view: string[]
  side: boolean
  onPick: (v: Version, multi: boolean) => void
  onDelete: (v: Version) => void
}

export function VersionsPanel({ versions, byId, curId, view, side, onPick, onDelete }: VersionsProps) {
  return (
    <Panel title={t('wk.versions')} icon="layers" count={versions.length} className="k-boards">
      <div className="k-pb">
        <ul className="k-vlist">
          {versions.map((v) => {
            const depth = depthOf(v, byId)
            const vo = openFindings(v)
            const ve = vo.filter((f) => f.severity === 'error').length
            return (
              <li
                key={v.id}
                className={`k-vitem ${curId === v.id ? 'is-cur' : ''} ${depth > 0 ? 'is-child' : ''}`}
                style={{ marginLeft: depth > 0 ? 12 + (depth - 1) * 10 : 0 }}
                onClick={(e) => onPick(v, e.shiftKey)}
                role="button"
                tabIndex={0}
                aria-label={t('wk.vLabel', { name: sourceName(v.source), n: v.score })}
                onKeyDown={(e) => e.key === 'Enter' && onPick(v, e.shiftKey)}
              >
                <div className="k-vl1">
                  <Dot sev={sevOfScore(v.score)} />
                  <span className="k-vname">{sourceName(v.source)}</span>
                  {side && view.includes(v.id) && <span className="k-onc" title={t('wk.onCanvas')} />}
                  <span className="k-vscore k-m">
                    {v.score}
                    <small>{t('hm.pts')}</small>
                  </span>
                </div>
                <div className="k-vl2">
                  <span className={`k-src is-${v.source}`}>
                    <Icon name={ICON[v.source]} size="s" />
                  </span>
                  <span className="k-sub">
                    {t('wk.issues')} <b className="k-m">{vo.length}</b>
                    {vo.length > 0 && (
                      <>
                        <Dot sev="err" />
                        <span className="k-m">{ve}</span>
                        <Dot sev="warn" />
                        <span className="k-m">{vo.length - ve}</span>
                      </>
                    )}
                  </span>
                  <span className="k-t">{ago(v.createdAt)}</span>
                  {isProtected(v, versions) ? (
                    v.source === 'fired' ? <Icon name="lock" size="xs" className="k-lockic" /> : null
                  ) : (
                    <button
                      type="button"
                      className="k-vdel"
                      aria-label={t('wk.vDelLabel', { name: sourceName(v.source), n: v.score })}
                      title={t('wk.vDel')}
                      onClick={(e) => {
                        e.stopPropagation()
                        onDelete(v)
                      }}
                    >
                      <Icon name="close" size="xs" />
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <p className="k-hint">
          <span className="k-kbd">Shift</span>
          {t('wk.shiftHint')}
        </p>
      </div>
    </Panel>
  )
}

export function ImportPanel({ onOpen }: { onOpen: (src: ImportSource['key']) => void }) {
  return (
    <Panel title={t('wk.importMore')} icon="plus" className="k-impanel">
      <ul className="k-wk-imp" aria-label={t('wk.importWays')}>
        {IMPORT_SOURCES.map((o) => (
          <li key={o.key}>
            <button type="button" className={o.ready ? '' : 'is-soon'} aria-disabled={!o.ready} onClick={() => (o.ready ? onOpen(o.key) : undefined)}>
              <Icon name={o.icon} />
              {o.label}
              {!o.ready && <i>{t('c.soon')}</i>}
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

interface StyleProps {
  style: ResolvedStyle
  /** 스타일 화면(편집은 거기서만)으로 가는 프로젝트 번호 */
  projectId?: string
  previewCss: string
  exceptions: number
  pins: boolean
  onPins: (on: boolean) => void
}

export function StylePanel({ style, projectId, previewCss, exceptions, pins, onPins }: StyleProps) {
  return (
    <Panel title={t('pj.style')} icon="sliders" className="k-base" right={
        <>
          <span className="k-chip">{style.name}</span>
          {projectId && (
            <Link to={`/p/${projectId}/style`} className="k-btn is-sm" aria-label={t('pj.styleEditOf', { name: style.name })}>
              {t('pj.styleEdit')}
            </Link>
          )}
        </>
      }>
      <div className="k-pb">
        <div className="k-sy-strip" aria-hidden="true">
          {colorsOf(previewCss).map((c, i) => (
            <i key={i} style={{ background: c }} />
          ))}
        </div>
        <div className="k-field">
          {t('pj.color')}
          <span className="k-val k-m">{style.colors.length}</span>
        </div>
        <div className="k-field">
          {t('pj.rules')}
          <span className="k-val k-m">{style.rules.length}</span>
        </div>
        <div className="k-field">
          {t('wk.exceptions')}
          <span className="k-val k-m">{exceptions}</span>
        </div>
        <div className="k-sec">{t('sb.preview')}</div>
        <div className="k-field">
          {t('wk.showPins')}
          <span className="k-val">
            <Switch on={pins} onChange={onPins} label={t('wk.showPins')} />
          </span>
        </div>
      </div>
    </Panel>
  )
}
