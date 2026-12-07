import { useCallback, useEffect, useMemo, useState } from 'react'
import { t } from '../i18n'
import { Link, navigate } from '../router'
import { getKeys, getWork, listTasks, removeWork, type Project, type Provider, type Work } from '../store/db'
import { openFindings } from '../store/exceptions'
import { renameProject, saveDials, stepsOf, styleOf } from '../store/projects'
import { restyleProject } from './restyle'
import { renameWork } from '../store/works'
import { benchOf } from './benches'
import { curOf, duplicateWork, firedOf, loadRows, type Row } from './rows'
import { importInto } from './example'
import { ImportSheet, type ImageInput, type ImportInput, type Prefill } from './ImportSheet'
import { analyzeCode } from '../lint/client'
import { DEFAULT_TARGET, newTask, onTasksChanged, runTask } from '../store/tasks'
import { fakeLanes, fixWith, makeWith } from './taskLanes'
import { clearTaskDraft, loadTaskDraft, saveTaskDraft, type TaskDraft } from './Tk'
import { imageProblem, readDataUrl } from './image'
import type { DeepEntry } from './deeplink'
import { StyleReadCard } from './StyleReadCard'
import { readDesignMd } from '../profile/designMd'
import { readStyle, type StyleRead } from '../profile/read'
import { DropOverlay } from './DropOverlay'
import { useDropImport, usePasteImport } from './paste'
import type { StyleOverrides } from '../profile/style'
import { Icon } from './icons'
import { BrandLogo } from './BrandLogo'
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
        <BrandLogo />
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
  // 키 설정에서 돌아왔을 때 두고 간 그림이 있으면 그 그림으로 시트를 다시 연다
  const [draft] = useState(() => (loadTaskDraft()?.origin === 'image' ? loadTaskDraft() : null))
  // 주소줄 시작(deeplink)에서 넘어온 신호. 한 번 읽고 지운다
  const [entry] = useState(() => {
    const e = (window.history.state as { entry?: DeepEntry } | null)?.entry
    if (e) window.history.replaceState({}, '')
    return e
  })
  const [sheet, setSheet] = useState(!!draft || (!!entry && entry.kind !== 'design'))
  // DESIGN.md 로 시작했으면 읽은 스타일 카드를 띄운다(적용은 사용자가)
  const [design, setDesign] = useState<{ read: StyleRead; kind: 'yaml' | 'prose' } | null>(() => {
    if (entry?.kind !== 'design') return null
    const r = readDesignMd(entry.text)
    return r ? { read: readStyle(r.samples, r.kind === 'prose' ? { maxConfidence: 'medium' } : {}), kind: r.kind } : null
  })
  const [designBusy, setDesignBusy] = useState(false)
  const [prefill, setPrefill] = useState<Prefill | undefined>(draft ? { image: draft.refs[0], name: draft.name, agents: draft.agents } : entry?.kind === 'url' ? { url: entry.url, urlError: entry.error } : entry?.kind === 'image' ? { image: entry.image } : entry?.kind === 'figma' && entry.url ? { figmaUrl: entry.url } : undefined)
  const [sheetSrc, setSheetSrc] = useState<'code' | 'image' | 'url' | 'figma'>(entry?.kind === 'url' ? 'url' : entry?.kind === 'figma' ? 'figma' : entry?.kind === 'paste' || entry?.kind === 'image' ? 'image' : 'code')
  const [imgTask, setImgTask] = useState<string | null>(null)
  const [imgFail, setImgFail] = useState('')
  const [notice, setNotice] = useState('')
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
  const hasKey = { anthropic: fakeLanes() || !!keys.anthropic, openai: fakeLanes() || !!keys.openai }
  // 어디서든 붙여넣기, 끌어 놓기: 그림은 이미지 길로, 코드는 가져오기 시트로(확인 뒤에 저장)
  const onPasted = async (pasted: Parameters<Parameters<typeof usePasteImport>[1]>[0], files: File[]) => {
    setImgFail('')
    setNotice('')
    if (pasted.kind === 'code') {
      setPrefill({ code: pasted.code, lang: pasted.lang })
      setSheetSrc('code')
      return setSheet(true)
    }
    const f = files[pasted.index]
    if (imageProblem(f)) return
    setPrefill({ image: await readDataUrl(f) })
    setSheetSrc('image')
    setSheet(true)
  }
  const importIdle = !sheet && !renP && !renW && !delW
  usePasteImport(importIdle, onPasted)
  const dragging = useDropImport(importIdle, onPasted, () => setNotice(t('dnd.big')))
  // 그림으로 시작한 일의 첫 시안이 나오면 그 작업으로 옮겨 간다. 못 만들었으면 시트에 알린다
  useEffect(() => {
    if (!imgTask) return
    const check = async () => {
      const k = (await listTasks(id)).find((x) => x.id === imgTask)
      if (!k) return
      if (k.workId) return navigate(`/w/${k.workId}`)
      if (k.status !== 'run') {
        setImgTask(null)
        setBusy(false)
        setImgFail(t('im.imgFail'))
      }
    }
    check()
    return onTasksChanged(check)
  }, [imgTask, id])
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
  const latest = screens[0]
  const b = benchOf('screen')
  const doImport = async (i: ImportInput) => {
    setBusy(true)
    try {
      const w = await importInto(p.id, i)
      navigate(`/w/${w.id}`)
    } finally {
      setBusy(false)
    }
  }
  // 그림으로 시안 만들기: 일 맡기기의 만들기 길. 키가 없으면 그림을 둔 채 키 설정으로 가고, 돌아오면 같은 그림으로 시트가 열린다
  const startImage = (i: ImageInput) => {
    const o: TaskDraft = { prompt: t('im.imgPrompt'), refs: [i.ref], agents: i.agents, target: DEFAULT_TARGET, origin: 'image', name: i.name }
    if (i.agents.some((a) => !hasKey[a])) {
      saveTaskDraft(o)
      return navigate('/settings#keys', false, { from: `/p/${id}` })
    }
    clearTaskDraft()
    setImgFail('')
    setBusy(true)
    const k = newTask({ projectId: p.id, ...o, fallbackName: t('im.untitled') })
    setImgTask(k.id)
    runTask(k, { make: makeWith(keys, style), fix: fixWith(keys, style), analyze: (l, c) => analyzeCode(l, c, style.lintConfig) }).catch(() => {
      setImgTask(null)
      setBusy(false)
      setImgFail(t('im.imgFail'))
    })
  }
  // 그림에서 읽은 스타일을 키 없이 적용한다. 저장 뒤 이 프로젝트의 작업을 새 기준으로 다시 점검
  const applyRead = async (o: StyleOverrides) => {
    await restyleProject(await saveDials(p, { ...style.dials, ...o }))
    await load()
    setSheet(false)
    setPrefill(undefined)
  }
  const recent = [...works].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8)
  const rules = moreRules ? style.rules : style.rules.slice(0, SHOW_RULES)

  return (
    <div className="kiln-app k-hm">
      <div className="k-hm-body">
        <PjRail p={p} active="overview" />

        <main className="k-panel k-hm-center">
          {design && (
            <StyleReadCard
              read={design.read}
              source={design.kind === 'yaml' ? 'design' : 'design-prose'}
              busy={designBusy}
              onApply={async () => {
                setDesignBusy(true)
                try {
                  await applyRead(design.read.overrides)
                  setDesign(null)
                } finally {
                  setDesignBusy(false)
                }
              }}
              onDismiss={() => setDesign(null)}
            />
          )}
          {notice && (
            <p className="k-hm-zip is-err k-pj-notice" role="alert">
              {notice}
            </p>
          )}
          <div className="k-hm-head">
            <h1>
              {p.name}
              <span>{t('pj.kind')}</span>
            </h1>
            <Button small className="k-pj-rn" onClick={() => setRenP(true)}>
              {t('c.rename')}
            </Button>
          </div>
          <div className="k-pj-benches">
            <section className="k-pj-bench-card is-live" aria-label={t('pj.benchOf', { name: b.label })}>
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
                <span className="k-pj-chip">{t('src.image')}</span>
                <span className="k-pj-chip">{t('src.figma')}</span>
                <span className="k-pj-chip">{t('src.generator')}</span>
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
                <Button small onClick={() => (setSheetSrc('code'), setPrefill(undefined), setSheet(true))}>
                  {t('pj.importDraft')}
                </Button>
                <Button small variant="primary" disabled={!latest} onClick={() => latest && navigate(`/w/${latest.id}`)}>
                  {t('pj.openBtn')}
                </Button>
              </div>
            </section>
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
                            await duplicateWork(w)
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
              {style.colors.map((c, i) => (
                <i key={i} style={{ background: c }} title={c} />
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

      {dragging && <DropOverlay />}
      {sheet && <ImportSheet initial={sheetSrc} prefill={prefill} has={hasKey} onApplyStyle={async (o) => (await applyRead(o), navigate(`/p/${p.id}/style`))} busy={busy} error={imgFail} onClose={() => (clearTaskDraft(), setSheet(false), setPrefill(undefined), setImgFail(''))} onImport={doImport} onImage={startImage} />}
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
