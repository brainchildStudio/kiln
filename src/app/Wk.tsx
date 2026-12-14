import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { t } from '../i18n'
import { Link, navigate, useLeaveGuard } from '../router'
import { analyzeCode, autofixCode } from '../lint/client'
import type { Finding } from '../lint/analyze'
import { sourceName, ZIP_NAME, buildZip, checkerCommitOf } from '../fire/bundle'
import { getFigmaToken, getProject, getWork, listVersions, type ExceptionRec, type Project, type Task, type Version, type Work } from '../store/db'
import { colorsOf, ensureDefaultProject, saveContrast, saveDials, styleOf } from '../store/projects'
import { profileOf } from '../profile/model'
import { fixedCount, lintConfigOf, sameDials, tokensCssOf, type StyleDials } from '../profile/style'
import { carryNumbers } from '../lint/numbering'
import { addExceptions, canFire, carryExceptions, exceptedFindings, openFindings, removeException, scoreWith } from '../store/exceptions'
import { addVersion, fireVersion, forkVersion, isProtected, latestFetchOf, originOf, removeVersion, renameWork, saveSamples, setBaseline, setCurrent, setExceptions } from '../store/works'
import './theme.css'
import './kit.css'
import './wk.css'
import { Frame, analysisOf } from './Frame'
import { createExampleWork, importInto, takeStyleRead } from './example'
import { clearStyleStart, hasStyleStart } from './styleStart'
import { IMPORT_SOURCES, type ImportSource } from './benches'
import { ImportSheet, type ImageInput, type ImportInput, type Prefill } from './ImportSheet'
import { imageProblem, readDataUrl } from './image'
import { DropOverlay } from './DropOverlay'
import { useDropImport, usePasteImport } from './paste'
import { StyleReadCard } from './StyleReadCard'
import { Cmp } from './Cmp'
import { compareStyle, paletteOf } from '../profile/compare'
import { importFromUrl } from './urlImport'
import { fetchFigmaFrame, figmaHtml, parseFigmaUrl } from '../figma/rest'
import { samplesFromNodes } from '../profile/figmaSamples'
import { readStyle, type StyleRead, type StyleSamples } from '../profile/read'
import type { StyleOverrides } from '../profile/style'
import { Right, type Tab } from './Panels'
import { measureViewOf, type Theme } from './measureView'
import type { AuditReport, ContrastLevel } from '../preview/measure'
import { CVD_KINDS, cvdFilterId, cvdMatrix, type Cvd } from '../preview/cvd'
import { DEFAULT_CONFIG } from '../lint/vendor/tools/ds-lint/types.ts'
import { fixedCode, type TryEdit } from './fixPick'
import { Icon, type IconName } from './icons'
import { BrandLogo } from './BrandLogo'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, Switch, sevOfScore } from './kit'
import { ago } from './time'
import { useLanes } from './useLanes'
import { TaskComposer, TaskNote, TaskPending, TaskRail, TaskRunning, TaskSide, clearTaskDraft, hasTaskDraft, saveTaskDraft, type TaskDraft } from './Tk'
import { fakeLanes, fixWith, makeWith } from './taskLanes'
import { DEFAULT_TARGET, loadTasks, markFiredByWork, newTask, onTasksChanged, runTask, stopTask, syncTaskWithWork } from '../store/tasks'
import { useAnalysis } from './useLive'
import { restyleProject } from './restyle'
import { AgentsCard } from './Sy'
import { RULES } from '../lint/vendor/rules/rules.ts'
import { MissingWork } from './MissingWork'
import { nextAction, blockedWhy } from './nextAction'
import { rebuildZip, saveZip } from './redownload'
import { DeleteVersionSheet, ExceptionSheet, FireSheet, type Parts } from './Sheets'

const WIDTHS = [390, 768, 1280]
const CVD_LABEL = { none: 'wk.cvdNone', protan: 'wk.cvdProtan', deutan: 'wk.cvdDeutan', tritan: 'wk.cvdTritan', gray: 'wk.cvdGray' } as const

// 색약 보기 필터 정의. 미리보기 iframe 의 CSS filter 가 이름으로 가리킨다
function CvdDefs() {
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
const GAP = 40
const STEPS = () => [
  [t('hm.step1'), t('hm.step1.body')],
  [t('hm.step2'), t('hm.step2.body')],
  [t('hm.stepFix'), t('hm.stepFix.body')],
  [t('hm.step3'), t('hm.step3.body')],
]
const ICON: Record<Version['source'], IconName> = { original: 'clip', autofix: 'wand', 'lane:claude': 'spark', 'lane:gpt': 'spark', manual: 'code', fired: 'flame', image: 'eye', site: 'search' }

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
  const [prefill, setPrefill] = useState<Prefill | undefined>()
  const [importSrc, setImportSrc] = useState<ImportSource['key']>('code')
  const [importing, setImporting] = useState(false)
  const [versions, setVersions] = useState<Version[]>([])
  const [missing, setMissing] = useState(false)
  const [view, setView] = useState<string[]>([])
  const [tab, setTab] = useState<Tab>('check')
  const [pins, setPins] = useState(true)
  const [focus, setFocus] = useState<number | null>(null)
  const [openRule, setOpenRule] = useState<string | undefined>()
  const [widths, setWidths] = useState<Record<string, number>>({})
  const [theme, setTheme] = useState<Theme>('light')
  const [audits, setAudits] = useState<Record<string, AuditReport>>({})
  const [measureFocus, setMeasureFocus] = useState<string | null>(null)
  const [tryEdit, setTryEdit] = useState<TryEdit | null>(null)
  const [cvd, setCvd] = useState<Cvd>('none')
  const [picking, setPicking] = useState(false)
  const [fix, setFix] = useState<{ fixed: number; text: string; busy: boolean }>({ fixed: 0, text: '', busy: true })
  const [editing, setEditing] = useState(false)
  const [tip, setTip] = useState(false)
  const [mob, setMob] = useState<null | 'left' | 'right'>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [exTarget, setExTarget] = useState<Finding | null>(null)
  const [fireOpen, setFireOpen] = useState(false)
  const [delTarget, setDelTarget] = useState<Version | null>(null)
  const [draftDials, setDraftDials] = useState<StyleDials | null>(null)
  const [styleSaving, setStyleSaving] = useState(false)
  const [readCard, setReadCard] = useState<StyleRead | null>(null)
  const [site, setSite] = useState<{ key: string; samples: StyleSamples } | null>(null)
  const [remeasure, setRemeasure] = useState(0)
  const [rechecking, setRechecking] = useState(false)
  const [cmpNote, setCmpNote] = useState<{ id: string; text: string } | null>(null)
  const [parse, setParse] = useState<{ id: string; err: string | null } | null>(null)
  const [canvasRef, canvasW] = useCanvasWidth()
  const [tasks, setTasks] = useState<Task[]>([])
  const [composer, setComposer] = useState(hasTaskDraft)
  const [selTask, setSelTask] = useState<string | null>(null)
  const [failMsg, setFailMsg] = useState<string | null>(null)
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
      if (w.sourceUrl) setTab('compare')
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
  // 비교 기준: 원본, 없으면 일·이미지로 만든 첫 판(works.ts originOf)
  const original = originOf(versions)

  // 스타일 탭: 저장 전 편집값은 이 화면에서만 쓴다(미리보기, 점검, 점수). 저장하면 프로젝트 기준이 된다
  const accent = profileOf(project ?? undefined).accent
  const dials = draftDials ?? style.dials
  const edited = !sameDials(dials, style.dials)
  useLeaveGuard(edited, t('sy.leaveUnsaved'))
  const previewCss = edited ? tokensCssOf(dials, accent) : style.tokensCss
  const dialKey = JSON.stringify(dials)
  const liveA = useAnalysis(cur, lintConfigOf(dials, accent), dialKey, edited)
  const baseA = useAnalysis(cur, lintConfigOf(style.dials, accent, true), JSON.stringify(style.dials), edited)
  const asVersion = (v: Version, a: { findings: Finding[] }): Version => {
    const violations = carryNumbers(v.violations, a.findings)
    const exceptions = carryExceptions(v, violations)
    return { ...v, violations, exceptions, score: scoreWith({ violations, exceptions }) }
  }
  // 주소·Figma 작업의 머리 배지가 쓰는 일치율(비교 탭과 같은 계산)
  const siteSamples = cur?.samples ?? (cur && site && site.key === `${cur.id}:${remeasure}` ? site.samples : null)
  const cmpNow = useMemo(() => (work?.sourceUrl && siteSamples ? compareStyle(siteSamples, style.dials, accent) : null), [work?.sourceUrl, siteSamples, style.dials, accent])
  const liveCur = cur && edited && liveA ? asVersion(cur, liveA) : cur
  const baseCur = cur && edited && baseA ? asVersion(cur, baseA) : cur

  // 화면 동작은 실패해도 멈추지 않고 한 줄로 알린다
  const guard =
    <A extends unknown[]>(f: (...a: A) => Promise<void>) =>
    async (...a: A) => {
      setFailMsg(null)
      try {
        await f(...a)
      } catch (e) {
        setFailMsg(e instanceof Error && e.message ? e.message : t('wk.actionFail'))
      }
    }
  // 사용자가 판을 바꾼 뒤 이 작업에 연결된 일의 점수와 상태를 다시 계산한다
  const syncTask = (w: Work, vs: Version[]) => syncTaskWithWork(w, vs).catch(() => {})
  const lanes = useLanes({
    work,
    cur,
    versions,
    lintConfig: style.lintConfig,
    onMade: (w, made, ids) => {
      setWork(w)
      setVersions((vs) => [...vs, ...made])
      void syncTask(w, [...versionsRef.current, ...made])
      setView(ids)
      window.history.replaceState({}, '', `/w/${id}${ids.length > 1 ? `?v=${ids.join(',')}` : ''}`)
      setFocus(null)
    },
  })
  const doImport = guard(async (i: ImportInput) => {
    if (!work) return
    setImporting(true)
    try {
      const w = await importInto(work.projectId, i)
      navigate(`/w/${w.id}`)
    } finally {
      setImporting(false)
    }
  })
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
  const taskOfWork = tasks.find((k) => k.workId === id)
  const pendingTask = tasks.find((k) => k.id === selTask)
  const hasKey = { anthropic: fakeLanes() || !!lanes.keys.anthropic, openai: fakeLanes() || !!lanes.keys.openai }
  const launch = (k: Task) => {
    setTasks((ts) => [k, ...ts.filter((x) => x.id !== k.id)])
    runTask(k, { make: makeWith(lanes.keys, style), fix: fixWith(lanes.keys, style), analyze: (l, c) => analyzeCode(l, c, style.lintConfig) }).catch(() => setFailMsg(t('wk.actionFail')))
  }
  // 키가 없어 키 설정으로 갈 때는 쓰던 글을 두고 가서, 돌아오면 그대로 다시 열린다
  const startTask = (o: TaskDraft) => {
    if (!work) return
    if (o.agents.some((p) => !hasKey[p])) {
      saveTaskDraft(o)
      return goKeys()
    }
    clearTaskDraft()
    const k = newTask({ projectId: work.projectId, ...o, fallbackName: t('im.untitled') })
    setComposer(false)
    setSelTask(k.id)
    launch(k)
  }
  // 그림으로 시안 만들기: 일 맡기기의 만들기 길로, 첫 판이 이미지 출처가 된다. 키가 없으면 그림을 둔 채 키 설정으로 간다
  const startImage = (i: ImageInput) => {
    setImportOpen(false)
    setPrefill(undefined)
    startTask({ prompt: t('im.imgPrompt'), refs: [i.ref], agents: i.agents, target: DEFAULT_TARGET, origin: 'image', name: i.name })
  }
  // 어디서든 붙여넣기: 입력칸에 초점이 없을 때 그림은 이미지 길로, 코드는 가져오기 시트로(확인 뒤에 저장)
  // 어디서든 붙여넣기, 끌어 놓기: 입력칸에 초점이 없을 때 그림은 이미지 길로, 코드는 가져오기 시트로(확인 뒤에 저장)
  const onPasted = async (p: Parameters<Parameters<typeof usePasteImport>[1]>[0], files: File[]) => {
    if (p.kind === 'code') {
      setPrefill({ code: p.code, lang: p.lang })
      setImportSrc('code')
      return setImportOpen(true)
    }
    const f = files[p.index]
    if (imageProblem(f)) return setFailMsg(t('im.imgBig'))
    setPrefill({ image: await readDataUrl(f) })
    setImportSrc('image')
    setImportOpen(true)
  }
  const importIdle = !importOpen && !composer && !exTarget && !fireOpen && !delTarget
  usePasteImport(importIdle, onPasted)
  const dragging = useDropImport(importIdle, onPasted, () => setFailMsg(t('dnd.big')))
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
      if (window.matchMedia('(max-width: 760px)').matches) setMob('right')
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
  const pick = guard(async (v: Version, multi: boolean) => {
    if (multi) {
      const next = view.includes(v.id) ? view.filter((x) => x !== v.id) : [...view, v.id].slice(-3)
      if (next.length) show(next)
      return
    }
    if (work && work.currentId !== v.id) {
      const w = await setCurrent(work, v.id)
      setWork(w)
      await syncTask(w, versions)
    }
    show([v.id])
  })
  const runFix = guard(async () => {
    if (!work || !cur) return
    setFix((f) => ({ ...f, busy: true }))
    try {
      const analysis = await analyzeCode(cur.lang, fix.text, style.lintConfig)
      const r = await addVersion(work, cur, 'autofix', fix.text, analysis)
      addAndShow(r.work, r.version)
    } finally {
      setFix((f) => ({ ...f, busy: false }))
    }
  })

  const replaceVersion = (v: Version, w: Work) => {
    setWork(w)
    setVersions((vs) => vs.map((x) => (x.id === v.id ? v : x)))
    void syncTask(w, versions.map((x) => (x.id === v.id ? v : x)))
  }
  const addAndShow = (w: Work, v: Version) => {
    setWork(w)
    setVersions((vs) => [...vs, v])
    void syncTask(w, [...versions, v])
    setView([v.id])
    window.history.replaceState({}, '', `/w/${id}`)
    setFocus(null)
    setTryEdit(null)
  }
  const saveDraft = guard(async () => {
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
  })
  // 고칠 값 후보 하나를 코드에 반영해 새 판으로 둔다(되돌리기는 판 기록)
  const applyPick = guard(async (f: Finding, text: string, all: boolean) => {
    if (!work || !cur) return
    const r0 = fixedCode(cur.code, openFindings(liveCur ?? cur), f, text, all)
    if (!r0) throw new Error(t('fx.stale'))
    setPicking(true)
    try {
      const analysis = await analyzeCode(cur.lang, r0.code, style.lintConfig)
      const r = await addVersion(work, cur, 'autofix', r0.code, analysis)
      addAndShow(r.work, r.version)
    } finally {
      setPicking(false)
    }
  })
  const setLevel = guard(async (l: ContrastLevel) => {
    if (!project) return
    setProject(await saveContrast(project, l))
  })
  const except = guard(async (reason: string, whole: boolean) => {
    if (!work || !cur || !exTarget) return
    const next = addExceptions(cur, exTarget, reason, whole)
    if (!next) return
    const r = await setExceptions(work, cur, next)
    replaceVersion(r.version, r.work)
    setExTarget(null)
    setFocus(null)
  })
  const unexcept = guard(async (rec: ExceptionRec) => {
    if (!work || !cur) return
    const r = await setExceptions(work, cur, removeException(cur, rec))
    replaceVersion(r.version, r.work)
  })
  const fire = guard(async (parts: Parts) => {
    if (!work || !cur) return
    setSaving(true)
    try {
      const zip = buildZip({ workName: work.name, version: cur, versions, tokensCss: style.tokensCss, checkerCommit: checkerCommitOf(style.tokensCss), parts })
      const r = await fireVersion(work, cur)
      await markFiredByWork(work.projectId, work.id)
      saveZip(zip, ZIP_NAME(work.name))
      addAndShow(r.work, r.version)
      setFireOpen(false)
    } finally {
      setSaving(false)
    }
  })
  // 구운 뒤에도 같은 묶음을 다시 받는다(새 판을 만들지 않는다)
  const redownload = guard(async () => {
    if (!work || !cur) return
    const z = rebuildZip({ workName: work.name, version: cur, versions, tokensCss: style.tokensCss })
    saveZip(z.bytes, z.name)
  })
  const fork = guard(async () => {
    if (!work || !cur) return
    const r = await forkVersion(work, cur)
    addAndShow(r.work, r.version)
    setTab('code')
  })
  const saveStyle = guard(async () => {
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
  })
  // 읽은 스타일 적용: 다이얼 저장 뒤 이 프로젝트의 작업을 새 기준으로 다시 점검한다(카드, 그림 시트 공용)
  const applyRead = async (o: StyleOverrides) => {
    if (!project) return
    setStyleSaving(true)
    try {
      const next = await saveDials(project, { ...style.dials, ...o })
      await restyleProject(next)
      setProject(next)
      setVersions(await listVersions(id))
      setReadCard(null)
      setImportOpen(false)
      setPrefill(undefined)
    } finally {
      setStyleSaving(false)
    }
  }
  // 방금 가져온 작업이 처음 그려지면 그 값에서 스타일을 읽는다
  useEffect(() => setReadCard(null), [id])
  const onStyleRead = (s: StyleSamples) => {
    if (cur) setSite({ key: `${cur.id}:${remeasure}`, samples: s })
    // 주소로 받아 온 판은 측정값을 판마다 저장한다(「지난번과 차이」가 견주는 값)
    if (work?.sourceUrl && cur && !cur.samples && (cur.source === 'original' || cur.source === 'site')) {
      const vid = cur.id
      saveSamples(work, cur, s)
        .then((nv) => setVersions((vs) => vs.map((v) => (v.id === vid ? { ...v, samples: nv.samples } : v))))
        .catch(() => {})
    }
    // 주소로 가져온 작업은 비교 탭이 같은 값을 보여 주므로 카드를 따로 띄우지 않는다
    if (takeStyleRead(id) && !work?.sourceUrl) setReadCard(readStyle(s))
  }
  // 비교 탭의 동작: 읽은 값을 기준으로 가져오기는 읽은 스타일 적용과 같은 길
  const adoptSite = guard(async (o: StyleOverrides, toStyle: boolean) => {
    await applyRead(o)
    clearStyleStart(id)
    if (toStyle && project) navigate(`/p/${project.id}/style`)
  })
  // 다시 확인: 같은 주소를 다시 받아 와 가장 최근에 받아 온 판과 견준다. 같으면 지금 판을 다시 재고,
  // 달라졌으면 그 판 아래에 「다시 가져옴」 판으로 붙인다(작업은 하나, 이전 판은 그대로 남음)
  const recheck = guard(async () => {
    if (!work?.sourceUrl) return
    setRechecking(true)
    setCmpNote(null)
    try {
      const ref = parseFigmaUrl(work.sourceUrl)
      if (ref) {
        const r = await fetchFigmaFrame(await getFigmaToken(), ref.fileKey, ref.nodeId)
        if (!r.ok) return setCmpNote({ id, text: r.error })
        const samples = samplesFromNodes([r.root]).samples
        const base = latestFetchOf(versions)
        // 값이 같아도 그림이 임시 주소(만료됨)로 들어간 판이면 새 그림으로 판을 붙인다
        if (!base) return
        if (JSON.stringify(base.samples) === JSON.stringify(samples) && base.code.includes('src="data:')) return setCmpNote({ id, text: t('cmp.recheckSameFigma') })
        const code = figmaHtml(r.name, r.imageDataUrl ?? r.imageUrl ?? '')
        const a = await addVersion(work, base, 'site', code, await analyzeCode('html', code, style.lintConfig), undefined, samples)
        addAndShow(a.work, a.version)
        return setCmpNote({ id, text: t('cmp.recheckNew') })
      }
      const r = await importFromUrl(work.sourceUrl)
      if (!r.ok) throw new Error(r.error)
      const base = latestFetchOf(versions)
      if (!base || base.code === r.input.code) {
        setSite(null)
        setRemeasure((n) => n + 1)
        setCmpNote({ id, text: t('cmp.recheckSame') })
        return
      }
      const analysis = await analyzeCode(r.input.lang, r.input.code, style.lintConfig)
      const a = await addVersion(work, base, 'site', r.input.code, analysis)
      addAndShow(a.work, a.version)
      setCmpNote({ id, text: t('cmp.recheckNew') })
    } finally {
      setRechecking(false)
    }
  })
  const dropVersion = guard(async () => {
    if (!work || !delTarget) return
    const r = await removeVersion(work, versions, delTarget.id)
    setWork(r.work)
    setVersions(r.versions)
    void syncTask(r.work, r.versions)
    setView((vw) => {
      const left = vw.filter((x) => x !== delTarget.id)
      return left.length ? left : [r.work.currentId]
    })
    window.history.replaceState({}, '', `/w/${id}`)
    setDelTarget(null)
  })

  if (missing) return <MissingWork />
  if (!work || !cur) return <div className="kiln-app k-wk" aria-busy="true" />

  const shown = view.map((v) => (v === cur.id ? liveCur : byId.get(v))).filter((v): v is Version => !!v)
  const open = openFindings(liveCur ?? cur)
  const errors = open.filter((v) => v.severity === 'error').length
  const fired = cur.source === 'fired'
  const parsed = parse?.id === cur.id
  const fireOk = canFire(cur) && parsed && !parse.err && !edited
  // 원본을 보는 중이면 가져오기는 끝나고 점검 중, 고친 판이면 고치기, 굽기 가능하면 굽기
  const step = fired ? 4 : cur.id === original?.id ? 1 : fireOk ? 3 : 2
  // 오른쪽 패널 바닥 「지금 할 일」 바의 단계. 굽기가 막힌 이유도 여기서 나온다
  const next = nextAction({ fired, edited, parsed, parseErr: !!parse?.err, open: open.length, fixable: fix.fixed, fixBusy: fix.busy })
  const fireWhy = blockedWhy(next) ?? ''
  // 남은 곳으로: 지금 보는 곳 다음 것을 짚는다(누를 때마다 한 칸씩)
  const goRest = () => {
    if (!open.length) return
    const at = open.findIndex((v) => v.n === focus)
    setTab('check')
    setFocus(open[(at + 1) % open.length].n)
  }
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
  const level: ContrastLevel = project?.contrast ?? 'AA'
  const auditOf = (vid: string, th: Theme) => audits[`${vid}|${th}|${wOf(vid)}|${level}`]
  const pickCtx = { palette: paletteOf(dials, accent).filter((p) => p.theme === 'light'), maxDist: (style.lintConfig ?? DEFAULT_CONFIG).maxColorDistance }
  const measure = cur ? measureViewOf(auditOf(cur.id, 'light'), auditOf(cur.id, 'dark'), theme, open) : null
  const isUrl = !!work.sourceUrl
  const shownTab: Tab = tab === 'compare' && !isUrl ? 'check' : tab
  const siteNow = siteSamples
  // 「지난번과 차이」가 견줄 판: 기준선으로 고정한 판, 없으면 직전에 받아 온 판
  const fetched = versions.filter((v) => (v.source === 'original' || v.source === 'site') && v.samples)
  const baseV = work.baselineId ? fetched.find((v) => v.id === work.baselineId) : undefined
  const prevV = fetched.filter((v) => v.createdAt < cur.createdAt).sort((a, b) => b.createdAt - a.createdAt)[0]
  const ref0 = baseV && baseV.id !== cur.id ? { kind: 'base' as const, samples: baseV.samples! } : prevV && !(baseV && baseV.id === cur.id) ? { kind: 'prev' as const, samples: prevV.samples! } : null
  const pinBaseline = guard(async (on: boolean) => {
    if (on && !cur.samples && siteNow) {
      const nv = await saveSamples(work, cur, siteNow)
      setVersions((vs) => vs.map((v) => (v.id === nv.id ? nv : v)))
    }
    setWork(await setBaseline(work, on ? cur.id : null))
  })
  const auditNow = auditOf(cur.id, theme) ?? auditOf(cur.id, 'light')
  // 비교 탭에서는 걸린 곳 전부를 미리보기 핀으로 보인다(점검 탭은 정적 점검과 겹치는 것을 뺀 것)
  const measuredPins = shownTab === 'compare' ? auditNow?.items : measure?.pins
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
    <div className={`kiln-app k-wk ${isUrl ? 'is-url' : ''} ${mob ? `is-m-${mob}` : ''}`}>
      <CvdDefs />
      <header className="k-top">
        <button type="button" className="k-mbtn" aria-label={t('wk.mMenu')} aria-expanded={mob === 'left'} onClick={() => setMob(mob === 'left' ? null : 'left')}>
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
            {isUrl ? (
              // 주소·Figma 로 만든 작업은 비교 일치율이 주 숫자, 화면 점검 건수는 보조
              <>
                <span>
                  {t('wk.match')} <b className={`k-m is-${cmpNow?.score != null ? sevOfScore(cmpNow.score) : 'warn'}`}>{cmpNow?.score != null ? `${cmpNow.score}%` : '-'}</b>
                </span>
                <span className="k-badge-sub">{auditNow ? t('cmp.issues', { n: auditNow.items.length }) : t('cmp.auditWait')}</span>
              </>
            ) : (
              <span>
                {t('wk.score')} <b className={`k-m is-${sevOfScore((liveCur ?? cur).score)}`}>{(liveCur ?? cur).score}</b>
              </span>
            )}
            {/* 예외로 둔 것이 있으면 점수가 그만큼 후해졌다는 걸 점수 바로 옆에 같이 보인다 */}
            {(liveCur ?? cur).exceptions.length > 0 && (
              <span title={t('wk.exceptedTip')}>
                {t('wk.excepted')} <b className="k-m">{(liveCur ?? cur).exceptions.length}</b>
              </span>
            )}
            {!isUrl && (
              <span>
                {t('wk.issues')} <b className="k-m">{open.length}</b>
              </span>
            )}
            {!isUrl && (
              <span>
                <Dot sev="err" />
                <b className="k-m">{errors}</b>
                <Dot sev="warn" />
                <b className="k-m">{open.length - errors}</b>
              </span>
            )}
          </div>
          <span className="k-firewrap" onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)}>
            {/* 헤더의 굽기는 보조 단추. 주황 주 행동은 오른쪽 패널 바닥 바 하나에만 둔다 */}
            <Button className={fired ? 'is-done' : ''} icon={fired ? 'check' : 'flame'} disabled={!fireOk} onClick={() => setFireOpen(true)} aria-describedby={!fireOk && !fired ? 'k-fire-why' : undefined}>
              {fired ? t('wk.fired') : t('hm.step3')}
            </Button>
            {!fireOk && !fired && (
              <span id="k-fire-why" className={tip ? 'k-tip' : 'k-sr'}>
                {fireWhy}
              </span>
            )}
          </span>
        </div>
      </header>
      {failMsg && (
        <p className="k-tk-warn" role="alert">
          {failMsg}
        </p>
      )}
      {mob && <button type="button" className="k-mscrim" aria-label={t('wk.mClose')} onClick={() => setMob(null)} />}
      {mob && (
        <button type="button" className="k-mclose" onClick={() => setMob(null)}>
          <Icon name="close" />
          {t('wk.mClose')}
        </button>
      )}
      <div className={`k-main ${isUrl ? 'is-cmp' : ''}`}>
        {composer && <TaskComposer rules={RULES.length} has={hasKey} onStart={startTask} onClose={() => (clearTaskDraft(), setComposer(false))} />}
        <aside className="k-left" onClick={(e) => (e.target as HTMLElement).closest('.k-vitem') && setMob(null)}>
          <TaskRail tasks={tasks} selId={selTask ?? taskOfWork?.id ?? null} onOpen={openTask} onNew={() => setComposer(!composer)} />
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
                  <button type="button" className={o.ready ? '' : 'is-soon'} aria-disabled={!o.ready} onClick={() => (o.ready ? (setImportSrc(o.key), setPrefill(undefined), setImportOpen(true)) : undefined)}>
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
            <TaskPending task={pendingTask} onStop={() => stopTask(pendingTask.id)} onKeys={goKeys} />
          </main>
        ) : (
        <main className="k-canvas" aria-label={t('wk.canvas')} ref={canvasRef}>
          {taskOfWork?.status === 'run' && <TaskRunning task={taskOfWork} again onStop={() => stopTask(taskOfWork.id)} />}
          {readCard && (
            <div className="k-sr-wrap">
              <StyleReadCard read={readCard} source="code" busy={styleSaving} onApply={() => guard(() => applyRead(readCard.overrides))()} onDismiss={() => setReadCard(null)} />
            </div>
          )}
          <div className="k-scroll">
            <div className="k-frames" style={{ zoom, gap: GAP }}>
              {shown.map((v) => (
                <section key={v.id === cur.id ? `${v.id}:${remeasure}` : v.id} className="k-frame-wrap" style={{ width: wOf(v.id) }}>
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
                    <Frame version={v} tokensCss={previewCss} width={wOf(v.id)} pins={pins} focus={focus} openRule={openRule} theme={theme} level={level} cvd={cvd} tryEdit={v.id === cur.id ? tryEdit : null} onAudit={(r) => setAudits((a) => ({ ...a, [`${v.id}|${r.theme}|${r.width}|${r.level ?? 'AA'}`]: r }))} onStyleRead={v.id === cur.id ? onStyleRead : undefined} measured={v.id === cur.id ? measuredPins : undefined} measuredFocus={measureFocus} onMeasuredPin={(k) => (setTab(shownTab === 'compare' ? 'compare' : 'check'), window.matchMedia('(max-width: 760px)').matches && setMob('right'), setMeasureFocus(measureFocus === k ? null : k))} onPin={onPin} onShowCode={() => setTab('code')} />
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
            <div className="k-seg" role="group" aria-label={t('wk.theme')}>
              {(['light', 'dark'] as const).map((x) => (
                <button key={x} type="button" className={theme === x ? 'is-on' : ''} aria-pressed={theme === x} onClick={() => setTheme(x)}>
                  {t(x === 'light' ? 'wk.themeLight' : 'wk.themeDark')}
                </button>
              ))}
            </div>
            <i className="k-psep" />
            <select className={`k-cvd ${cvd !== 'none' ? 'is-on' : ''}`} aria-label={t('wk.cvd')} title={t('wk.cvd')} value={cvd} onChange={(e) => setCvd(e.target.value as Cvd)}>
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
        </main>
        )}
        {pendingTask ? (
          <TaskSide task={pendingTask} onAsk={() => askAgain(pendingTask)} onKeys={goKeys} />
        ) : (
        <Right onAsk={taskOfWork?.status === 'needs' ? () => askAgain(taskOfWork) : undefined} note={taskOfWork && <TaskNote task={taskOfWork} inFoot={taskOfWork.status === 'needs'} onAsk={() => askAgain(taskOfWork)} onKeys={goKeys} />} versions={versions} lanes={lanes} onKeys={goKeys} cur={liveCur ?? cur} pick={{ ctx: pickCtx, code: cur.code, busy: picking, onTry: setTryEdit, onApply: applyPick }} level={level} onLevel={setLevel} measure={measure} measureFocus={measureFocus} onMeasureFocus={setMeasureFocus} basis={{ example: work.example, show: !style.custom && !fired, cardUp: !!readCard, ready: !!siteNow, onRead: () => siteNow && setReadCard(readStyle(siteNow)) }} original={original} tab={shownTab} setTab={setTab} compare={work.sourceUrl ? <Cmp code={cur.code} url={work.sourceUrl} dials={style.dials} accent={accent} samples={siteNow} audit={auditNow} focusKey={measureFocus} onFocus={setMeasureFocus} adopting={styleSaving} onAdopt={adoptSite} autoStart={hasStyleStart(id)} onStartDismiss={() => clearStyleStart(id)} ref0={ref0} pinned={work.baselineId === cur.id} onPin={cur.source === 'original' || cur.source === 'site' ? () => pinBaseline(true) : undefined} onUnpin={() => pinBaseline(false)} rechecking={rechecking} onRecheck={recheck} note={cmpNote?.id === id ? cmpNote.text : ''} /> : undefined} focus={focus} fix={{ fixed: fix.fixed, busy: fix.busy }} onFix={runFix} next={next} onRest={goRest} onFire={() => setFireOpen(true)} onRedownload={redownload} onFocus={onFocus} onExcept={setExTarget} onUnexcept={unexcept} onOpenRule={setOpenRule} draft={draft} setDraft={setDraft} saving={saving} onSave={saveDraft} styleTab={styleTab} />
        )}
      </div>
      <div className="k-mdock">
        <button type="button" className="k-mdock-b" aria-expanded={mob === 'right'} onClick={() => setMob('right')}>
          <Icon name="checks" />
          {t('wk.mPanel')} <span className="k-m">{open.length}</span>
        </button>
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
      {dragging && <DropOverlay />}
      {importOpen && <ImportSheet initial={importSrc} prefill={prefill} has={hasKey} onApplyStyle={applyRead} busy={importing} onClose={() => (setImportOpen(false), setPrefill(undefined))} onImport={doImport} onImage={startImage} />}
      {exTarget && <ExceptionSheet target={exTarget} sameRule={cur.violations.filter((f) => f.ruleId === exTarget.ruleId).length} onClose={() => setExTarget(null)} onSubmit={except} />}
      {fireOpen && <FireSheet workName={work.name} cur={cur} busy={saving} onClose={() => setFireOpen(false)} onFire={fire} />}
      {delTarget && <DeleteVersionSheet version={delTarget} onClose={() => setDelTarget(null)} onDelete={dropVersion} />}
    </div>
  )
}
