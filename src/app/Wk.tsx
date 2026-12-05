import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, navigate } from '../router'
import { analyzeCode, autofixCode } from '../lint/client'
import type { Finding } from '../lint/analyze'
import { SOURCE_NAME as NAME, ZIP_NAME, buildZip, checkerCommitOf } from '../fire/bundle'
import { getProject, getWork, listVersions, type ExceptionRec, type Project, type Version, type Work } from '../store/db'
import { ensureDefaultProject, styleOf } from '../store/projects'
import { addExceptions, canFire, exceptedFindings, openFindings, removeException } from '../store/exceptions'
import { addVersion, fireVersion, forkVersion, isProtected, removeVersion, renameWork, setCurrent, setExceptions } from '../store/works'
import './theme.css'
import './kit.css'
import './wk.css'
import { Frame, analysisOf } from './Frame'
import { createExampleWork, importInto } from './example'
import { BENCHES, IMPORT_SOURCES } from './benches'
import { ImportSheet, type ImportInput } from './ImportSheet'
import { Right, type Tab } from './Panels'
import { Icon, type IconName } from './icons'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, Switch, sevOfScore } from './kit'
import { ago } from './time'
import { useLanes } from './useLanes'
import { DeleteVersionSheet, ExceptionSheet, FireSheet, type Parts } from './Sheets'

const WIDTHS = [390, 768, 1280]
const GAP = 40
const STEPS = ['가져오기', '다듬기', '굽기']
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
  const [soon, setSoon] = useState<string | null>(null)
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
  const [parse, setParse] = useState<{ id: string; err: string | null } | null>(null)
  const [canvasRef, canvasW] = useCanvasWidth()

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

  const lanes = useLanes({
    work,
    cur,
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

  // 지금 판에서 자동 고침이 얼마나 먹는지 미리 계산해 버튼에 개수를 보여 준다
  useEffect(() => {
    if (!cur) return
    let dead = false
    setFix({ fixed: 0, text: '', busy: true })
    autofixCode(cur.lang, cur.code).then((r) => !dead && setFix({ fixed: r.fixed, text: r.text, busy: false }))
    return () => {
      dead = true
    }
  }, [cur])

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
    const analysis = await analyzeCode(cur.lang, fix.text)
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
      const analysis = await analyzeCode(cur.lang, draft)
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
            Kiln<span className="k-sr"> 홈</span>
          </Link>
        </header>
        <div className="k-missing">
          <b>작업을 찾을 수 없어요</b>
          <p className="k-note">이 기기에 저장된 작업이 아니거나 삭제된 작업이에요.</p>
        </div>
      </div>
    )
  }
  if (!work || !cur) return <div className="kiln-app k-wk" aria-busy="true" />

  const shown = view.map((v) => byId.get(v)).filter((v): v is Version => !!v)
  const open = openFindings(cur)
  const errors = open.filter((v) => v.severity === 'error').length
  const fired = cur.source === 'fired'
  const parsed = parse?.id === cur.id
  const fireOk = canFire(cur) && parsed && !parse.err
  const step = fired ? 3 : cur.source === 'original' ? 0 : fireOk ? 2 : 1
  const wOf = (vid: string) => widths[vid] ?? 390
  const total = shown.reduce((s, v) => s + wOf(v.id), 0) + GAP * (shown.length - 1)
  const zoom = Math.min(1, (canvasW - 64) / total)
  const side = shown.length > 1
  const checkSev = !parsed ? undefined : parse.err || errors ? 'err' : open.length ? 'warn' : 'ok'
  const checkText = !parsed ? '점검 중' : parse.err ? '코드를 읽지 못함' : `점검 끝 · 어긋남 ${open.length}`
  const keyText = (p: 'anthropic' | 'openai') => (!lanes.loaded ? '키 확인 중' : lanes.keys[p] ? '키 있음' : '키 없음')
  const widthSeg = (v: Version) => (
    <div className="k-seg" role="group" aria-label="폭">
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
          Kiln<span className="k-sr"> 홈</span>
        </Link>
        {project && (
          <Link to={`/p/${project.id}`} className="k-pjchip" aria-label={`${project.name} 프로젝트 개요`}>
            <span className="k-pj-av">{[...project.name][0]}</span>
            <b>{project.name}</b>
          </Link>
        )}
        <i className="k-topsep">/</i>
        <div className="k-benchseg" role="group" aria-label="작업대">
          {BENCHES.map((b) => (
            <button
              key={b.key}
              type="button"
              className={b.ready ? 'is-on' : 'is-soon'}
              aria-pressed={b.ready}
              aria-disabled={!b.ready}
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
              <b>{BENCHES.find((b) => b.key === soon)!.label} 작업대</b>
              <i>준비 중</i>
              <small>같은 스타일 기준을 쓰게 될 자리. 아직 열리지 않음.</small>
            </span>
          )}
        </div>
        <ol className="k-steps" aria-label="단계">
          {STEPS.map((s, i) => (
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
                aria-label="작업 이름"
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
              <button type="button" className="k-name k-namebtn" title="이름 바꾸기" onClick={() => setEditing(true)}>
                {work.name}
              </button>
            )}
            <span>/</span>
            <span>{NAME[cur.source]}</span>
          </div>
        </div>
        <div className="k-right-tools">
          <div className="k-badge">
            <span>
              점수 <b className={`k-m is-${sevOfScore(cur.score)}`}>{cur.score}</b>
            </span>
            <span>
              어긋남 <b className="k-m">{open.length}</b>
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
              {fired ? '굽기 완료' : '굽기'}
            </Button>
            {tip && !fireOk && !fired && <span className="k-tip">{open.length > 0 ? `어긋남 ${open.length}개 남음` : parse?.err ? '코드를 읽지 못해요' : '점검 중'}</span>}
          </span>
        </div>
      </header>
      <div className="k-main">
        <aside className="k-left">
          <Panel title="판" icon="layers" count={versions.length} className="k-boards">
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
                      aria-label={`${NAME[v.source]} ${v.score}점`}
                      onKeyDown={(e) => e.key === 'Enter' && pick(v, e.shiftKey)}
                    >
                      <div className="k-vl1">
                        <Dot sev={sevOfScore(v.score)} />
                        <span className="k-vname">{NAME[v.source]}</span>
                        {shown.length > 1 && view.includes(v.id) && <span className="k-onc" title="캔버스에 보임" />}
                        <span className="k-vscore k-m">
                          {v.score}
                          <small>점</small>
                        </span>
                      </div>
                      <div className="k-vl2">
                        <span className={`k-src is-${v.source}`}>
                          <Icon name={ICON[v.source]} size="s" />
                        </span>
                        <span className="k-sub">
                          어긋남 <b className="k-m">{vo.length}</b>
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
                            aria-label={`${NAME[v.source]} ${v.score}점 판 삭제`}
                            title="판 삭제"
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
                로 둘 이상 고르면 나란히 보여요
              </p>
            </div>
          </Panel>
          <Panel title="다른 시안 가져오기" icon="plus" className="k-impanel">
            <ul className="k-wk-imp" aria-label="시안 가져오는 길">
              {IMPORT_SOURCES.map((o) => (
                <li key={o.key}>
                  <button type="button" className={o.ready ? '' : 'is-soon'} aria-disabled={!o.ready} onClick={() => (o.ready ? setImportOpen(true) : undefined)}>
                    <Icon name={o.icon} />
                    {o.label}
                    {!o.ready && <i>준비 중</i>}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="스타일 기준" icon="sliders" className="k-base" right={<span className="k-chip">{style.name}</span>}>
            <div className="k-pb">
              <div className="k-field">
                색
                <span className="k-val k-m">{style.colors.length}</span>
              </div>
              <div className="k-field">
                지킬 것
                <span className="k-val k-m">{style.rules.length}</span>
              </div>
              <div className="k-field">
                예외
                <span className="k-val k-m">{exceptedFindings(cur).length}</span>
              </div>
              <div className="k-sec">미리보기</div>
              <div className="k-field">
                핀 표시
                <span className="k-val">
                  <Switch on={pins} onChange={setPins} label="핀 표시" />
                </span>
              </div>
            </div>
          </Panel>
        </aside>
        <main className="k-canvas" aria-label="캔버스" ref={canvasRef}>
          <div className="k-scroll">
            <div className="k-frames" style={{ zoom, gap: GAP }}>
              {shown.map((v) => (
                <section key={v.id} className="k-frame-wrap" style={{ width: wOf(v.id) }}>
                  <div className="k-fhead">
                    <Dot sev={sevOfScore(v.score)} />
                    <b>{NAME[v.source]}</b>
                    <span className="k-m">{v.score}점</span>
                    <span className="k-m">{wOf(v.id)}</span>
                    {v.meta && (
                      <span className="k-m" title={`${v.meta.model} · 사용량 ${v.meta.tokens}`}>
                        {(v.meta.ms / 1000).toFixed(1)}초
                      </span>
                    )}
                    {v.source === 'fired' && <span className="k-chip">읽기 전용</span>}
                    <span className="k-grow" />
                    {v.source === 'fired' && (
                      <Button small onClick={fork}>
                        여기서 새 판
                      </Button>
                    )}
                    {side && (
                      <>
                        <Button small onClick={() => pick(v, false)}>
                          이 판으로
                        </Button>
                        {widthSeg(v)}
                      </>
                    )}
                  </div>
                  <div className="k-frame">
                    <Frame version={v} width={wOf(v.id)} pins={pins} focus={focus} openRule={openRule} onPin={onPin} onShowCode={() => setTab('code')} />
                  </div>
                </section>
              ))}
            </div>
          </div>
          <div className="k-pill" role="toolbar" aria-label="캔버스 도구">
            <button type="button" className={`k-pb2 ${pins ? 'is-on' : ''}`} aria-pressed={pins} onClick={() => setPins(!pins)}>
              <Icon name="pin" />
              핀 <span className="k-m">{open.length}</span>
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
                꼭 고칠 것
              </span>
              <span>
                <Dot sev="warn" />
                살펴볼 것
              </span>
            </span>
          </div>
        </main>
        <Right versions={versions} lanes={lanes} onKeys={goKeys} cur={cur} original={original} tab={tab} setTab={setTab} focus={focus} fix={{ fixed: fix.fixed, busy: fix.busy }} onFix={runFix} onFocus={onFocus} onExcept={setExTarget} onUnexcept={unexcept} onOpenRule={setOpenRule} draft={draft} setDraft={setDraft} saving={saving} onSave={saveDraft} />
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
        <StatusItem icon={saving ? undefined : 'check'}>{saving ? '저장 중' : '이 기기에 저장됨'}</StatusItem>
        <StatusSep />
        <StatusItem dot={checkSev}>{checkText}</StatusItem>
        <StatusSep />
        <StatusItem icon="monitor">
          미리보기 <span className="k-m">{wOf(cur.id)}</span>
        </StatusItem>
      </StatusBar>
      {importOpen && <ImportSheet busy={importing} onClose={() => setImportOpen(false)} onImport={doImport} />}
      {exTarget && <ExceptionSheet target={exTarget} sameRule={cur.violations.filter((f) => f.ruleId === exTarget.ruleId).length} onClose={() => setExTarget(null)} onSubmit={except} />}
      {fireOpen && <FireSheet workName={work.name} cur={cur} busy={saving} onClose={() => setFireOpen(false)} onFire={fire} />}
      {delTarget && <DeleteVersionSheet version={delTarget} onClose={() => setDelTarget(null)} onDelete={dropVersion} />}
    </div>
  )
}
