import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import { Link, navigate } from '../router'
import { analyzeCode, autofixCode } from '../lint/client'
import type { Finding } from '../lint/analyze'
import { sourceName, ZIP_NAME, buildZip, checkerCommitOf } from '../fire/bundle'
import { getProject, getWork, listVersions, type ExceptionRec, type Project, type Task, type Version, type Work } from '../store/db'
import { colorsOf, ensureDefaultProject, saveDials, styleOf } from '../store/projects'
import { profileOf } from '../profile/model'
import { fixedCount, lintConfigOf, sameDials, tokensCssOf, type StyleDials } from '../profile/style'
import { carryNumbers } from '../lint/numbering'
import { addExceptions, canFire, carryExceptions, exceptedFindings, openFindings, removeException, scoreWith } from '../store/exceptions'
import { addVersion, fireVersion, forkVersion, isProtected, removeVersion, renameWork, setCurrent, setExceptions } from '../store/works'
import './theme.css'
import './kit.css'
import './wk.css'
import { Frame, analysisOf } from './Frame'
import { createExampleWork, importInto } from './example'
import { IMPORT_SOURCES } from './benches'
import { BenchSeg } from './BenchSeg'
import { ImportSheet, type ImportInput } from './ImportSheet'
import { Right, type Tab } from './Panels'
import { Icon, type IconName } from './icons'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, Switch, sevOfScore } from './kit'
import { ago } from './time'
import { useLanes } from './useLanes'
import { TaskComposer, TaskNote, TaskPending, TaskRail, TaskRunning, TaskSide } from './Tk'
import { fakeLanes, fixWith, makeWith } from './taskLanes'
import { loadTasks, markFiredByWork, newTask, onTasksChanged, runTask } from '../store/tasks'
import { useAnalysis } from './useLive'
import { restyleProject } from './restyle'
import { AgentsCard } from './Sy'
import { RULES } from '../lint/vendor/rules/rules.ts'
import { DeleteVersionSheet, ExceptionSheet, FireSheet, type Parts } from './Sheets'

const WIDTHS = [390, 768, 1280]
const GAP = 40
const STEPS = () => [t('hm.step1'), t('hm.step2'), t('hm.step3')]
const ICON: Record<Version['source'], IconName> = { original: 'clip', autofix: 'wand', 'lane:claude': 'spark', 'lane:gpt': 'spark', manual: 'code', fired: 'flame' }

const depthOf = (v: Version, byId: Map<string, Version>) => {
  let d = 0
  for (let p = v.parentId ? byId.get(v.parentId) : undefined; p; p = p.parentId ? byId.get(p.parentId) : undefined) d++
  return d
}

function useCanvasWidth() {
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

function readView(versions: Version[], work: Work): string[] {
  const ids = (new URLSearchParams(window.location.search).get('v') ?? '').split(',').filter((id) => versions.some((v) => v.id === id))
  return ids.length ? ids.slice(0, 3) : [work.currentId]
}

export function Wk({ id }: { id: string }) {
  const [work, setWork] = useState<Work | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importing, setImporting] = useState(false)
  const [versions, setVersions] = useState<Version[]>([])
  const [missing, setMissing] = useState(false)
  const [view, setView] = useState<string[]>([])
  const [tab, setTab] = useState<Tab>('check')
  const [pins, setPins] = useState(true)
  const [focus, setFocus] = useState<number | null>(null)
  const [openRule, setOpenRule] = useState<string | undefined>()
  const [widths, setWidths] = useState<Record<string, number>>({})
  const [fix, setFix] = useState<{ fixed: number; text: string; busy: boolean }>({ fixed: 0, text: '', busy: true })
  const [editing, setEditing] = useState(false)
  const [tip, setTip] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [exTarget, setExTarget] = useState<Finding | null>(null)
  const [fireOpen, setFireOpen] = useState(false)
  const [delTarget, setDelTarget] = useState<Version | null>(null)
  const [draftDials, setDraftDials] = useState<StyleDials | null>(null)
  const [styleSaving, setStyleSaving] = useState(false)
  const [parse, setParse] = useState<{ id: string; err: string | null } | null>(null)
  const [canvasRef, canvasW] = useCanvasWidth()
  const [tasks, setTasks] = useState<Task[]>([])
  const [composer, setComposer] = useState(false)
  const [selTask, setSelTask] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now())
  const versionsRef = useRef<Version[]>([])
  versionsRef.current = versions

  useEffect(() => {
    let dead = false
    ;(async () => {
      if (id === 'example') {
        const w = await createExampleWork((await ensureDefaultProject()).id)
        if (!dead) navigate(`/w/${w.id}`, true)
        return
      }
      const w = await getWork(id)
      if (dead) return
      if (!w) return setMissing(true)
      const vs = await listVersions(id)
      const pj = await getProject(w.projectId)
      if (dead) return
      setProject(pj ?? null)
      setWork(w)
      setVersions(vs)
      setView(readView(vs, w))
    })()
    return () => {
      dead = true
    }
  }, [id])

  const style = useMemo(() => styleOf(project ?? undefined), [project])
  const byId = useMemo(() => new Map(versions.map((v) => [v.id, v])), [versions])
  const cur = byId.get(view[0] ?? '') ?? byId.get(work?.currentId ?? '')
  const original = versions.find((v) => v.source === 'original')

  // 스타일 탭: 저장 전 편집값은 이 화면에서만 쓴다(미리보기, 점검, 점수). 저장하면 프로젝트 기준이 된다
  const accent = profileOf(project ?? undefined).accent
  const dials = draftDials ?? style.dials
  const edited = !sameDials(dials, style.dials)
  const previewCss = edited ? tokensCssOf(dials, accent) : style.tokensCss
  const dialKey = JSON.stringify(dials)
  const liveA = useAnalysis(cur, lintConfigOf(dials, accent), dialKey, edited)
  const baseA = useAnalysis(cur, lintConfigOf(style.dials, accent, true), JSON.stringify(style.dials), edited)
  const asVersion = (v: Version, a: { findings: Finding[] }): Version => {
    const violations = carryNumbers(v.violations, a.findings)
    const exceptions = carryExceptions(v, violations)
    return { ...v, violations, exceptions, score: scoreWith({ violations, exceptions }) }
  }
  const liveCur = cur && edited && liveA ? asVersion(cur, liveA) : cur
  const baseCur = cur && edited && baseA ? asVersion(cur, baseA) : cur

  const lanes = useLanes({
    work,
    cur,
    lintConfig: style.lintConfig,
    onMade: (w, made, ids) => {
      setWork(w)
      setVersions((vs) => [...vs, ...made])
      setView(ids)
      window.history.replaceState({}, '', `/w/${id}${ids.length > 1 ? `?v=${ids.join(',')}` : ''}`)
      setFocus(null)
    },
  })
  const doImport = async (i: ImportInput) => {
    if (!work) return
    setImporting(true)
    try {
      const w = await importInto(work.projectId, i)
      navigate(`/w/${w.id}`)
    } finally {
      setImporting(false)
    }
  }
  const goKeys = () => navigate('/settings#keys', false, { from: `/w/${id}` })

  // 작업 목록: 프로젝트의 일을 읽고, 일이 바뀌면 다시 읽는다. 다른 방문에서 돌던 일은 중단으로 돌린다
  const projectId = work?.projectId
  const refreshWork = useCallback(async () => {
    const w = await getWork(id)
    if (!w) return
    setWork(w)
    setVersions(await listVersions(id))
    setView([w.currentId])
    window.history.replaceState({}, '', `/w/${id}`)
  }, [id])
  useEffect(() => {
    if (!projectId) return
    let dead = false
    const load = async () => {
      const list = await loadTasks(projectId)
      if (dead) return
      setTasks(list)
      const mine = list.find((k) => k.workId === id)
      if (mine?.repId && mine.status !== 'run' && !versionsRef.current.some((v) => v.id === mine.repId)) refreshWork()
    }
    load()
    const off = onTasksChanged(load)
    return () => {
      dead = true
      off()
    }
  }, [projectId, id, refreshWork])
  // 처음 시안이 나오면 그 작업으로 옮겨 간다
  useEffect(() => {
    const k = tasks.find((x) => x.id === selTask)
    if (k?.workId) {
      setSelTask(null)
      navigate(`/w/${k.workId}`)
    }
  }, [tasks, selTask])
  const running = tasks.some((k) => k.status === 'run')
  useEffect(() => {
    if (!running) return
    const h = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(h)
  }, [running])
  const taskOfWork = tasks.find((k) => k.workId === id)
  const pendingTask = tasks.find((k) => k.id === selTask)
  const hasKey = { anthropic: fakeLanes() || !!lanes.keys.anthropic, openai: fakeLanes() || !!lanes.keys.openai }
  const launch = (k: Task) => {
    setTasks((ts) => [k, ...ts.filter((x) => x.id !== k.id)])
    runTask(k, { make: makeWith(lanes.keys), fix: fixWith(lanes.keys), analyze: (l, c) => analyzeCode(l, c, style.lintConfig) })
  }
  const startTask = (o: { prompt: string; refs: string[]; agents: Task['agents']; target: number }) => {
    if (!work) return
    if (o.agents.some((p) => !hasKey[p])) return goKeys()
    const k = newTask({ projectId: work.projectId, ...o, fallbackName: t('im.untitled') })
    setComposer(false)
    setSelTask(k.id)
    launch(k)
  }
  const askAgain = (k: Task) => {
    if (k.agents.some((p) => !hasKey[p])) return goKeys()
    launch(k)
  }
  const openTask = (k: Task) => {
    setComposer(false)
    if (!k.workId) return setSelTask(k.id)
    setSelTask(null)
    if (k.workId !== id) navigate(`/w/${k.workId}`)
  }

  // 지금 판에서 자동 고침이 얼마나 먹는지 미리 계산해 버튼에 개수를 보여 준다
  useEffect(() => {
    if (!cur) return
    let dead = false
    setFix({ fixed: 0, text: '', busy: true })
    autofixCode(cur.lang, cur.code, style.lintConfig).then((r) => !dead && setFix({ fixed: r.fixed, text: r.text, busy: false }))
    return () => {
      dead = true
    }
  }, [cur, style.lintConfig])

  // 코드를 읽지 못하면 위반이 0 으로 보여도 굽지 않는다
  useEffect(() => {
    if (!cur) return
    let dead = false
    setParse(null)
    analysisOf(cur).then((a) => !dead && setParse({ id: cur.id, err: a.parseError?.message ?? null }))
    return () => {
      dead = true
    }
  }, [cur?.id])
  // 편집 중인 글은 판이 바뀌면 버린다
  useEffect(() => setDraft(null), [cur?.id])

  // 목록 줄과 핀은 같은 번호를 가리킨다. 다시 누르면 초점이 풀린다
  const onFocus = useCallback((n: number) => setFocus((f) => (f === n ? null : n)), [])
  const onPin = useCallback(
    (n: number) => {
      setTab('check')
      setFocus((f) => (f === n ? null : n))
    },
    [],
  )

  const show = (ids: string[]) => {
    setView(ids)
    const q = ids.length === 1 && ids[0] === work?.currentId ? '' : `?v=${ids.join(',')}`
    window.history.replaceState({}, '', `/w/${id}${q}`)
    setFocus(null)
  }
  const pick = async (v: Version, multi: boolean) => {
    if (multi) {
      const next = view.includes(v.id) ? view.filter((x) => x !== v.id) : [...view, v.id].slice(-3)
      if (next.length) show(next)
      return
    }
    if (work && work.currentId !== v.id) setWork(await setCurrent(work, v.id))
    show([v.id])
  }
  const runFix = async () => {
    if (!work || !cur) return
    setFix((f) => ({ ...f, busy: true }))
    const analysis = await analyzeCode(cur.lang, fix.text, style.lintConfig)
    const r = await addVersion(work, cur, 'autofix', fix.text, analysis)
    setWork(r.work)
    setVersions((vs) => [...vs, r.version])
    setView([r.version.id])
    window.history.replaceState({}, '', `/w/${id}`)
    setFocus(null)
  }

  const replaceVersion = (v: Version, w: Work) => {
    setWork(w)
    setVersions((vs) => vs.map((x) => (x.id === v.id ? v : x)))
  }
  const addAndShow = (w: Work, v: Version) => {
    setWork(w)
    setVersions((vs) => [...vs, v])
    setView([v.id])
    window.history.replaceState({}, '', `/w/${id}`)
    setFocus(null)
  }
  const saveDraft = async () => {
    if (!work || !cur || draft === null) return
    setSaving(true)
    try {
      const analysis = await analyzeCode(cur.lang, draft, style.lintConfig)
      const r = await addVersion(work, cur, 'manual', draft, analysis)
      addAndShow(r.work, r.version)
      setDraft(null)
    } finally {
      setSaving(false)
    }
  }
  const except = async (reason: string, whole: boolean) => {
    if (!work || !cur || !exTarget) return
    const next = addExceptions(cur, exTarget, reason, whole)
    if (!next) return
    const r = await setExceptions(work, cur, next)
    replaceVersion(r.version, r.work)
    setExTarget(null)
    setFocus(null)
  }
  const unexcept = async (rec: ExceptionRec) => {
    if (!work || !cur) return
    const r = await setExceptions(work, cur, removeException(cur, rec))
    replaceVersion(r.version, r.work)
  }
  const fire = async (parts: Parts) => {
    if (!work || !cur) return
    setSaving(true)
    try {
      const zip = buildZip({ workName: work.name, version: cur, versions, tokensCss: style.tokensCss, checkerCommit: checkerCommitOf(style.tokensCss), parts })
      const r = await fireVersion(work, cur)
      await markFiredByWork(work.projectId, work.id)
      const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }))
      const a = document.createElement('a')
      a.href = url
      a.download = ZIP_NAME(work.name)
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 10000)
      addAndShow(r.work, r.version)
      setFireOpen(false)
    } finally {
      setSaving(false)
    }
  }
  const fork = async () => {
    if (!work || !cur) return
    const r = await forkVersion(work, cur)
    addAndShow(r.work, r.version)
    setTab('code')
  }
  const saveStyle = async () => {
    if (!project || !draftDials) return
    setStyleSaving(true)
    try {
      const next = await saveDials(project, draftDials)
      await restyleProject(next)
      setProject(next)
      setVersions(await listVersions(id))
      setDraftDials(null)
    } finally {
      setStyleSaving(false)
    }
  }
  const dropVersion = async () => {
    if (!work || !delTarget) return
    const r = await removeVersion(work, versions, delTarget.id)
    setWork(r.work)
    setVersions(r.versions)
    setView((vw) => {
      const left = vw.filter((x) => x !== delTarget.id)
      return left.length ? left : [r.work.currentId]
    })
    window.history.replaceState({}, '', `/w/${id}`)
    setDelTarget(null)
  }

  if (missing) {
    return (
      <div className="kiln-app k-wk">
        <header className="k-top">
          <Link to="/" className="k-brand">
            <Icon name="kiln" />
            Kiln<span className="k-sr"> {t('wk.home')}</span>
          </Link>
        </header>
        <div className="k-missing">
          <b>{t('wk.missing')}</b>
          <p className="k-note">{t('wk.missingBody')}</p>
        </div>
      </div>
    )
  }
  if (!work || !cur) return <div className="kiln-app k-wk" aria-busy="true" />

  const shown = view.map((v) => (v === cur.id ? liveCur : byId.get(v))).filter((v): v is Version => !!v)
  const open = openFindings(liveCur ?? cur)
  const errors = open.filter((v) => v.severity === 'error').length
  const fired = cur.source === 'fired'
  const parsed = parse?.id === cur.id
  const fireOk = canFire(cur) && parsed && !parse.err && !edited
  const step = fired ? 3 : cur.source === 'original' ? 0 : fireOk ? 2 : 1
  const count = (v: Version | undefined) => {
    const o = v ? openFindings(v) : []
    const must = o.filter((f) => f.severity === 'error').length
    return { must, review: o.length - must }
  }
  const nowC = count(liveCur)
  const baseC = count(baseCur)
  const ready = !edited || (!!liveA && !!baseA)
  const styleTab = {
    dials,
    onChange: setDraftDials,
    accent,
    edited,
    saving: styleSaving,
    onReset: () => setDraftDials(null),
    onSave: saveStyle,
    score: ready && liveCur ? { score: liveCur.score, ...nowC, dMust: nowC.must - baseC.must, dReview: nowC.review - baseC.review } : null,
    fixed: fixedCount(dials, accent),
  }
  const wOf = (vid: string) => widths[vid] ?? 390
  const total = shown.reduce((s, v) => s + wOf(v.id), 0) + GAP * (shown.length - 1)
  const zoom = Math.min(1, (canvasW - 64) / total)
  const side = shown.length > 1
  const checkSev = !parsed ? undefined : parse.err || errors ? 'err' : open.length ? 'warn' : 'ok'
  const checkText = !parsed ? t('wk.checking') : parse.err ? t('wk.parseFail') : t('wk.checked', { n: open.length })
  const keyText = (p: 'anthropic' | 'openai') => (!lanes.loaded ? t('wk.keyChecking') : lanes.keys[p] ? t('hm.keyYes') : t('hm.keyNo'))
  const widthSeg = (v: Version) => (
    <div className="k-seg" role="group" aria-label={t('wk.width')}>
      {WIDTHS.map((x) => (
        <button key={x} type="button" className={wOf(v.id) === x ? 'is-on' : ''} aria-pressed={wOf(v.id) === x} onClick={() => setWidths({ ...widths, [v.id]: x })}>
          <span className="k-m">{x}</span>
        </button>
      ))}
    </div>
  )

  return (
    <div className="kiln-app k-wk">
      <header className="k-top">
        <Link to="/" className="k-brand">
          <Icon name="kiln" />
          Kiln<span className="k-sr"> {t('wk.home')}</span>
        </Link>
        {project && (
          <Link to={`/p/${project.id}`} className="k-pjchip" aria-label={t('wk.overviewOf', { name: project.name })}>
            <span className="k-pj-av">{[...project.name][0]}</span>
            <b>{project.name}</b>
          </Link>
        )}
        <i className="k-topsep">/</i>
        <BenchSeg projectId={project?.id} current="screen" />
        <ol className="k-steps" aria-label={t('wk.steps')}>
          {STEPS().map((s, i) => (
            <li key={s} className={`${i < step ? 'is-done' : ''} ${i === Math.min(step, 2) ? 'is-now' : ''}`}>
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
                  if (v && v !== work.name) setWork(await renameWork(work, v))
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            ) : (
              <button type="button" className="k-name k-namebtn" title={t('c.rename')} onClick={() => setEditing(true)}>
                {work.name}
              </button>
            )}
            <span>/</span>
            <span>{sourceName(cur.source)}</span>
          </div>
        </div>
        <div className="k-right-tools">
          <div className="k-badge">
            <span>
              {t('wk.score')} <b className={`k-m is-${sevOfScore((liveCur ?? cur).score)}`}>{(liveCur ?? cur).score}</b>
            </span>
            <span>
              {t('wk.issues')} <b className="k-m">{open.length}</b>
            </span>
            <span>
              <Dot sev="err" />
              <b className="k-m">{errors}</b>
              <Dot sev="warn" />
              <b className="k-m">{open.length - errors}</b>
            </span>
          </div>
          <span className="k-firewrap" onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)}>
            <Button variant="fire" className={fired ? 'is-done' : fireOk ? 'is-ready' : ''} icon={fired ? 'check' : 'flame'} disabled={!fireOk} onClick={() => setFireOpen(true)}>
              {fired ? t('wk.fired') : t('hm.step3')}
            </Button>
            {tip && !fireOk && !fired && <span className="k-tip">{edited ? t('sy.fireHold') : open.length > 0 ? t('wk.left', { n: open.length }) : parse?.err ? t('wk.parseFail') : t('wk.checking')}</span>}
          </span>
        </div>
      </header>
      <div className="k-main">
        {composer && <TaskComposer rules={RULES.length} has={hasKey} onStart={startTask} onClose={() => setComposer(false)} />}
        <aside className="k-left">
          <TaskRail tasks={tasks} selId={selTask ?? taskOfWork?.id ?? null} now={now} onOpen={openTask} onNew={() => setComposer(!composer)} />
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
                      className={`k-vitem ${cur.id === v.id ? 'is-cur' : ''} ${depth > 0 ? 'is-child' : ''}`}
                      style={{ marginLeft: depth > 0 ? 12 + (depth - 1) * 10 : 0 }}
                      onClick={(e) => pick(v, e.shiftKey)}
                      role="button"
                      tabIndex={0}
                      aria-label={t('wk.vLabel', { name: sourceName(v.source), n: v.score })}
                      onKeyDown={(e) => e.key === 'Enter' && pick(v, e.shiftKey)}
                    >
                      <div className="k-vl1">
                        <Dot sev={sevOfScore(v.score)} />
                        <span className="k-vname">{sourceName(v.source)}</span>
                        {shown.length > 1 && view.includes(v.id) && <span className="k-onc" title={t('wk.onCanvas')} />}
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
                        {isProtected(v) ? (
                          v.source === 'fired' ? <Icon name="lock" size="xs" className="k-lockic" /> : null
                        ) : (
                          <button
                            type="button"
                            className="k-vdel"
                            aria-label={t('wk.vDelLabel', { name: sourceName(v.source), n: v.score })}
                            title={t('wk.vDel')}
                            onClick={(e) => {
                              e.stopPropagation()
                              setDelTarget(v)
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
          <Panel title={t('wk.importMore')} icon="plus" className="k-impanel">
            <ul className="k-wk-imp" aria-label={t('wk.importWays')}>
              {IMPORT_SOURCES.map((o) => (
                <li key={o.key}>
                  <button type="button" className={o.ready ? '' : 'is-soon'} aria-disabled={!o.ready} onClick={() => (o.ready ? setImportOpen(true) : undefined)}>
                    <Icon name={o.icon} />
                    {o.label}
                    {!o.ready && <i>{t('c.soon')}</i>}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={t('pj.style')} icon="sliders" className="k-base" right={<span className={`k-chip ${edited ? 'is-edited' : ''}`}>{edited ? t('sy.pill') : style.name}</span>}>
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
                <span className="k-val k-m">{exceptedFindings(cur).length}</span>
              </div>
              <div className="k-sec">{t('sb.preview')}</div>
              <div className="k-field">
                {t('wk.showPins')}
                <span className="k-val">
                  <Switch on={pins} onChange={setPins} label={t('wk.showPins')} />
                </span>
              </div>
            </div>
          </Panel>
          <Panel title={t('sy.agents')} icon="link">
            <AgentsCard dials={dials} />
          </Panel>
        </aside>
        {pendingTask ? (
          <main className="k-canvas k-panel" aria-label={t('wk.canvas')} ref={canvasRef}>
            <TaskPending task={pendingTask} now={now} />
          </main>
        ) : (
        <main className="k-canvas" aria-label={t('wk.canvas')} ref={canvasRef}>
          {taskOfWork?.status === 'run' && <TaskRunning task={taskOfWork} again />}
          <div className="k-scroll">
            <div className="k-frames" style={{ zoom, gap: GAP }}>
              {shown.map((v) => (
                <section key={v.id} className="k-frame-wrap" style={{ width: wOf(v.id) }}>
                  <div className="k-fhead">
                    <Dot sev={sevOfScore(v.score)} />
                    <b>{sourceName(v.source)}</b>
                    <span className="k-m">{t('st.score', { n: v.score })}</span>
                    <span className="k-m">{wOf(v.id)}</span>
                    {v.meta && (
                      <span className="k-m" title={t('wk.usage', { model: v.meta.model, n: v.meta.tokens })}>
                        {t('wk.sec', { n: (v.meta.ms / 1000).toFixed(1) })}
                      </span>
                    )}
                    {v.source === 'fired' && <span className="k-chip">{t('wk.readonly')}</span>}
                    <span className="k-grow" />
                    {v.source === 'fired' && (
                      <Button small onClick={fork}>
                        {t('wk.forkHere')}
                      </Button>
                    )}
                    {side && (
                      <>
                        <Button small onClick={() => pick(v, false)}>
                          {t('wk.useThis')}
                        </Button>
                        {widthSeg(v)}
                      </>
                    )}
                  </div>
                  <div className="k-frame">
                    <Frame version={v} tokensCss={previewCss} width={wOf(v.id)} pins={pins} focus={focus} openRule={openRule} onPin={onPin} onShowCode={() => setTab('code')} />
                  </div>
                </section>
              ))}
            </div>
          </div>
          <div className="k-pill" role="toolbar" aria-label={t('wk.canvasTools')}>
            <button type="button" className={`k-pb2 ${pins ? 'is-on' : ''}`} aria-pressed={pins} onClick={() => setPins(!pins)}>
              <Icon name="pin" />
              {t('wk.pins')} <span className="k-m">{open.length}</span>
            </button>
            {!side && (
              <>
                <i className="k-psep" />
                {widthSeg(cur)}
              </>
            )}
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
        </main>
        )}
        {pendingTask ? (
          <TaskSide task={pendingTask} onAsk={() => askAgain(pendingTask)} />
        ) : (
        <Right onAsk={taskOfWork?.status === 'needs' ? () => askAgain(taskOfWork) : undefined} note={taskOfWork && <TaskNote task={taskOfWork} inFoot={taskOfWork.status === 'needs'} onAsk={() => askAgain(taskOfWork)} />} versions={versions} lanes={lanes} onKeys={goKeys} cur={liveCur ?? cur} original={original} tab={tab} setTab={setTab} focus={focus} fix={{ fixed: fix.fixed, busy: fix.busy }} onFix={runFix} onFocus={onFocus} onExcept={setExTarget} onUnexcept={unexcept} onOpenRule={setOpenRule} draft={draft} setDraft={setDraft} saving={saving} onSave={saveDraft} styleTab={styleTab} />
        )}
      </div>
      <StatusBar
        right={
          <>
            <StatusItem dot={lanes.keys.anthropic ? 'ok' : undefined}>Claude {keyText('anthropic')}</StatusItem>
            <StatusItem dot={lanes.keys.openai ? 'ok' : undefined}>GPT {keyText('openai')}</StatusItem>
            <StatusSep />
            <StatusItem icon="sliders">{style.name}</StatusItem>
          </>
        }
      >
        <StatusItem icon={saving ? undefined : 'check'}>{saving ? t('sb.saving') : t('hm.saved')}</StatusItem>
        <StatusSep />
        <StatusItem dot={checkSev}>{checkText}</StatusItem>
        <StatusSep />
        <StatusItem icon="monitor">
          {t('sb.preview')} <span className="k-m">{wOf(cur.id)}</span>
        </StatusItem>
      </StatusBar>
      {importOpen && <ImportSheet busy={importing} onClose={() => setImportOpen(false)} onImport={doImport} />}
      {exTarget && <ExceptionSheet target={exTarget} sameRule={cur.violations.filter((f) => f.ruleId === exTarget.ruleId).length} onClose={() => setExTarget(null)} onSubmit={except} />}
      {fireOpen && <FireSheet workName={work.name} cur={cur} busy={saving} onClose={() => setFireOpen(false)} onFire={fire} />}
      {delTarget && <DeleteVersionSheet version={delTarget} onClose={() => setDelTarget(null)} onDelete={dropVersion} />}
    </div>
  )
}
