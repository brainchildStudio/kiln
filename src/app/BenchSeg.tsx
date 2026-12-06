import { useState } from 'react'
import { t } from '../i18n'
import { navigate } from '../router'
import { benchTarget } from '../store/bench3d'
import type { Bench } from '../store/db'
import { BENCHES } from './benches'
import { Icon } from './icons'

/** 위 바의 작업대 세그먼트. 열 수 있는 작업대는 그 프로젝트의 가장 최근 작업으로 건너가고, 준비 중인 것은 안내만 띄운다 */
export function BenchSeg({ projectId, current }: { projectId: string | undefined; current: Bench }) {
  const [soon, setSoon] = useState<string | null>(null)
  const go = async (b: Bench) => {
    if (!projectId || b === current) return
    navigate((await benchTarget(projectId, b)) ?? `/p/${projectId}`)
  }
  return (
    <div className="k-benchseg" role="group" aria-label={t('bs.benches')}>
      {BENCHES.map((b) => (
        <button
          key={b.key}
          type="button"
          className={b.key === current ? 'is-on' : b.ready ? '' : 'is-soon'}
          aria-pressed={b.key === current}
          aria-disabled={!b.ready}
          onClick={() => b.ready && void go(b.key)}
          onMouseEnter={() => !b.ready && setSoon(b.key)}
          onMouseLeave={() => setSoon(null)}
          onFocus={() => !b.ready && setSoon(b.key)}
          onBlur={() => setSoon(null)}
        >
          <Icon name={b.icon} />
          {b.label}
        </button>
      ))}
      {soon && (
        <span className="k-benchtip" role="status">
          <b>{t('pj.benchOf', { name: BENCHES.find((b) => b.key === soon)!.label })}</b>
          <i>{t('c.soon')}</i>
          <small>{t('bs.soon')}</small>
        </span>
      )}
    </div>
  )
}
