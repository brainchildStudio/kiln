import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, navigate } from '../router'
import { analyzeCode, autofixCode } from '../lint/client'
import type { Finding } from '../lint/analyze'
import defaultTokens from '../lint/vendor/default-tokens.css?raw'
import { SOURCE_NAME as NAME, ZIP_NAME, buildZip, checkerCommitOf } from '../fire/bundle'
import { getWork, listVersions, type ExceptionRec, type Version, type Work } from '../store/db'
import { addExceptions, canFire, openFindings, removeException } from '../store/exceptions'
import { addVersion, fireVersion, forkVersion, isProtected, removeVersion, renameWork, setCurrent, setExceptions } from '../store/works'
import '../wire/wk/wk.css'
import './app.css'
import { Frame, analysisOf } from './Frame'
import { createExampleWork } from './Hm'
import { Right, type Tab } from './Panels'
import { useLanes } from './useLanes'
import { DeleteVersionSheet, ExceptionSheet, FireSheet, type Parts } from './Sheets'

const WIDTHS = [390, 768, 1280]
const GAP = 40
const STEPS = ['가져오기', '다듬기', '굽기']
const TAG: Record<Version['source'], string> = { original: '원', autofix: '자', 'lane:claude': 'C', 'lane:gpt': 'G', manual: '수', fired: '굽' }

const depthOf = (v: Version, byId: Map<string, Version>) => {
  let d = 0
  for (let p = v.parentId ? byId.get(v.parentId) : undefined; p; p = p.parentId ? byId.get(p.parentId) : undefined) d++
  return d
}

function useCanvasWidth() {
  const ref = useRef<HTMLElement>(null)
  const [w, setW] = useState(900)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function readView(versions: Version[], work: Work): string[] {
  const ids = (new URLSearchParams(window.location.search).get('v') ?? '').split(',').filter((id) => versions.some((v) => v.id === id))
  return ids.length ? ids.slice(0, 3) : [work.currentId]
}

export function Wk({ id }: { id: string }) {
  const [work, setWork] = useState<Work | null>(null)
  const [versions, setVersions] = useState<Version[]>([])
  const [missing, setMissing] = useState(false)
  const [view, setView] = useState<string[]>([])
  const [tab, setTab] = useState<Tab>('check')
  const [pins, setPins] = useState(true)
  const [focus, setFocus] = useState<number | null>(null)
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
        const w = await createExampleWork()
        if (!dead) navigate(`/w/${w.id}`, true)
        return
      }
      const w = await getWork(id)
      if (dead) return
      if (!w) return setMissing(true)
      const vs = await listVersions(id)
      if (dead) return
      setWork(w)
      setVersions(vs)
      setView(readView(vs, w))
    })()
    return () => {
      dead = true
    }
  }, [id])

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
      const zip = buildZip({ workName: work.name, version: cur, versions, tokensCss: defaultTokens, checkerCommit: checkerCommitOf(defaultTokens), parts })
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
      <div className="wk">
        <header className="wk-tb">
          <Link to="/" className="wk-btn is-ghost app-link">
            홈
          </Link>
        </header>
        <div className="app-missing">
          <b>작업을 찾을 수 없어요</b>
          <p>이 기기에 저장된 작업이 아니거나 삭제된 작업이에요.</p>
        </div>
      </div>
    )
  }
  if (!work || !cur) return <div className="wk" aria-busy="true" />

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

  return (
    <div className="wk">
      <header className="wk-tb">
        <Link to="/" className="wk-btn is-ghost app-link">
          홈
        </Link>
        <span className="wk-sep" />
        {editing ? (
          <input
            className="wk-name app-rename"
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
          <button type="button" className="wk-name app-namebtn" onClick={() => setEditing(true)}>
            {work.name}
          </button>
        )}
        <ol className="wk-steps" aria-label="단계">
          {STEPS.map((s, i) => (
            <li key={s} className={`${i < step ? 'is-done' : ''} ${i === Math.min(step, 2) ? 'is-now' : ''}`}>
              <i />
              {s}
            </li>
          ))}
        </ol>
        <span className="wk-grow" />
        <span className="wk-badge">
          <b className="tab">{cur.score}</b>점<em>오류 {errors}</em>
          <em>경고 {open.length - errors}</em>
        </span>
        <span className="wk-firewrap" onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)}>
          <button type="button" className={`wk-btn is-primary ${fireOk ? '' : 'is-off'}`} disabled={!fireOk} onClick={() => setFireOpen(true)}>
            {fired ? '굽기 완료' : '굽기'}
          </button>
          {tip && !fireOk && !fired && <span className="wk-tip">{open.length > 0 ? `위반 ${open.length}개 남음` : parse?.err ? '코드를 읽지 못해요' : '검사 중'}</span>}
        </span>
      </header>
      <div className="wk-body">
        <aside className="wk-left">
          <section>
            <h2 className="wk-h">
              판 <span className="wk-h-aside">{versions.length}</span>
            </h2>
            <ul className="wk-vlist">
              {versions.map((v) => (
                <li
                  key={v.id}
                  className={`app-vitem ${cur.id === v.id ? 'is-cur' : ''}`}
                  style={{ paddingLeft: 12 + depthOf(v, byId) * 12 }}
                  onClick={(e) => pick(v, e.shiftKey)}
                  role="button"
                  tabIndex={0}
                  aria-label={`${NAME[v.source]} ${v.score}점`}
                  onKeyDown={(e) => e.key === 'Enter' && pick(v, e.shiftKey)}
                >
                  <span className={`wk-src is-${v.source}`}>{TAG[v.source]}</span>
                  <span className="wk-vname">{NAME[v.source]}</span>
                  {shown.length > 1 && view.includes(v.id) && <span className="wk-onc" title="캔버스에 보임" />}
                  <span className="wk-vscore tab">{v.score}</span>
                  {isProtected(v) ? (
                    v.source === 'fired' ? (
                      <svg className="app-lock" width="10" height="11" viewBox="0 0 10 11" role="img" aria-label="잠금">
                        <rect x="1" y="5" width="8" height="5.5" rx="1" fill="currentColor" />
                        <path d="M3 5V3.5a2 2 0 014 0V5" fill="none" stroke="currentColor" strokeWidth="1.2" />
                      </svg>
                    ) : null
                  ) : (
                    <button
                      type="button"
                      className="app-vdel"
                      aria-label={`${NAME[v.source]} ${v.score}점 판 삭제`}
                      title="판 삭제"
                      onClick={(e) => {
                        e.stopPropagation()
                        setDelTarget(v)
                      }}
                    >
                      ×
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <p className="wk-hint">Shift 로 둘 이상 고르면 나란히 보여요</p>
          </section>
          <section>
            <h2 className="wk-h">기준</h2>
            <div className="wk-row is-link">
              <span>토큰 묶음</span>
              <span className="wk-muted">하네스 기본</span>
            </div>
          </section>
        </aside>
        <main className="wk-canvas" aria-label="캔버스" ref={canvasRef}>
          <div className="wk-float">
            <button type="button" className={`wk-btn is-sm ${pins ? 'is-on' : ''}`} aria-pressed={pins} onClick={() => setPins(!pins)}>
              핀
            </button>
            <span className="wk-muted">{Math.round(zoom * 100)}%</span>
          </div>
          <div className="wk-frames" style={{ zoom, gap: GAP }}>
            {shown.map((v) => (
              <section key={v.id} className="wk-frame-wrap" style={{ width: wOf(v.id) }}>
                <div className="wk-fhead">
                  <b>{NAME[v.source]}</b>
                  <span className="wk-muted tab">{v.score}점</span>
                  {v.meta && (
                    <span className="wk-muted tab" title={`${v.meta.model} · 토큰 ${v.meta.tokens}`}>
                      {(v.meta.ms / 1000).toFixed(1)}초
                    </span>
                  )}
                  {v.source === 'fired' && <span className="wk-chip">읽기 전용</span>}
                  <span className="wk-grow" />
                  {v.source === 'fired' && (
                    <button type="button" className="wk-btn is-sm" onClick={fork}>
                      여기서 새 판
                    </button>
                  )}
                  {side && (
                    <button type="button" className="wk-btn is-sm" onClick={() => pick(v, false)}>
                      이 판으로
                    </button>
                  )}
                  <span className="wk-seg is-sm" role="group" aria-label="폭">
                    {WIDTHS.map((x) => (
                      <button key={x} type="button" className={wOf(v.id) === x ? 'is-on' : ''} onClick={() => setWidths({ ...widths, [v.id]: x })}>
                        {x}
                      </button>
                    ))}
                  </span>
                </div>
                <div className="wk-frame app-frame">
                  <Frame version={v} width={wOf(v.id)} pins={pins} focus={focus} onPin={onPin} onShowCode={() => setTab('code')} />
                </div>
              </section>
            ))}
          </div>
        </main>
        <Right versions={versions} lanes={lanes} onKeys={goKeys} cur={cur} original={original} tab={tab} setTab={setTab} focus={focus} fix={{ fixed: fix.fixed, busy: fix.busy }} onFix={runFix} onFocus={onFocus} onExcept={setExTarget} onUnexcept={unexcept} draft={draft} setDraft={setDraft} saving={saving} onSave={saveDraft} />
      </div>
      {exTarget && <ExceptionSheet target={exTarget} sameRule={cur.violations.filter((f) => f.ruleId === exTarget.ruleId).length} onClose={() => setExTarget(null)} onSubmit={except} />}
      {fireOpen && <FireSheet workName={work.name} cur={cur} busy={saving} onClose={() => setFireOpen(false)} onFire={fire} />}
      {delTarget && <DeleteVersionSheet version={delTarget} onClose={() => setDelTarget(null)} onDelete={dropVersion} />}
    </div>
  )
}
