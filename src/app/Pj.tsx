import { useCallback, useEffect, useMemo, useState } from 'react'
import { t } from '../i18n'
import { Link, navigate } from '../router'
import { getKeys, getWork, removeWork, type Project, type Provider, type Work } from '../store/db'
import { openFindings } from '../store/exceptions'
import { renameProject, stepsOf, styleOf } from '../store/projects'
import { renameWork } from '../store/works'
import { createWork3d, duplicateWork3d } from '../store/bench3d'
import { createWorkStudio, duplicateWorkStudio } from '../store/studio'
import { createWorkIcon, duplicateWorkIcon } from '../store/icon'
import { PRINT_KINDS, PRINT_KIND_LABEL } from '../studio/model'
import { BENCHES, benchOf } from './benches'
import { curOf, duplicateWork, firedOf, loadRows, type Row } from './Hm'
import { importInto } from './example'
import { ImportSheet, type ImportInput } from './ImportSheet'
import { Icon } from './icons'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, sevOfScore } from './kit'
import { Thumb } from './Thumb'
import { ruleTitle } from './words'
import { ago } from './time'
import './theme.css'
import './kit.css'
import './hm.css'
import './pj.css'

const SHOW_RULES = 4

/** 프로젝트 화면 왼쪽 메뉴. 개요와 스타일 기준 화면이 같이 쓴다 */
export function PjRail({ p, active }: { p: Pick<Project, 'id' | 'name'>; active: 'overview' | 'style' }) {
  return (
    <aside className="k-panel k-hm-left">
      <Link to="/" className="k-hm-brand">
        <Icon name="kiln" />
        Kiln
      </Link>
      <Link to="/" className="k-pj-back">
        <Icon name="chevR" size="s" />
        {t('pj.all')}
      </Link>
      <div className="k-pj-switch">
        <span className="k-pj-av">{[...p.name][0]}</span>
        <div>
          <b>{p.name}</b>
          <small>{t('pj.oneSet')}</small>
        </div>
      </div>
      <nav className="k-hm-nav" aria-label={t('pj.menu')}>
        <Link to={`/p/${p.id}`} className={active === 'overview' ? 'is-on' : ''} aria-current={active === 'overview' ? 'page' : undefined}>
          <Icon name="home" />
          {t('pj.overview')}
        </Link>
        <Link to={`/p/${p.id}/style`} className={active === 'style' ? 'is-on' : ''} aria-current={active === 'style' ? 'page' : undefined}>
          <Icon name="layers" />
          {t('pj.style')}
        </Link>
        <Link to="/settings">
          <Icon name="sliders" />
          {t('c.settings')}
        </Link>
      </nav>
      <div className="k-hm-grow" />
      <div className="k-hm-note">
        <div className="k-hm-nt">
          <Icon name="key" />
          {t('hm.keysTitle')}
        </div>
        <p>{t('hm.keysNote')}</p>
      </div>
    </aside>
  )
}

export function Pj({ id }: { id: string }) {
  const [row, setRow] = useState<Row | null>(null)
  const [missing, setMissing] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)
  const [menu, setMenu] = useState<string | null>(null)
  const [renP, setRenP] = useState(false)
  const [renW, setRenW] = useState<Work | null>(null)
  const [delW, setDelW] = useState<Work | null>(null)
  const [moreRules, setMoreRules] = useState(false)
  const [keys, setKeys] = useState<Partial<Record<Provider, string>>>({})

  const load = useCallback(async () => {
    const r = (await loadRows()).find((x) => x.project.id === id)
    if (r) setRow(r)
    else setMissing(true)
    getKeys().then(setKeys).catch(() => {})
  }, [id])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (!menu) return
    const off = () => setMenu(null)
    window.addEventListener('click', off)
    return () => window.removeEventListener('click', off)
  }, [menu])

  const style = useMemo(() => styleOf(row?.project), [row?.project])
  const steps = useMemo(() => stepsOf(style.tokensCss), [style])

  if (missing) {
    return (
      <div className="kiln-app k-hm">
        <div className="k-pj-missing">
          <b>{t('pj.missing')}</b>
          <p>{t('pj.missingBody')}</p>
          <Link to="/" className="k-btn">
            {t('pj.all')}
          </Link>
        </div>
      </div>
    )
  }
  if (!row) return <div className="kiln-app k-hm" aria-busy="true" />

  const { project: p, works } = row
  const screens = works.filter((w) => w.bench === 'screen')
  const bakedWorks = works.filter((w) => firedOf(row.vs.get(w.id)).length > 0)
  const works3d = works.filter((w) => w.bench === '3d')
  const worksStudio = works.filter((w) => w.bench === 'studio')
  const worksIcon = works.filter((w) => w.bench === 'icon')
  const latest = screens[0]
  const doImport = async (i: ImportInput) => {
    setBusy(true)
    try {
      const w = await importInto(p.id, i)
      navigate(`/w/${w.id}`)
    } finally {
      setBusy(false)
    }
  }
  const recent = [...works].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8)
  const rules = moreRules ? style.rules : style.rules.slice(0, SHOW_RULES)

  return (
    <div className="kiln-app k-hm">
      <div className="k-hm-body">
        <PjRail p={p} active="overview" />

        <main className="k-panel k-hm-center">
          <div className="k-hm-head">
            <h1>
              {p.name}
              <span>{t('pj.kind')}</span>
            </h1>
            <Button small className="k-pj-rn" onClick={() => setRenP(true)}>
              {t('c.rename')}
            </Button>
          </div>
          <div className="k-sec k-hm-sec">
            <Icon name="grid" size="s" />
            {t('pj.pick')}
            <span className="k-pj-secr">{t('pj.pickNote')}</span>
          </div>
          <div className="k-pj-benches">
            {BENCHES.map((b) =>
              b.key === '3d' ? (
                <section key={b.key} className="k-pj-bench-card is-live" aria-label={t('pj.benchOf', { name: b.label })}>
                  <div className="k-pj-bt">
                    <span className="k-pj-gl">
                      <Icon name={b.icon} />
                    </span>
                    <h3>{b.label}</h3>
                    <span className="k-pj-chip is-ok">
                      <Dot sev="ok" />
                      {t('pj.available')}
                    </span>
                  </div>
                  <p>{b.blurb}</p>
                  <div className="k-pj-imp" aria-label={t('pj.canImport')}>
                    <span className="k-pj-chip is-soon">{t('pj.img3d')}</span>
                    <span className="k-pj-chip">{t('pj.file3d')}</span>
                    <span className="k-pj-chip is-soon">{t('src.generator')}</span>
                  </div>
                  <div className="k-pj-bf">
                    <span className="k-pj-stat">
                      <b className="k-m">{works3d.length}</b>{t('hm.unitWork')}
                    </span>
                    <Button
                      small
                      icon="plus"
                      onClick={async () => {
                        navigate(`/w/${(await createWork3d(p.id)).id}`)
                      }}
                    >
                      {t('pj.new3d')}
                    </Button>
                    <Button small variant="primary" disabled={!works3d[0]} onClick={() => works3d[0] && navigate(`/w/${works3d[0].id}`)}>
                      {t('pj.openBtn')}
                    </Button>
                  </div>
                </section>
              ) : b.key === 'studio' ? (
                <section key={b.key} className="k-pj-bench-card is-live" aria-label={t('pj.benchOf', { name: b.label })}>
                  <div className="k-pj-bt">
                    <span className="k-pj-gl">
                      <Icon name={b.icon} />
                    </span>
                    <h3>{b.label}</h3>
                    <span className="k-pj-chip is-ok">
                      <Dot sev="ok" />
                      {t('pj.available')}
                    </span>
                  </div>
                  <p>{b.blurb}</p>
                  <div className="k-pj-imp" aria-label={t('pj.canMake')}>
                    <span className="k-pj-chip">{t('pj.snsCard')}</span>
                    {PRINT_KINDS.map((k) => (
                      <span key={k} className="k-pj-chip">
                        {PRINT_KIND_LABEL[k]}
                      </span>
                    ))}
                  </div>
                  <div className="k-pj-bf">
                    <span className="k-pj-stat">
                      <b className="k-m">{worksStudio.length}</b>{t('hm.unitWork')}
                    </span>
                    <Button
                      small
                      icon="plus"
                      data-testid="new-studio"
                      onClick={async () => {
                        navigate(`/w/${(await createWorkStudio(p.id, 'sns')).id}`)
                      }}
                    >
                      {t('pj.newSns')}
                    </Button>
                    <Button small variant="primary" disabled={!worksStudio[0]} onClick={() => worksStudio[0] && navigate(`/w/${worksStudio[0].id}`)}>
                      {t('pj.openBtn')}
                    </Button>
                  </div>
                </section>
              ) : b.key === 'icon' ? (
                <section key={b.key} className="k-pj-bench-card is-live" aria-label={t('pj.benchOf', { name: b.label })}>
                  <div className="k-pj-bt">
                    <span className="k-pj-gl">
                      <Icon name={b.icon} />
                    </span>
                    <h3>{b.label}</h3>
                    <span className="k-pj-chip is-ok">
                      <Dot sev="ok" />
                      {t('pj.available')}
                    </span>
                  </div>
                  <p>{b.blurb}</p>
                  <div className="k-pj-imp" aria-label={t('pj.canMake')}>
                    <span className="k-pj-chip">{t('pj.mark')}</span>
                    <span className="k-pj-chip">{t('pj.logoVar')}</span>
                    <span className="k-pj-chip">{t('pj.appIcon')}</span>
                    <span className="k-pj-chip">{t('pj.favicon')}</span>
                  </div>
                  <div className="k-pj-bf">
                    <span className="k-pj-stat">
                      <b className="k-m">{worksIcon.length}</b>{t('hm.unitWork')}
                    </span>
                    <Button
                      small
                      icon="plus"
                      data-testid="new-icon"
                      onClick={async () => {
                        navigate(`/w/${(await createWorkIcon(p.id)).id}`)
                      }}
                    >
                      {t('pj.newIcon')}
                    </Button>
                    <Button small variant="primary" disabled={!worksIcon[0]} onClick={() => worksIcon[0] && navigate(`/w/${worksIcon[0].id}`)}>
                      {t('pj.openBtn')}
                    </Button>
                  </div>
                </section>
              ) : b.ready ? (
                <section key={b.key} className="k-pj-bench-card is-live" aria-label={t('pj.benchOf', { name: b.label })}>
                  <div className="k-pj-bt">
                    <span className="k-pj-gl">
                      <Icon name={b.icon} />
                    </span>
                    <h3>{b.label}</h3>
                    <span className="k-pj-chip is-ok">
                      <Dot sev="ok" />
                      {t('pj.available')}
                    </span>
                  </div>
                  <p>{b.blurb}</p>
                  <div className="k-pj-imp" aria-label={t('pj.canImport')}>
                    <span className="k-pj-chip is-soon">{t('src.image')}</span>
                    <span className="k-pj-chip is-soon">{t('src.figma')}</span>
                    <span className="k-pj-chip is-soon">{t('src.generator')}</span>
                    <span className="k-pj-chip">{t('src.code')}</span>
                  </div>
                  <div className="k-pj-mini" aria-hidden>
                    {screens.slice(0, 2).map((w) => {
                      const cur = curOf(w, row.vs)
                      return cur ? (
                        <div key={w.id} className="k-pj-mcell">
                          <Thumb lang={cur.lang} code={cur.code} scale={0.26} label={false} />
                        </div>
                      ) : null
                    })}
                  </div>
                  <div className="k-pj-bf">
                    <span className="k-pj-stat">
                      <b className="k-m">{screens.length}</b>{t('hm.unitDraft')}
                    </span>
                    <span className="k-pj-stat">
                      <b className="k-m">{bakedWorks.length}</b>{t('hm.baked')}
                    </span>
                    <Button small onClick={() => setSheet(true)}>
                      {t('pj.importDraft')}
                    </Button>
                    <Button small variant="primary" disabled={!latest} onClick={() => latest && navigate(`/w/${latest.id}`)}>
                      {t('pj.openBtn')}
                    </Button>
                  </div>
                </section>
              ) : (
                <section key={b.key} className="k-pj-bench-card is-soon" aria-label={t('pj.benchSoon', { name: b.label })}>
                  <div className="k-pj-bt">
                    <span className="k-pj-gl">
                      <Icon name={b.icon} />
                    </span>
                    <h3>{b.label}</h3>
                    <span className="k-pj-chip is-soon">{t('c.soon')}</span>
                  </div>
                  <p>{b.blurb}</p>
                  <div className="k-pj-imp">
                    <small>{t('pj.uses')}</small>
                    {b.uses.map((u) => (
                      <span key={u} className="k-pj-chip">
                        {u}
                      </span>
                    ))}
                  </div>
                  <div className="k-pj-bf">
                    <span className="k-pj-nobake">{t('pj.placeholder')}</span>
                    <Button small disabled>
                      {t('pj.openBtn')}
                    </Button>
                  </div>
                </section>
              ),
            )}
          </div>
          <div className="k-sec k-hm-sec">
            <Icon name="clock" size="s" />
            {t('pj.recentWork')}
            <span className="k-pj-secr k-m">{works.length}</span>
          </div>
          {recent.length === 0 ? (
            <div className="k-pj-list is-empty">
              <p>{t('pj.noDraft')}</p>
              <Button small variant="primary" icon="plus" onClick={() => setSheet(true)}>
                {t('pj.importDraft')}
              </Button>
            </div>
          ) : (
            <ul className="k-pj-list" aria-label={t('pj.recentWork')}>
              {recent.map((w) => {
                const cur = curOf(w, row.vs)
                const fired = cur?.source === 'fired'
                return (
                  <li key={w.id} className={menu === w.id ? 'is-menu' : ''}>
                    <Link to={`/w/${w.id}`} className="k-pj-li">
                      <span className="k-pj-th">
                        <Icon name={benchOf(w.bench).icon} />
                      </span>
                      <span className="k-pj-n">
                        {w.name}
                        <small>{benchOf(w.bench).label}</small>
                      </span>
                      {fired ? (
                        <span className="k-pj-chip is-fire">
                          <Icon name="flame" size="xs" />
                          {t('hm.baked')}
                        </span>
                      ) : (
                        <span className="k-pj-chip">{t('hm.step2')}</span>
                      )}
                      {cur && (
                        <span className={`k-pj-p is-${sevOfScore(cur.score)} k-m`} title={t('pj.issues', { n: openFindings(cur).length })}>
                          {cur.score}
                          <small>{t('hm.pts')}</small>
                        </span>
                      )}
                      <span className="k-pj-t">{ago(w.updatedAt)}</span>
                    </Link>
                    <button
                      type="button"
                      className={`k-hm-more k-pj-wmore${menu === w.id ? ' is-on' : ''}`}
                      aria-label={t('hm.more', { name: w.name })}
                      aria-haspopup="menu"
                      aria-expanded={menu === w.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        setMenu(menu === w.id ? null : w.id)
                      }}
                    >
                      <i />
                    </button>
                    {menu === w.id && (
                      <div className="k-hm-menu k-pj-wmenu" role="menu">
                        <button type="button" role="menuitem" onClick={() => setRenW(w)}>
                          {t('c.rename')}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={async () => {
                            await (w.bench === '3d' ? duplicateWork3d(w) : w.bench === 'studio' ? duplicateWorkStudio(w) : w.bench === 'icon' ? duplicateWorkIcon(w) : duplicateWork(w))
                            await load()
                          }}
                        >
                          {t('pj.duplicate')}
                        </button>
                        <hr />
                        <button type="button" role="menuitem" className="is-del" onClick={() => setDelW(w)}>
                          {t('c.delete')}
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </main>

        <aside className="k-hm-right" aria-label={t('pj.style')}>
          <div className="k-hm-rh">
            {t('pj.style')}
            <span className="k-pj-rhs">{style.name}</span>
            <Link to={`/p/${p.id}/style`} className="k-btn is-sm k-pj-open">
              {t('pj.openBtn')}
            </Link>
          </div>
          <Panel title={t('pj.csp')} icon="sliders" className="k-hm-card2">
            <div className="k-pj-sw2" aria-label={t('pj.color')}>
              {style.colors.map((c) => (
                <i key={c} style={{ background: c }} title={c} />
              ))}
            </div>
            <div className="k-pj-sub">
              <span className="k-pj-chip">
                {t('pj.color')} <b className="k-m">{style.colors.length}</b>
              </span>
              <span className="k-pj-chip">
                {t('pj.typeSteps')} <b className="k-m">{steps.type}</b>
              </span>
              <span className="k-pj-chip">
                {t('pj.spaceSteps', { n: steps.space })}
              </span>
            </div>
          </Panel>
          <Panel title={t('pj.rules')} icon="checks" count={t('pj.rulesOn', { n: style.rules.length })} className="k-hm-card2">
            <ul className="k-pj-rules">
              {rules.map((r) => (
                <li key={r.id}>
                  <Dot sev="ok" />
                  <span>{ruleTitle(r)}</span>
                </li>
              ))}
            </ul>
            {style.rules.length > SHOW_RULES && (
              <button type="button" className="k-pj-fold" onClick={() => setMoreRules(!moreRules)} aria-expanded={moreRules}>
                <Icon name={moreRules ? 'minus' : 'plus'} size="s" />
                {moreRules ? t('pj.fold') : t('pj.more', { n: style.rules.length - SHOW_RULES })}
              </button>
            )}
          </Panel>
        </aside>
      </div>

      <StatusBar
        right={
          <>
            <StatusItem dot={keys.anthropic ? 'ok' : undefined}>Claude {keys.anthropic ? t('hm.keyYes') : t('hm.keyNo')}</StatusItem>
            <StatusItem dot={keys.openai ? 'ok' : undefined}>GPT {keys.openai ? t('hm.keyYes') : t('hm.keyNo')}</StatusItem>
          </>
        }
      >
        <StatusItem icon="check">{t('hm.saved')}</StatusItem>
        <StatusSep />
        <StatusItem icon="folder">{p.name}</StatusItem>
      </StatusBar>

      {sheet && <ImportSheet busy={busy} onClose={() => setSheet(false)} onImport={doImport} />}
      {renP && (
        <div className="k-scrim">
          <form
            className="k-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t('pj.renameProj')}
            onSubmit={async (e) => {
              e.preventDefault()
              const v = new FormData(e.currentTarget).get('name') as string
              if (v.trim()) await renameProject(p, v.trim())
              setRenP(false)
              await load()
            }}
          >
            <h2>{t('pj.renameProj')}</h2>
            <input name="name" className="k-input" aria-label={t('c.name')} defaultValue={p.name} autoFocus />
            <div className="k-modal-actions">
              <Button onClick={() => setRenP(false)}>{t('c.cancel')}</Button>
              <Button type="submit" variant="primary">
                {t('c.apply')}
              </Button>
            </div>
          </form>
        </div>
      )}
      {renW && (
        <div className="k-scrim">
          <form
            className="k-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t('c.rename')}
            onSubmit={async (e) => {
              e.preventDefault()
              const v = new FormData(e.currentTarget).get('name') as string
              if (v.trim()) await renameWork((await getWork(renW.id)) ?? renW, v.trim())
              setRenW(null)
              await load()
            }}
          >
            <h2>{t('c.rename')}</h2>
            <input name="name" className="k-input" aria-label={t('c.name')} defaultValue={renW.name} autoFocus />
            <div className="k-modal-actions">
              <Button onClick={() => setRenW(null)}>{t('c.cancel')}</Button>
              <Button type="submit" variant="primary">
                {t('c.apply')}
              </Button>
            </div>
          </form>
        </div>
      )}
      {delW && (
        <div className="k-scrim">
          <section className="k-modal" role="alertdialog" aria-modal="true" aria-label={t('pj.delWork')}>
            <h2>{t('pj.delWork')}</h2>
            <p className="k-note">
              <b>{delW.name}</b> {t('pj.delWorkBody')}
              <br />
              {t('hm.delBody2')}
            </p>
            <div className="k-modal-actions">
              <Button onClick={() => setDelW(null)}>{t('c.cancel')}</Button>
              <Button
                variant="danger"
                onClick={async () => {
                  await removeWork(delW.id)
                  setDelW(null)
                  await load()
                }}
              >
                {t('c.delete')}
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
