// 작업대 화면: 상태를 쥐고 부품을 잇는다. 덩어리마다 workbench/ 의 파일을 연다
// 머리 Header, 캔버스 Canvas, 왼쪽 패널 LeftPanels, 시트 useSheets·SheetLayer, 굽기 fireFlow,
// 고치기 editActions, 판 기록 versionActions, 비교 compare, 스타일 기준 styleActions, 일 맡기기 useTasks
import { useCallback, useEffect, useMemo, useState } from 'react'
import { t } from '../i18n'
import { navigate, useLeaveGuard } from '../router'
import type { Finding } from '../lint/analyze'
import { carryNumbers } from '../lint/numbering'
import { RULES } from '../lint/vendor/rules/rules.ts'
import { DEFAULT_CONFIG } from '../lint/vendor/tools/ds-lint/types.ts'
import type { ExceptionRec, Version, Work } from '../store/db'
import { carryExceptions, exceptedFindings, openFindings, scoreWith } from '../store/exceptions'
import { styleOf } from '../store/projects'
import { DEFAULT_TARGET, stopTask, syncTaskWithWork } from '../store/tasks'
import { originOf } from '../store/works'
import { paletteOf } from '../profile/compare'
import { profileOf } from '../profile/model'
import { readStyle, type StyleRead } from '../profile/read'
import { fixedCount, lintConfigOf, sameDials, tokensCssOf, type StyleDials } from '../profile/style'
import type { Cvd } from '../preview/cvd'
import type { AuditReport, ContrastLevel } from '../preview/measure'
import './theme.css'
import './kit.css'
import './wk.css'
import { Cmp } from './Cmp'
import { DropOverlay } from './DropOverlay'
import { importInto } from './example'
import type { TryEdit } from './fixPick'
import { imageProblem, readDataUrl } from './image'
import type { ImageInput, ImportInput } from './ImportSheet'
import { Panel } from './kit'
import { measureViewOf, type Theme } from './measureView'
import { MissingWork } from './MissingWork'
import { Right, type Tab } from './Panels'
import { useDropImport, usePasteImport } from './paste'
import { StyleReadCard } from './StyleReadCard'
import { clearStyleStart, hasStyleStart } from './styleStart'
import { AgentsCard } from './Sy'
import { TaskComposer, TaskNote, TaskPending, TaskRail, TaskRunning, TaskSide, clearTaskDraft } from './Tk'
import { useLanes } from './useLanes'
import { useAnalysis } from './useLive'
import type { Base } from './workbench/base'
import { MobileClose, MobileDock, WkStatus } from './workbench/Chrome'
import { CanvasFrames, CanvasPill, CvdDefs, GAP, WidthSeg, useCanvasWidth, type FrameProps } from './workbench/Canvas'
import { compareActions, refOf, useCompare } from './workbench/compare'
import { editActions, useAutofixPreview } from './workbench/editActions'
import { fireActions, fireStateOf, useParseCheck } from './workbench/fireFlow'
import { makeGuard } from './workbench/guard'
import { HeaderFire, ScoreBadge, WkHeader } from './workbench/Header'
import { ImportPanel, StylePanel, VersionsPanel } from './workbench/LeftPanels'
import { SheetLayer } from './workbench/SheetLayer'
import { styleActions, styleScoreOf } from './workbench/styleActions'
import { useSheets } from './workbench/useSheets'
import { useTasks } from './workbench/useTasks'
import { useWorkData } from './workbench/useWork'
import { versionActions } from './workbench/versionActions'

const isNarrow = () => window.matchMedia('(max-width: 760px)').matches

export function Wk({ id }: { id: string }) {
  const [tab, setTab] = useState<Tab>('check')
  const { work, setWork, project, setProject, versions, setVersions, missing, view, setView, versionsRef, refreshWork } = useWorkData(id, () => setTab('compare'))
  const sheets = useSheets()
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
  const [mob, setMob] = useState<null | 'left' | 'right'>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [lastEx, setLastEx] = useState<ExceptionRec[]>([])
  const [draftDials, setDraftDials] = useState<StyleDials | null>(null)
  const [styleSaving, setStyleSaving] = useState(false)
  const [readCard, setReadCard] = useState<StyleRead | null>(null)
  const [failMsg, setFailMsg] = useState<string | null>(null)
  const [canvasRef, canvasW] = useCanvasWidth()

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
  const cmp = useCompare(work, cur, style.dials, accent)
  const { siteSamples, cmpNow, remeasure, rechecking, cmpNote } = cmp
  const liveCur = cur && edited && liveA ? asVersion(cur, liveA) : cur
  const baseCur = cur && edited && baseA ? asVersion(cur, baseA) : cur

  const guard = makeGuard(setFailMsg)
  const syncTask = (w: Work, vs: Version[]) => syncTaskWithWork(w, vs).catch(() => {})
  const base: Base = { id, work, cur, versions, lintConfig: style.lintConfig, guard }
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
    sheets.setImporting(true)
    try {
      const w = await importInto(work.projectId, i)
      navigate(`/w/${w.id}`)
    } finally {
      sheets.setImporting(false)
    }
  })
  const goKeys = () => navigate('/settings#keys', false, { from: `/w/${id}` })
  const { tasks, composer, setComposer, selTask, taskOfWork, pendingTask, hasKey, startTask, askAgain, openTask } = useTasks({ id, work, versionsRef, refreshWork, keys: lanes.keys, style, onFail: setFailMsg, goKeys })
  // 그림으로 시안 만들기: 일 맡기기의 만들기 길로, 첫 판이 이미지 출처가 된다. 키가 없으면 그림을 둔 채 키 설정으로 간다
  const startImage = (i: ImageInput) => {
    sheets.closeImport()
    startTask({ prompt: t('im.imgPrompt'), refs: [i.ref], agents: i.agents, target: DEFAULT_TARGET, origin: 'image', name: i.name })
  }
  // 어디서든 붙여넣기, 끌어 놓기: 입력칸에 초점이 없을 때 그림은 이미지 길로, 코드는 가져오기 시트로(확인 뒤에 저장)
  const onPasted = async (p: Parameters<Parameters<typeof usePasteImport>[1]>[0], files: File[]) => {
    if (p.kind === 'code') return sheets.openImport('code', { code: p.code, lang: p.lang })
    const f = files[p.index]
    if (imageProblem(f)) return setFailMsg(t('im.imgBig'))
    sheets.openImport('image', { image: await readDataUrl(f) })
  }
  const importIdle = !sheets.anyOpen && !composer
  usePasteImport(importIdle, onPasted)
  const dragging = useDropImport(importIdle, onPasted, () => setFailMsg(t('dnd.big')))

  const [fix, setFix] = useAutofixPreview(cur, style.lintConfig)
  const parse = useParseCheck(cur)
  // 편집 중인 글은 판이 바뀌면 버린다
  useEffect(() => setDraft(null), [cur?.id])

  // 목록 줄과 핀은 같은 번호를 가리킨다. 다시 누르면 초점이 풀린다
  const onFocus = useCallback((n: number) => setFocus((f) => (f === n ? null : n)), [])
  const onPin = useCallback((n: number) => {
    setTab('check')
    if (isNarrow()) setMob('right')
    setFocus((f) => (f === n ? null : n))
  }, [])

  const { pick, addAndShow, replaceVersion, dropVersion } = versionActions(base, { view, syncTask, setWork, setVersions, setView, setFocus, setTryEdit, delTarget: sheets.delTarget, closeDelete: () => sheets.setDelTarget(null) })
  const closeException = () => {
    sheets.setExTarget(null)
    setFocus(null)
  }
  const { runFix, saveDraft, applyPick, except, unexcept, unexceptMany } = editActions(base, { liveCur, fixText: fix.text, draft, exTarget: sheets.exTarget, addAndShow, replaceVersion, setFix, setSaving, setPicking, setDraft, closeException, setLastEx })
  const { fire, redownload, fork } = fireActions(base, { tokensCss: style.tokensCss, addAndShow, setSaving, closeFire: () => sheets.setFireOpen(false), setTab })
  const closeRead = () => {
    setReadCard(null)
    sheets.closeImport()
  }
  const { setLevel, saveStyle, applyRead, adoptSite } = styleActions({ id, project, setProject, setVersions, dials: style.dials, draftDials, setDraftDials, setStyleSaving, closeRead, guard })
  // 방금 가져온 작업이 처음 그려지면 그 값에서 스타일을 읽는다
  useEffect(() => setReadCard(null), [id])
  const { onStyleRead, recheck, pinBaseline } = compareActions(base, { cmp, addAndShow, setWork, setVersions, setReadCard })

  if (missing) return <MissingWork />
  if (!work || !cur) return <div className="kiln-app k-wk" aria-busy="true" />

  const shown = view.map((v) => (v === cur.id ? liveCur : byId.get(v))).filter((v): v is Version => !!v)
  const open = openFindings(liveCur ?? cur)
  const errors = open.filter((v) => v.severity === 'error').length
  const { fired, parsed, parseFail, fireOk, step, next, fireWhy } = fireStateOf({ cur, original, parse, edited, open: open.length, fix })
  // 남은 곳으로: 지금 보는 곳 다음 것을 짚는다(누를 때마다 한 칸씩)
  const goRest = () => {
    if (!open.length) return
    const at = open.findIndex((v) => v.n === focus)
    setTab('check')
    setFocus(open[(at + 1) % open.length].n)
  }
  const ready = !edited || (!!liveA && !!baseA)
  const styleTab = {
    dials,
    onChange: setDraftDials,
    accent,
    edited,
    saving: styleSaving,
    onReset: () => setDraftDials(null),
    onSave: saveStyle,
    score: styleScoreOf(liveCur, baseCur, ready),
    fixed: fixedCount(dials, accent),
  }
  const wOf = (vid: string) => widths[vid] ?? 390
  const setWidth = (vid: string, x: number) => setWidths({ ...widths, [vid]: x })
  const level: ContrastLevel = project?.contrast ?? 'AA'
  const auditOf = (vid: string, th: Theme) => audits[`${vid}|${th}|${wOf(vid)}|${level}`]
  const pickCtx = { palette: paletteOf(dials, accent).filter((p) => p.theme === 'light'), maxDist: (style.lintConfig ?? DEFAULT_CONFIG).maxColorDistance }
  const measure = cur ? measureViewOf(auditOf(cur.id, 'light'), auditOf(cur.id, 'dark'), theme, open) : null
  const isUrl = !!work.sourceUrl
  const shownTab: Tab = tab === 'compare' && !isUrl ? 'check' : tab
  const siteNow = siteSamples
  const ref0 = refOf(work, cur, versions)
  const auditNow = auditOf(cur.id, theme) ?? auditOf(cur.id, 'light')
  // 비교 탭에서는 걸린 곳 전부를 미리보기 핀으로 보인다(점검 탭은 정적 점검과 겹치는 것을 뺀 것)
  const measuredPins = shownTab === 'compare' ? auditNow?.items : measure?.pins
  const total = shown.reduce((s, v) => s + wOf(v.id), 0) + GAP * (shown.length - 1)
  const zoom = Math.min(1, (canvasW - 64) / total)
  const side = shown.length > 1
  const checkSev = !parsed ? undefined : parseFail || errors ? 'err' : open.length ? 'warn' : 'ok'
  const checkText = !parsed ? t('wk.checking') : parseFail ? t('wk.parseFail') : t('wk.checked', { n: open.length })
  const onMeasuredPin = (k: string) => (setTab(shownTab === 'compare' ? 'compare' : 'check'), isNarrow() && setMob('right'), setMeasureFocus(measureFocus === k ? null : k))
  const frameOf = (v: Version): Omit<FrameProps, 'version' | 'width'> => ({
    tokensCss: previewCss,
    locked: isUrl,
    pins,
    focus,
    openRule,
    theme,
    level,
    cvd,
    tryEdit: v.id === cur.id ? tryEdit : null,
    onAudit: (r) => setAudits((a) => ({ ...a, [`${v.id}|${r.theme}|${r.width}|${r.level ?? 'AA'}`]: r })),
    onStyleRead: v.id === cur.id ? onStyleRead : undefined,
    measured: v.id === cur.id ? measuredPins : undefined,
    measuredFocus: measureFocus,
    onMeasuredPin,
    onPin,
    onShowCode: () => setTab('code'),
  })
  const compare = work.sourceUrl ? <Cmp code={cur.code} url={work.sourceUrl} dials={style.dials} accent={accent} samples={siteNow} audit={auditNow} focusKey={measureFocus} onFocus={setMeasureFocus} adopting={styleSaving} onAdopt={adoptSite} autoStart={hasStyleStart(id)} onStartDismiss={() => clearStyleStart(id)} ref0={ref0} pinned={work.baselineId === cur.id} onPin={cur.source === 'original' || cur.source === 'site' ? () => pinBaseline(true) : undefined} onUnpin={() => pinBaseline(false)} rechecking={rechecking} onRecheck={recheck} note={cmpNote?.id === id ? cmpNote.text : ''} /> : undefined

  return (
    <div className={`kiln-app k-wk ${isUrl ? 'is-url' : ''} ${mob ? `is-m-${mob}` : ''}`}>
      <CvdDefs />
      <WkHeader menuOpen={mob === 'left'} onMenu={() => setMob(mob === 'left' ? null : 'left')} project={project} step={step} checkSev={checkSev} work={work} onRenamed={setWork} source={cur.source}>
        <ScoreBadge isUrl={isUrl} match={cmpNow?.score} audit={auditNow} version={liveCur ?? cur} open={open.length} errors={errors} />
        <HeaderFire fired={fired} fireOk={fireOk} why={fireWhy} onFire={() => sheets.setFireOpen(true)} />
      </WkHeader>
      {failMsg && (
        <p className="k-tk-warn" role="alert">
          {failMsg}
        </p>
      )}
      {mob && <MobileClose onClose={() => setMob(null)} />}
      <div className={`k-main ${isUrl ? 'is-cmp' : ''}`}>
        {composer && <TaskComposer rules={RULES.length} has={hasKey} onStart={startTask} onClose={() => (clearTaskDraft(), setComposer(false))} />}
        <aside className="k-left" onClick={(e) => (e.target as HTMLElement).closest('.k-vitem') && setMob(null)}>
          <TaskRail tasks={tasks} selId={selTask ?? taskOfWork?.id ?? null} onOpen={openTask} onNew={() => setComposer(!composer)} />
          <VersionsPanel versions={versions} byId={byId} curId={cur.id} view={view} side={side} onPick={pick} onDelete={sheets.setDelTarget} />
          <ImportPanel onOpen={(src) => sheets.openImport(src)} />
          <StylePanel style={style} edited={edited} previewCss={previewCss} exceptions={exceptedFindings(cur).length} pins={pins} onPins={setPins} />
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
            <CanvasFrames shown={shown} curId={cur.id} remeasure={remeasure} zoom={zoom} widthOf={wOf} onWidth={setWidth} onFork={fork} onUse={(v) => pick(v, false)} frameOf={frameOf} />
            <CanvasPill pins={pins} onPins={setPins} pinCount={open.length} sizer={side ? null : <WidthSeg width={wOf(cur.id)} onChange={(x) => setWidth(cur.id, x)} />} theme={theme} onTheme={setTheme} cvd={cvd} onCvd={setCvd} zoom={zoom} />
          </main>
        )}
        {pendingTask ? (
          <TaskSide task={pendingTask} onAsk={() => askAgain(pendingTask)} onKeys={goKeys} />
        ) : (
          <Right
            onAsk={taskOfWork?.status === 'needs' ? () => askAgain(taskOfWork) : undefined}
            note={taskOfWork && <TaskNote task={taskOfWork} inFoot={taskOfWork.status === 'needs'} onAsk={() => askAgain(taskOfWork)} onKeys={goKeys} />}
            versions={versions}
            lanes={lanes}
            onKeys={goKeys}
            cur={liveCur ?? cur}
            pick={{ ctx: pickCtx, code: cur.code, busy: picking, onTry: setTryEdit, onApply: applyPick }}
            level={level}
            onLevel={setLevel}
            measure={measure}
            measureFocus={measureFocus}
            onMeasureFocus={setMeasureFocus}
            basis={{ example: work.example, show: !style.custom && !fired, cardUp: !!readCard, ready: !!siteNow, onRead: () => siteNow && setReadCard(readStyle(siteNow)) }}
            original={original}
            tab={shownTab}
            setTab={setTab}
            compare={compare}
            focus={focus}
            fix={{ fixed: fix.fixed, busy: fix.busy }}
            onFix={runFix}
            next={next}
            onRest={goRest}
            onFire={() => sheets.setFireOpen(true)}
            onRedownload={redownload}
            onFocus={onFocus}
            onExcept={sheets.setExTarget}
            onUnexcept={unexcept}
            lastEx={lastEx}
            onUndoEx={unexceptMany}
            onOpenRule={setOpenRule}
            draft={draft}
            setDraft={setDraft}
            saving={saving}
            onSave={saveDraft}
            styleTab={styleTab}
          />
        )}
      </div>
      <MobileDock open={mob === 'right'} count={open.length} onOpen={() => setMob('right')} />
      <WkStatus lanes={lanes} styleName={style.name} saving={saving} checkSev={checkSev} checkText={checkText} previewWidth={wOf(cur.id)} />
      {dragging && <DropOverlay />}
      <SheetLayer sheets={sheets} cur={cur} workName={work.name} has={hasKey} saving={saving} on={{ applyStyle: applyRead, import: doImport, image: startImage, except, fire, remove: dropVersion }} />
    </div>
  )
}
