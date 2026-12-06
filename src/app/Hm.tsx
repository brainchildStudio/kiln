import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import { Link, navigate } from '../router'
import { getKeys, listProjects, listVersions, listWorks, newId, removeProject, save, type Project, type Provider, type Version, type Work } from '../store/db'
import { createProject, renameProject, styleOf } from '../store/projects'
import { BENCHES } from './benches'
import { createExampleWork } from './example'
import { Icon } from './icons'
import { BrandLogo } from './BrandLogo'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, sevOfScore } from './kit'
import { Thumb } from './Thumb'
import { ago } from './time'
import './theme.css'
import './kit.css'
import './hm.css'
import './pj.css'

export interface Row {
  project: Project
  works: Work[]
  vs: Map<string, Version[]>
  /** 프로젝트 안에서 마지막으로 손댄 때 */
  last: number
}
type Tab = 'all' | 'baked'

const bytes = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
export const firedOf = (vs: Version[] | undefined) => (vs ?? []).filter((v) => v.source === 'fired')
export const curOf = (w: Work, vs: Map<string, Version[]>) => vs.get(w.id)?.find((v) => v.id === w.currentId)

/** 프로젝트 안에서 가장 최근에 구운 판 */
export function lastBaked(row: Row): { work: Work; version: Version } | null {
  let best: { work: Work; version: Version } | null = null
  for (const w of row.works) for (const v of firedOf(row.vs.get(w.id))) if (!best || v.createdAt > best.version.createdAt) best = { work: w, version: v }
  return best
}

/** 프로젝트 복제 없이, 작업 하나를 판 통째로 복제한다 */
export async function duplicateWork(work: Work) {
  const vs = await listVersions(work.id)
  const id = newId()
  const map = new Map(vs.map((v) => [v.id, newId()]))
  const copies = vs.map((v) => ({ ...v, id: map.get(v.id)!, workId: id, parentId: v.parentId ? map.get(v.parentId)! : null }))
  const now = Date.now()
  await save({ ...work, id, name: t('hm.copy', { name: work.name }), currentId: map.get(work.currentId)!, createdAt: now, updatedAt: now }, copies)
}

export async function loadRows(): Promise<Row[]> {
  const [projects, works] = await Promise.all([listProjects(), listWorks()])
  const all = await Promise.all(works.map((w) => listVersions(w.id)))
  const vs = new Map(works.map((w, i) => [w.id, all[i]]))
  return projects
    .map((project) => {
      // 뺀 작업대(스튜디오, 3D, 아이콘)의 옛 작업은 목록에서 조용히 뺀다(저장소와 백업에는 그대로 남는다)
      const mine = works.filter((w) => w.projectId === project.id && w.bench === 'screen')
      return { project, works: mine, vs, last: Math.max(project.updatedAt, ...mine.map((w) => w.updatedAt)) }
    })
    .sort((a, b) => b.last - a.last)
}

const START = [
  { key: 'figma', get label() { return t('hm.start.figma') }, get hint() { return t('hm.start.figma.hint') }, icon: 'link', ready: false },
  { key: 'image', get label() { return t('hm.start.image') }, get hint() { return t('hm.start.image.hint') }, icon: 'eye', ready: false },
  { key: 'default', get label() { return t('hm.start.default') }, get hint() { return t('hm.start.default.hint') }, icon: 'sliders', ready: true },
] as const

function NewProjectSheet({ busy, onClose, onCreate }: { busy: boolean; onClose: () => void; onCreate: (name: string) => void }) {
  const [name, setName] = useState('')
  return (
    <div className="k-scrim">
      <form
        className="k-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('hm.new')}
        onSubmit={(e) => {
          e.preventDefault()
          onCreate(name)
        }}
      >
        <h2>{t('hm.new')}</h2>
        <label className="k-label">
          <span>{t('c.name')}</span>
          <input className="k-input" aria-label={t('hm.projName')} value={name} placeholder={t('hm.projPh')} autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="k-label">
          <span>{t('hm.startWay')}</span>
          <ul className="k-pj-starts" aria-label={t('hm.startHow')}>
            {START.map((s) => (
              <li key={s.key}>
                <button type="button" className={s.ready ? 'is-on' : 'is-soon'} disabled={!s.ready} aria-pressed={s.ready}>
                  <Icon name={s.icon} />
                  {s.label}
                  {s.ready ? <small>{s.hint}</small> : <i>{t('c.soon')}</i>}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="k-modal-actions">
          <Button onClick={onClose}>{t('c.cancel')}</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {t('c.create')}
          </Button>
        </div>
      </form>
    </div>
  )
}

export function Hm() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [sheet, setSheet] = useState(false)
  const [menu, setMenu] = useState<string | null>(null)
  const [del, setDel] = useState<Project | null>(null)
  const [ren, setRen] = useState<Project | null>(null)
  const [busy, setBusy] = useState(false)
  const [full, setFull] = useState(false)
  const [tab, setTab] = useState<Tab>('all')
  const [q, setQ] = useState('')
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  const [keys, setKeys] = useState<Partial<Record<Provider, string>>>({})
  const search = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setRows(await loadRows())
    getKeys().then(setKeys).catch(() => {})
    navigator.storage?.estimate?.().then((e) => e.usage !== undefined && e.quota !== undefined && setUsage({ used: e.usage, quota: e.quota })).catch(() => {})
  }, [])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (!menu) return
    const off = () => setMenu(null)
    window.addEventListener('click', off)
    return () => window.removeEventListener('click', off)
  }, [menu])
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !/INPUT|TEXTAREA/.test(t.tagName)) {
        e.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      if ((e as DOMException)?.name === 'QuotaExceededError') setFull(true)
      else throw e
    } finally {
      setBusy(false)
    }
  }
  const make = (name: string) =>
    guard(async () => {
      const p = await createProject(name)
      navigate(`/p/${p.id}`)
    })
  const startExample = () =>
    guard(async () => {
      const p = await createProject(t('hm.exampleName'))
      const w = await createExampleWork(p.id)
      navigate(`/w/${w.id}`)
    })

  const list = rows ?? []
  const first = rows !== null && list.length === 0
  const needle = q.trim().toLowerCase()
  const shown = list.filter((r) => (tab === 'all' || lastBaked(r)) && (!needle || r.project.name.toLowerCase().includes(needle)))
  const bakedCount = list.filter((r) => lastBaked(r)).length

  const sum = useMemo(() => {
    let works = 0
    let fired = 0
    let code = 0
    const recent: { v: Version; w: Work; p: Project }[] = []
    const going: { w: Work; p: Project; v: Version }[] = []
    for (const r of list) {
      works += r.works.length
      for (const w of r.works) {
        const vs = r.vs.get(w.id) ?? []
        for (const v of vs) {
          code += v.code.length
          if (v.source === 'fired') {
            fired++
            recent.push({ v, w, p: r.project })
          }
        }
        const cur = vs.find((v) => v.id === w.currentId)
        if (cur && cur.source !== 'fired') going.push({ w, p: r.project, v: cur })
      }
    }
    recent.sort((a, b) => b.v.createdAt - a.v.createdAt)
    going.sort((a, b) => b.w.updatedAt - a.w.updatedAt)
    return { works, fired, code, recent: recent.slice(0, 5), going: going.slice(0, 3) }
  }, [list])
  const other = usage ? Math.max(0, usage.used - sum.code) : 0
  const room = usage ? usage.quota - usage.used : 0

  const newCard = (
    <li className="k-pj-card is-new" aria-label={t('hm.startNew')}>
      <h3>
        <Icon name="plus" />
        {t('hm.new')}
      </h3>
      <p>{t('hm.newBlurb')}</p>
      <ul className="k-pj-starts" aria-label={t('hm.startHow')}>
        {START.map((s) => (
          <li key={s.key}>
            <button type="button" className={s.ready ? '' : 'is-soon'} disabled={!s.ready || full} onClick={() => setSheet(true)}>
              <Icon name={s.icon} />
              {s.label}
              {s.ready ? <small>{s.hint}</small> : <i>{t('c.soon')}</i>}
            </button>
          </li>
        ))}
      </ul>
      <Button small icon="flame" className="k-pj-ex" disabled={busy || full} onClick={startExample}>
        {t('hm.tryExample')}
      </Button>
    </li>
  )

  const card = (r: Row) => {
    const { project: p } = r
    const screens = r.works.filter((w) => w.bench === 'screen')
    const baked = lastBaked(r)
    const colors = styleOf(p).colors.slice(0, 5)
    const bakedCnt = r.works.filter((w) => firedOf(r.vs.get(w.id)).length > 0).length
    const slots = [0, 1, 2].map((i) => screens[i])
    return (
      <li key={p.id} className={`k-pj-card${menu === p.id ? ' is-menu' : ''}`}>
        <Link to={`/p/${p.id}`} className="k-pj-open" aria-label={t('hm.open', { name: p.name })}>
          <div className="k-pj-strip">
            {slots.map((w, i) => {
              const cur = w && curOf(w, r.vs)
              return (
                <div key={i} className="k-pj-cell">
                  {cur ? <Thumb lang={cur.lang} code={cur.code} scale={0.3} label={false} /> : <span className="k-pj-ghost">{i === screens.length ? t('hm.noDraft') : ''}</span>}
                </div>
              )
            })}
          </div>
          <div className="k-pj-body">
            <div className="k-pj-top">
              <span className="k-pj-av">{[...p.name][0]}</span>
              <div>
                <b>{p.name}</b>
                <small>{t('hm.styleOf', { name: styleOf(p).name })}</small>
              </div>
              <span className="k-pj-sw" aria-hidden>
                {colors.map((c, i) => (
                  <i key={i} style={{ background: c }} />
                ))}
              </span>
            </div>
            <div className="k-pj-bench">
              {BENCHES.map((b) => {
                const n = r.works.filter((w) => w.bench === b.key).length
                return (
                  <div key={b.key} className={b.ready ? '' : 'is-soon'}>
                    <span>
                      <Icon name={b.icon} size="s" />
                      {b.label}
                    </span>
                    {b.ready ? (
                      <b className="k-m">
                        {n}
                        <small>{b.key === 'screen' ? t('hm.unitDraft') : t('hm.unitWork')}</small>
                      </b>
                    ) : (
                      <em>{t('c.soon')}</em>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </Link>
        <div className="k-pj-foot">
          {baked ? (
            <>
              <span className="k-pj-baked">
                <Icon name="flame" size="s" />
                {t('hm.baked')}
              </span>
              <span className="k-pj-bn">{baked.work.name}</span>
              <b className="k-m">{baked.version.score}</b>
            </>
          ) : (
            <span className="k-pj-nobake">
              <Dot />
              {t('hm.noBaked')}
            </span>
          )}
          <span className="k-pj-when">
            {bakedCnt > 0 && <span className="k-m">{t('hm.bakedCount', { n: bakedCnt })} · </span>}
            {ago(r.last)}
          </span>
        </div>
        <button
          type="button"
          className={`k-hm-more k-pj-more${menu === p.id ? ' is-on' : ''}`}
          aria-label={t('hm.more', { name: p.name })}
          aria-haspopup="menu"
          aria-expanded={menu === p.id}
          onClick={(e) => {
            e.stopPropagation()
            setMenu(menu === p.id ? null : p.id)
          }}
        >
          <i />
        </button>
        {menu === p.id && (
          <div className="k-hm-menu k-pj-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => setRen(p)}>
              {t('c.rename')}
            </button>
            <hr />
            <button type="button" role="menuitem" className="is-del" onClick={() => setDel(p)}>
              {t('c.delete')}
            </button>
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="kiln-app k-hm">
      <div className="k-hm-body">
        <aside className="k-panel k-hm-left">
          <Link to="/" className="k-hm-brand">
            <BrandLogo />
          </Link>
          <label className="k-hm-search">
            <Icon name="search" size="s" />
            <input ref={search} aria-label={t('hm.find')} placeholder={t('hm.find')} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (setQ(''), e.currentTarget.blur())} />
            <kbd className="k-kbd">/</kbd>
          </label>
          <nav className="k-hm-nav" aria-label={t('hm.menu')}>
            <Link to="/" className="is-on" aria-current="page">
              <Icon name="folder" />
              {t('c.projects')}<span className="k-m">{list.length}</span>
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

        <main className="k-panel k-hm-center">
          <div className="k-hm-head">
            <h1>
              {first ? t('hm.getStarted') : t('c.projects')}
              {!first && <span className="k-m">{list.length}</span>}
            </h1>
            <Button variant="primary" icon="plus" disabled={full} onClick={() => setSheet(true)}>
              {t('hm.new')}
            </Button>
          </div>
          {full && (
            <div className="k-hm-notice" role="alert">
              <Icon name="alert" />
              <b>{t('hm.fullTitle')}</b>
              <span>{t('hm.fullBody')}</span>
              <Link to="/settings" className="k-btn is-sm">
                {t('c.settings')}
              </Link>
            </div>
          )}
          {rows === null ? null : first ? (
            <section className="k-pj-first" aria-label={t('hm.firstRun')}>
              <ul className="k-pj-grid is-one">{newCard}</ul>
              <ol className="k-pj-flow">
                <li>
                  <i className="k-m">1</i>
                  <b>{t('hm.step1')}</b>
                  <span>{t('hm.step1.body')}</span>
                </li>
                <li>
                  <i className="k-m">2</i>
                  <b>{t('hm.step2')}</b>
                  <span>{t('hm.step2.body')}</span>
                </li>
                <li>
                  <i className="k-m">3</i>
                  <b>{t('hm.step3')}</b>
                  <span>{t('hm.step3.body')}</span>
                </li>
              </ol>
            </section>
          ) : (
            <>
              <div className="k-hm-tools">
                <div className="k-seg" role="tablist" aria-label={t('hm.filter')}>
                  {(
                    [
                      ['all', t('hm.tabAll'), list.length],
                      ['baked', t('hm.tabBaked'), bakedCount],
                    ] as const
                  ).map(([k, label, n]) => (
                    <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
                      {label}
                      <b className="k-m">{n}</b>
                    </button>
                  ))}
                </div>
              </div>
              <div className="k-sec k-hm-sec">
                <Icon name="grid" size="s" />
                {t('hm.secTitle')}
              </div>
              <ul className="k-pj-grid" aria-label={t('hm.list')}>
                {shown.map(card)}
                {tab === 'all' && !needle && newCard}
              </ul>
              {shown.length === 0 && <p className="k-hm-none">{t('hm.none')}</p>}
            </>
          )}
        </main>

        <aside className="k-hm-right" aria-label={t('hm.summary')}>
          <div className="k-hm-rh">{t('hm.summary')}</div>
          <Panel title={t('hm.saved')} icon="save" className="k-hm-card2">
            <div className="k-hm-nums">
              <div>
                <span>{t('c.projects')}</span>
                <b className="k-m">
                  {list.length}
                  <small>{t('hm.unitCount')}</small>
                </b>
              </div>
              <div>
                <span>{t('hm.works')}</span>
                <b className="k-m">
                  {sum.works}
                  <small>{t('hm.unitCount')}</small>
                </b>
              </div>
              <div>
                <span>{t('hm.bakedItems')}</span>
                <b className="k-m">
                  {sum.fired}
                  <small>{t('hm.unitCount')}</small>
                </b>
              </div>
            </div>
            {usage && (
              <div className="k-hm-use">
                <div className="k-hm-use-top">
                  <b className="k-m">{bytes(usage.used)}</b>
                  <span>{t('hm.inUse')}</span>
                </div>
                <div className="k-hm-bar" role="img" aria-label={t('hm.inUseBytes', { size: bytes(usage.used) })}>
                  <i style={{ flex: sum.code || 0, background: '#e5e5e5' }} />
                  <i style={{ flex: other || 0, background: '#989898' }} />
                </div>
                <div className="k-hm-leg">
                  <div>
                    <i style={{ background: '#e5e5e5' }} />
                    {t('hm.code')}<em className="k-m">{bytes(sum.code)}</em>
                  </div>
                  <div>
                    <i style={{ background: '#989898' }} />
                    {t('hm.other')}<em className="k-m">{bytes(other)}</em>
                  </div>
                  <div>
                    <i className="is-room" />
                    {t('hm.room')}<em className="k-m">{room > usage.quota / 2 ? t('hm.plenty') : bytes(room)}</em>
                  </div>
                </div>
              </div>
            )}
          </Panel>
          <Panel title={t('hm.recent')} icon="flame" count={sum.recent.length} className="k-hm-card2">
            {sum.recent.length === 0 ? (
              <p className="k-hm-empty">{t('hm.noBaked')}</p>
            ) : (
              <ul className="k-hm-rec">
                {sum.recent.map(({ v, w, p }) => (
                  <li key={v.id}>
                    <Link to={`/w/${w.id}?v=${v.id}`}>
                      <span className="k-hm-rn">{w.name}</span>
                      <span className="k-hm-rk">
                        {p.name}
                        <i>·</i>
                        <span>{t('bench.screen')}</span>
                        <i>·</i>
                        <span className="k-m">{ago(v.createdAt)}</span>
                      </span>
                      <span className={`k-hm-rp is-${sevOfScore(v.score)} k-m`}>
                        {v.score}
                        <small>{t('hm.pts')}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title={t('hm.continue')} icon="clock" className="k-hm-card2">
            {sum.going.length === 0 ? (
              <p className="k-hm-empty">{t('hm.noGoing')}</p>
            ) : (
              <ul className="k-hm-rec">
                {sum.going.map(({ w, p, v }) => (
                  <li key={w.id}>
                    <Link to={`/w/${w.id}`}>
                      <span className="k-hm-rn">{w.name}</span>
                      <span className="k-hm-rk">
                        {p.name}
                        <i>·</i>
                        <span className="k-m">{ago(w.updatedAt)}</span>
                      </span>
                      <span className={`k-hm-rp is-${sevOfScore(v.score)} k-m`}>
                        {v.score}
                        <small>{t('hm.pts')}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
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
        <StatusItem icon="save">
          {t('hm.saved')} {usage && <b className="k-m">{bytes(usage.used)}</b>}
        </StatusItem>
        <StatusSep />
        <StatusItem icon="folder">
          {t('c.projects')} <b className="k-m">{list.length}</b>
        </StatusItem>
      </StatusBar>

      {sheet && <NewProjectSheet busy={busy} onClose={() => setSheet(false)} onCreate={make} />}
      {del && (
        <div className="k-scrim">
          <section className="k-modal" role="alertdialog" aria-modal="true" aria-label={t('hm.delTitle')}>
            <h2>{t('hm.delTitle')}</h2>
            <p className="k-note">
              <b>{del.name}</b> {t('hm.delBody1')}
              <br />
              {t('hm.delBody2')}
            </p>
            <div className="k-modal-actions">
              <Button onClick={() => setDel(null)}>{t('c.cancel')}</Button>
              <Button
                variant="danger"
                onClick={async () => {
                  await removeProject(del.id)
                  setDel(null)
                  await load()
                }}
              >
                {t('c.delete')}
              </Button>
            </div>
          </section>
        </div>
      )}
      {ren && (
        <div className="k-scrim">
          <form
            className="k-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t('c.rename')}
            onSubmit={async (e) => {
              e.preventDefault()
              const v = new FormData(e.currentTarget).get('name') as string
              if (v.trim()) await renameProject(ren, v.trim())
              setRen(null)
              await load()
            }}
          >
            <h2>{t('c.rename')}</h2>
            <input name="name" className="k-input" aria-label={t('c.name')} defaultValue={ren.name} autoFocus />
            <div className="k-modal-actions">
              <Button onClick={() => setRen(null)}>{t('c.cancel')}</Button>
              <Button type="submit" variant="primary">
                {t('c.apply')}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
