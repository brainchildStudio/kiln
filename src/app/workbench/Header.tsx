// 작업대 머리: 브랜드, 프로젝트, 단계, 작업 이름, 점수 배지, 굽기 단추
import { useState, type ComponentProps, type ReactNode } from 'react'
import { t } from '../../i18n'
import { Link } from '../../router'
import { sourceName } from '../../fire/bundle'
import type { Project, Version, Work } from '../../store/db'
import { renameWork } from '../../store/works'
import type { AuditReport } from '../../preview/measure'
import { BrandLogo } from '../BrandLogo'
import { Icon } from '../icons'
import { Button, Dot, sevOfScore } from '../kit'

type Sev = ComponentProps<typeof Dot>['sev']

const STEPS = () => [
  [t('hm.step1'), t('hm.step1.body')],
  [t('hm.step2'), t('hm.step2.body')],
  [t('hm.stepFix'), t('hm.stepFix.body')],
  [t('hm.step3'), t('hm.step3.body')],
]

interface HeaderProps {
  menuOpen: boolean
  onMenu: () => void
  project: Project | null
  /** 지금 단계(0 부터, 구운 뒤는 4) */
  step: number
  checkSev: Sev
  work: Work
  onRenamed: (w: Work) => void
  source: Version['source']
  /** 오른쪽 도구 자리: 점수 배지와 굽기 단추 */
  children: ReactNode
}

export function WkHeader({ menuOpen, onMenu, project, step, checkSev, work, onRenamed, source, children }: HeaderProps) {
  const [editing, setEditing] = useState(false)
  return (
    <header className="k-top">
      <button type="button" className="k-mbtn" aria-label={t('wk.mMenu')} aria-expanded={menuOpen} onClick={onMenu}>
        <Icon name="layers" />
      </button>
      <Link to="/" className="k-brand">
        <BrandLogo />
        <span className="k-sr"> {t('wk.home')}</span>
      </Link>
      {project && (
        <Link to={`/p/${project.id}`} className="k-pjchip" aria-label={t('wk.overviewOf', { name: project.name })}>
          <span className="k-pj-av">{[...project.name][0]}</span>
          <b>{project.name}</b>
        </Link>
      )}
      <i className="k-topsep">/</i>
      <ol className="k-steps" aria-label={t('wk.steps')}>
        {STEPS().map(([s, body], i) => (
          <li key={s} title={body} className={`${i < step ? 'is-done' : ''} ${i === Math.min(step, 3) ? 'is-now' : ''}`}>
            <i>{i + 1}</i>
            {s}
          </li>
        ))}
      </ol>
      <div className="k-addr">
        <Dot sev={checkSev} />
        <div className="k-path">
          {editing ? (
            <input
              className="k-name k-rename"
              aria-label={t('wk.workName')}
              defaultValue={work.name}
              autoFocus
              onBlur={async (e) => {
                const v = e.target.value.trim()
                setEditing(false)
                if (v && v !== work.name) onRenamed(await renameWork(work, v))
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          ) : (
            <button type="button" className="k-name k-namebtn" title={t('c.rename')} onClick={() => setEditing(true)}>
              {work.name}
            </button>
          )}
          <span>/</span>
          <span>{sourceName(source)}</span>
        </div>
      </div>
      <div className="k-right-tools">{children}</div>
    </header>
  )
}

interface BadgeProps {
  /** 주소·Figma 로 만든 작업이면 일치율이 주 숫자 */
  isUrl: boolean
  match: number | null | undefined
  audit: AuditReport | undefined
  /** 점수와 예외를 읽는 판(편집 중이면 편집값으로 다시 잰 판) */
  version: Version
  open: number
  errors: number
}

export function ScoreBadge({ isUrl, match, audit, version, open, errors }: BadgeProps) {
  return (
    <div className="k-badge">
      {isUrl ? (
        // 주소·Figma 로 만든 작업은 비교 일치율이 주 숫자, 화면 점검 건수는 보조
        <>
          <span>
            {t('wk.match')} <b className={`k-m is-${match != null ? sevOfScore(match) : 'warn'}`}>{match != null ? `${match}%` : '-'}</b>
          </span>
          <span className="k-badge-sub">{audit ? t('cmp.issues', { n: audit.items.length }) : t('cmp.auditWait')}</span>
        </>
      ) : (
        <span>
          {t('wk.score')} <b className={`k-m is-${sevOfScore(version.score)}`}>{version.score}</b>
        </span>
      )}
      {/* 예외로 둔 것이 있으면 점수가 그만큼 후해졌다는 걸 점수 바로 옆에 같이 보인다 */}
      {version.exceptions.length > 0 && (
        <span title={t('wk.exceptedTip')}>
          {t('wk.excepted')} <b className="k-m">{version.exceptions.length}</b>
        </span>
      )}
      {!isUrl && (
        <span>
          {t('wk.issues')} <b className="k-m">{open}</b>
        </span>
      )}
      {!isUrl && (
        <span>
          <Dot sev="err" />
          <b className="k-m">{errors}</b>
          <Dot sev="warn" />
          <b className="k-m">{open - errors}</b>
        </span>
      )}
    </div>
  )
}

interface FireButtonProps {
  fired: boolean
  fireOk: boolean
  /** 굽기가 막힌 이유(마우스를 올리면 말풍선, 평소에는 화면 읽기 전용) */
  why: string
  onFire: () => void
}

export function HeaderFire({ fired, fireOk, why, onFire }: FireButtonProps) {
  const [tip, setTip] = useState(false)
  return (
    <span className="k-firewrap" onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)}>
      {/* 헤더의 굽기는 보조 단추. 주황 주 행동은 오른쪽 패널 바닥 바 하나에만 둔다 */}
      <Button className={fired ? 'is-done' : ''} icon={fired ? 'check' : 'flame'} disabled={!fireOk} onClick={onFire} aria-describedby={!fireOk && !fired ? 'k-fire-why' : undefined}>
        {fired ? t('wk.fired') : t('hm.step3')}
      </Button>
      {!fireOk && !fired && (
        <span id="k-fire-why" className={tip ? 'k-tip' : 'k-sr'}>
          {why}
        </span>
      )}
    </span>
  )
}
