import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { zipSync } from 'fflate'
import { t } from '../i18n'
import { Link } from '../router'
import { applyActions, type Action } from '../bench3d/actions'
import { autofix, colorEq, openChecks, runChecks, scoreOf, signatureOf } from '../bench3d/checks'
import { SAMPLES } from '../bench3d/devModels'
import { useHistory } from '../history/useHistory'
import { groupKeyOf } from '../bench3d/groups'
import { DEFAULT_FACE_ID, FACES, type FaceId } from '../bench3d/face'
import { DEFAULT_STATE, EXPORT_SIZES, FINISHES, LIGHTS, LIMITS, PRESETS, exportFileName, matchPreset, wrapDegrees, type ExportSize, type PresetId, type SceneState } from '../bench3d/scene'
import { dropModel, importModel, loadSceneDoc, projectModels, saveModel, saveSceneDoc, touchWork } from '../store/bench3d'
import { getProject, getWork, type ModelRec, type Project, type Work } from '../store/db'
import { styleOf } from '../store/projects'
import './theme.css'
import './kit.css'
import './wk.css'
import './wk3.css'
import { BenchSeg } from './BenchSeg'
import { Icon } from './icons'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, sevOfScore } from './kit'
import { AiPane, CheckList, Num, Sec, useBridge } from './Wk3Parts'
import { ViewGizmo } from './ViewGizmo'
import { Viewport3d, type AnimState, type ClipInfo, type ViewportHandle } from './Viewport3d'

const steps = () => [t('w3.step1'), t('w3.step2'), t('w3.step3')]
const rafs = (n: number) => new Promise<void>((ok) => (function tick(i: number) { i <= 0 ? ok() : requestAnimationFrame(() => tick(i - 1)) })(n))
const NO_ANIM: AnimState = { clip: null, time: 0, playing: false }

/** 목록에 보이는 3D 파일 하나. 가져온 것(rec)이거나 기본 샘플(dev) */
interface Item {
  id: string
  name: string
  kind: 'character' | 'icon'
  url: string
  thumb: string | null
  dev: boolean
  sample?: boolean
}

const luma = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16)
  return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)
}

export function Wk3({ id }: { id: string }) {
  const [work, setWork] = useState<Work | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [missing, setMissing] = useState(false)
  const { doc: histDoc, reset, commit, undo, redo, canUndo, canRedo } = useHistory<SceneState>()
  const [size, setSize] = useState<ExportSize>(1024)
  const [angles, setAngles] = useState<string[]>(['front'])
  const [firedSig, setFiredSig] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [recs, setRecs] = useState<ModelRec[]>([])
  const [urls, setUrls] = useState<Record<string, { url: string; thumb: string | null }>>({})
  const [kind, setKind] = useState<'character' | 'icon'>('character')
  const [query, setQuery] = useState('')
  const [checked, setChecked] = useState<string[]>([])
  const [delAsk, setDelAsk] = useState<string | null>(null)
  const [clips, setClips] = useState<ClipInfo[]>([])
  const [faces, setFaces] = useState<FaceId[]>([])
  const [anim, setAnim] = useState<AnimState>(NO_ANIM)
  const [override, setOverride] = useState<{ assetId: string; rotation: SceneState['rotation'] } | null>(null)
  const [tween, setTween] = useState<SceneState['rotation'] | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [tab, setTab] = useState<'props' | 'check' | 'ai'>('props')
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [tip, setTip] = useState(false)
  const [drop, setDrop] = useState(false)
  const [bridge, recheck] = useBridge()
  const handleRef = useRef<ViewportHandle | null>(null)
  const loadedRef = useRef('')
  const fileRef = useRef<HTMLInputElement>(null)
  const made = useRef(new Map<string, { url: string; thumb: string | null }>())

  const state = histDoc ?? DEFAULT_STATE
  const style = useMemo(() => styleOf(project ?? undefined), [project])
  // 배경에 쓸 수 있는 색: 스타일 기준의 색, 밝은 것부터
  const palette = useMemo(() => [...new Set(style.colors.map((c) => c.toLowerCase()))].sort((a, b) => luma(b) - luma(a)).slice(0, 7), [style])

  // 작업 읽기
  useEffect(() => {
    let dead = false
    ;(async () => {
      const w = await getWork(id)
      if (dead) return
      if (!w || w.bench !== '3d') return setMissing(true)
      const [pj, doc, ms] = await Promise.all([getProject(w.projectId), loadSceneDoc(id), projectModels(w.projectId)])
      if (dead) return
      setProject(pj ?? null)
      setWork(w)
      reset(doc.state)
      setSize(doc.size)
      setAngles(doc.angles)
      setFiredSig(doc.firedSig)
      setRecs(ms)
      setReady(true)
    })()
    return () => {
      dead = true
    }
  }, [id])

  // 가져온 파일은 주소(object URL)로 바꿔 쓴다. 새 것만 만들고 사라진 것은 거둔다
  useEffect(() => {
    const m = made.current
    for (const r of recs) {
      const cur = m.get(r.id)
      if (!cur) m.set(r.id, { url: URL.createObjectURL(r.blob), thumb: r.thumb ? URL.createObjectURL(r.thumb) : null })
      else if (r.thumb && !cur.thumb) cur.thumb = URL.createObjectURL(r.thumb)
    }
    for (const [k, v] of m) {
      if (!recs.some((r) => r.id === k)) {
        URL.revokeObjectURL(v.url)
        if (v.thumb) URL.revokeObjectURL(v.thumb)
        m.delete(k)
      }
    }
    setUrls(Object.fromEntries(m))
  }, [recs])
  useEffect(
    () => () => {
      for (const v of made.current.values()) {
        URL.revokeObjectURL(v.url)
        if (v.thumb) URL.revokeObjectURL(v.thumb)
      }
      made.current.clear()
    },
    [],
  )

  const items: Item[] = useMemo(
    () => [
      ...SAMPLES.map((d) => ({ id: d.id, name: d.name, kind: d.kind, url: d.url, thumb: d.thumb, dev: true, sample: true })),
      ...recs.filter((r) => urls[r.id]).map((r) => ({ id: r.id, name: r.name, kind: r.kind, url: urls[r.id].url, thumb: urls[r.id].thumb, dev: false })),
    ],
    [recs, urls],
  )
  const shown = items.filter((i) => i.kind === kind && i.name.toLowerCase().includes(query.trim().toLowerCase()))
  const count = (k: 'character' | 'icon') => items.filter((i) => i.kind === k).length
  const asset = items.find((i) => i.id === state.assetId)

  // 되돌리기 묶음 규칙은 스튜디오·아이콘과 같은 useHistory. 3D 는 연속 값(groupKeyOf)만 묶는다
  const onChange = useCallback((patch: Partial<SceneState>) => commit((s) => ({ ...s, ...patch }), groupKeyOf(patch)), [commit])

  // 장면을 이 기기에 저장(잠깐 모아서)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!ready || !work) return
    setSaving(true)
    const timer = setTimeout(() => {
      void saveSceneDoc(id, { state, size, angles, firedSig }).then(() => touchWork(work)).then(setWork).finally(() => setSaving(false))
    }, 400)
    return () => clearTimeout(timer)
    // work 는 저장 뒤 바뀌므로 넣지 않는다(무한 반복 방지)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, id, state, size, angles, firedSig])

  // 파일이 바뀌면 애니메이션은 처음으로. 클립 목록은 모델을 불러온 뒤 뷰포트가 알려 준다
  useEffect(() => {
    setClips([])
    setFaces([])
    setAnim(NO_ANIM)
  }, [state.assetId])
  const onAnimTime = useCallback((time: number) => setAnim((a) => (a.playing ? { ...a, time } : a)), [])
  const onClips = useCallback((c: ClipInfo[]) => setClips(c), [])
  const onFaces = useCallback((f: FaceId[]) => setFaces(f), [])
  const [loadFail, setLoadFail] = useState<string | null>(null)
  useEffect(() => {
    setLoadFail(null)
  }, [state.assetId])

  const viewState = override ? { ...state, ...override } : tween ? { ...state, rotation: tween } : state
  const viewItem = items.find((i) => i.id === viewState.assetId)
  const url = viewItem?.url
  const flash = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2600)
  }

  // 목록용 작은 그림: 가져온 파일을 정면으로 처음 볼 때 한 번 찍어 둔다
  useEffect(() => {
    const rec = recs.find((r) => r.id === state.assetId)
    if (!rec || rec.thumb || !url || override || matchPreset(state.rotation) !== 'front' || state.background.mode !== 'transparent') return
    let dead = false
    ;(async () => {
      for (let i = 0; i < 100 && loadedRef.current !== url; i++) await new Promise((r) => setTimeout(r, 100))
      if (dead || loadedRef.current !== url) return
      await rafs(4)
      if (dead) return
      const blob = await handleRef.current?.exportPng(112)
      if (!blob || dead) return
      const next = { ...rec, thumb: blob }
      await saveModel(next)
      setRecs((rs) => rs.map((r) => (r.id === rec.id ? next : r)))
    })().catch(() => undefined)
    return () => {
      dead = true
    }
  }, [recs, state.assetId, state.rotation, state.background.mode, url, override])

  const waitLoaded = async (u: string, tries = 150) => {
    for (let i = 0; i < tries && loadedRef.current !== u; i++) await new Promise((r) => setTimeout(r, 100))
    if (loadedRef.current !== u) throw new Error(t('w3.loadFail'))
  }
  const download = (blob: Blob, name: string) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }

  const doExport = useCallback(
    async (px: number, name: string) => {
      if (!url) return
      setBusy(true)
      try {
        await waitLoaded(url)
        await rafs(3)
        download(await handleRef.current!.exportPng(px), name)
        flash(t('w3.saved', { name, px }))
      } catch (e) {
        flash(e instanceof Error ? e.message : String(e))
      } finally {
        setBusy(false)
      }
    },
    [url],
  )

  // AI 동작은 장면에 적용하고, 내보내기는 그 장면이 그려진 뒤에 돌린다
  const [pending, setPending] = useState<{ sizes: ExportSize[]; name: string } | null>(null)
  const onApply = (actions: Action[]) => {
    const r = applyActions(state, actions)
    commit(() => r.state)
    const target = items.find((i) => i.id === r.state.assetId)
    if (r.exports.length) setPending({ sizes: r.exports, name: exportFileName(target?.name ?? 'model', r.state.rotation) })
  }
  useEffect(() => {
    if (!pending || !url) return
    const p = pending
    setPending(null)
    void (async () => {
      for (const s of p.sizes) await doExport(s, p.sizes.length > 1 ? p.name.replace('.png', `-${s}.png`) : p.name)
    })()
  }, [pending, url, doExport])

  // 일괄: 고른 3D 파일 x 고른 각도를 차례로 띄워 찍어 zip 으로 묶는다. 장면 기록에는 남지 않는다
  const targets = items.filter((i) => (checked.length ? checked : [state.assetId]).includes(i.id))
  const rotations = PRESETS.filter((p) => angles.includes(p.id))
  const total = targets.length * rotations.length
  const runBatch = async (): Promise<boolean> => {
    if (!total) return false
    setBusy(true)
    setProgress({ done: 0, total })
    const files: Record<string, Uint8Array> = {}
    try {
      for (const a of targets) {
        for (const p of rotations) {
          setOverride({ assetId: a.id, rotation: p.rotation })
          await waitLoaded(a.url)
          await rafs(4)
          const blob = await handleRef.current!.exportPng(size)
          files[exportFileName(a.name, p.rotation)] = new Uint8Array(await blob.arrayBuffer())
          setProgress({ done: Object.keys(files).length, total })
        }
      }
      const name = `${(work?.name ?? '3d').replace(/[^\w가-힣-]+/g, '-')}-${t('w3.zipCount', { n: total })}-${size}px.zip`
      download(new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }), name)
      flash(t('w3.savedName', { name }))
      return true
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e))
      return false
    } finally {
      setOverride(null)
      setProgress(null)
      setBusy(false)
    }
  }

  // 가져오기
  const addFiles = async (files: File[]) => {
    if (!project) return
    const glbs = files.filter((f) => /\.glb$/i.test(f.name))
    if (!glbs.length) return flash(t('w3.glbOnly'))
    try {
      const added: ModelRec[] = []
      for (const f of glbs) added.push(await importModel(project.id, f, kind))
      setRecs((rs) => [...rs, ...added])
      onChange({ assetId: added[0].id })
      flash(t('w3.imported', { n: added.length }))
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e))
    }
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrop(false)
    void addFiles([...e.dataTransfer.files])
  }
  const removeItem = async (it: Item) => {
    await dropModel(it.id)
    setRecs((rs) => rs.filter((r) => r.id !== it.id))
    setChecked((c) => c.filter((x) => x !== it.id))
    setDelAsk(null)
    if (state.assetId === it.id) onChange({ assetId: '' })
  }
  const pick = (it: Item, multi: boolean) => {
    if (multi) return setChecked((c) => (c.includes(it.id) ? c.filter((x) => x !== it.id) : [...c, it.id]))
    onChange({ assetId: it.id })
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
          <b>{t('w3.missing')}</b>
          <p className="k-note">{t('w3.missingBody')}</p>
        </div>
      </div>
    )
  }
  if (!work || !ready) return <div className="kiln-app k-wk" aria-busy="true" />

  const checks = runChecks(state, size, palette)
  const open = openChecks(checks)
  const errors = open.filter((c) => c.sev === 'err').length
  const score = scoreOf(checks)
  const sig = signatureOf(state, size, angles, checked)
  const fired = firedSig === sig
  const fireOk = !!asset && errors === 0 && !busy
  const step = fired ? 3 : !asset ? 0 : errors === 0 ? 2 : 1
  const fixPlan = autofix(state, size, palette)
  const angleLabel = PRESETS.find((p) => p.id === matchPreset(state.rotation))?.label ?? `Y ${state.rotation.y}°`
  const sev = !asset ? undefined : errors ? 'err' : open.length ? 'warn' : 'ok'
  const r = state.rotation
  const setRot = (k: 'x' | 'y' | 'z', v: number) => onChange({ rotation: { ...r, [k]: Math.round(wrapDegrees(v)) } })
  const bg = state.background
  const clip = clips.find((c) => c.name === anim.clip)
  const fileName = exportFileName(asset?.name ?? 'model', r)
  const fix = () => {
    commit(() => fixPlan.state)
    setSize(fixPlan.size as ExportSize)
  }
  const fire = async () => {
    if (await runBatch()) setFiredSig(sig)
  }
  const toggleAngle = (a: PresetId) => setAngles((cur) => (cur.includes(a) ? (cur.length > 1 ? cur.filter((x) => x !== a) : cur) : [...cur, a]))

  const checkPanel = <CheckList checks={checks} note />
  const exportBlock = (
    <>
      <div className="k3-seg" role="group" aria-label={t('w3.expSize')}>
        {EXPORT_SIZES.map((s) => (
          <button key={s} type="button" aria-pressed={size === s} className={`${size === s ? 'is-on' : ''} ${s < 1024 ? 'is-bad' : ''} k-m`} onClick={() => setSize(s)}>
            {s}
          </button>
        ))}
      </div>
      <span className="k3-hint k-m">{fileName}</span>
      <Button block icon="download" disabled={!asset || busy} onClick={() => void doExport(size, fileName)} data-testid="export-btn">
        {t('w3.exportPng')}
      </Button>
      <span className="k3-hint">{t('w3.batchHint')}</span>
      <div className="k3-seg is-multi" role="group" aria-label={t('w3.batchAngles')}>
        {PRESETS.map((p) => (
          <button key={p.id} type="button" aria-pressed={angles.includes(p.id)} className={angles.includes(p.id) ? 'is-on' : ''} onClick={() => toggleAngle(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      <span className="k3-hint">
        {t('w3.batchSum', { f: targets.length, a: rotations.length, n: total, size })}
      </span>
      {progress && (
        <div className="k3-progress" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} data-testid="batch-progress">
          <div style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          <span className="k-m">
            {progress.done} / {progress.total}
          </span>
        </div>
      )}
      <Button block icon="layers" disabled={!asset || busy || !total} onClick={() => void runBatch()} data-testid="batch-btn">
        {t('w3.exportZip')}
      </Button>
    </>
  )

  return (
    <div className="kiln-app k-wk k-w3">
      <header className="k-top">
        <Link to="/" className="k-brand">
          <Icon name="kiln" />
          Kiln<span className="k-sr"> {t('wk.home')}</span>
        </Link>
        {project && (
          <Link to={`/p/${project.id}`} className="k-pjchip" aria-label={t('w3.pjOverview', { name: project.name })}>
            <span className="k-pj-av">{[...project.name][0]}</span>
            <b>{project.name}</b>
          </Link>
        )}
        <i className="k-topsep">/</i>
        <BenchSeg projectId={project?.id} current="3d" />
        <ol className="k-steps" aria-label={t('w3.steps')}>
          {steps().map((s, i) => (
            <li key={s} className={`${i < step ? 'is-done' : ''} ${i === Math.min(step, 2) ? 'is-now' : ''}`}>
              <i>{i + 1}</i>
              {s}
            </li>
          ))}
        </ol>
        <div className="k-addr">
          <Dot sev={sev} />
          <div className="k-path">
            {editing ? (
              <input
                className="k-name k-rename"
                aria-label={t('w3.workName')}
                defaultValue={work.name}
                autoFocus
                onBlur={async (e) => {
                  const v = e.target.value.trim()
                  setEditing(false)
                  if (v && v !== work.name) setWork(await touchWork(work, { name: v }))
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            ) : (
              <button type="button" className="k-name k-namebtn" title={t('c.rename')} onClick={() => setEditing(true)}>
                {work.name}
              </button>
            )}
            {asset && <span>/</span>}
            {asset && <span>{asset.name}</span>}
          </div>
        </div>
        <div className="k-right-tools">
          <div className="k-badge">
            <span>
              {t('wk.score')} <b className={`k-m is-${sevOfScore(score)}`}>{asset ? score : '-'}</b>
            </span>
            <span>
              {t('wk.issues')} <b className="k-m">{asset ? open.length : 0}</b>
            </span>
            <span>
              <Dot sev="err" />
              <b className="k-m">{asset ? errors : 0}</b>
              <Dot sev="warn" />
              <b className="k-m">{asset ? open.length - errors : 0}</b>
            </span>
          </div>
          <span className="k-firewrap" onMouseEnter={() => setTip(true)} onMouseLeave={() => setTip(false)}>
            <Button variant="fire" className={fired ? 'is-done' : fireOk ? 'is-ready' : ''} icon={fired ? 'check' : fireOk ? 'flame' : 'lock'} disabled={!fireOk || fired} onClick={() => void fire()} data-testid="fire">
              {fired ? t('w3.fired') : t('hm.step3')}
            </Button>
            {tip && !fireOk && !fired && <span className="k-tip">{!asset ? t('w3.pickFirst') : busy ? t('w3.exporting') : t('w3.mustFix', { n: errors })}</span>}
          </span>
        </div>
      </header>

      <div className="k-main">
        <aside className="k-left">
          <Panel title={t('w3.assets')} icon="shapes" className="k3-assets" right={<span className="k-chip"><Icon name="link" size="xs" />{t('w3.shared')}</span>}>
            <label className="k3-search">
              <Icon name="search" />
              <input type="search" placeholder={t('w3.findAsset')} aria-label={t('w3.findAsset')} value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <div className="k3-kinds k-seg" role="tablist" aria-label={t('w3.assetKind')}>
              {(['character', 'icon'] as const).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? 'is-on' : ''} onClick={() => setKind(k)}>
                  {k === 'character' ? t('w3.character') : t('w3.icon3d')}
                  <b className="k-m">{count(k)}</b>
                </button>
              ))}
            </div>
            {shown.length === 0 ? (
              <div className="k3-aempty">
                <b>{items.some((i) => i.kind === kind) ? t('w3.noMatch') : kind === 'character' ? t('w3.noChar') : t('w3.noIcon')}</b>
                <p>{t('w3.emptyHint')}</p>
              </div>
            ) : (
              <ul className="k3-alist" aria-label={t('w3.fileList')}>
                {shown.map((it) => (
                  <li key={it.id} className={`k3-as ${state.assetId === it.id ? 'is-on' : ''}`}>
                    <button type="button" className="k3-pick" aria-pressed={state.assetId === it.id} onClick={(e) => pick(it, e.metaKey || e.ctrlKey || e.shiftKey)}>
                      <span className="k3-tl">{it.thumb ? <img src={it.thumb} alt="" /> : <Icon name="cube" />}</span>
                      <span className="k3-an">{it.name}</span>
                      {state.assetId === it.id && <small className="k-m">{angleLabel}</small>}
                    </button>
                    <button type="button" role="checkbox" aria-checked={checked.includes(it.id)} aria-label={t('w3.batchPick', { name: it.name })} className={`k3-chk ${checked.includes(it.id) ? 'is-on' : ''}`} onClick={() => pick(it, true)}>
                      {checked.includes(it.id) && <Icon name="check" size="xs" />}
                    </button>
                    {!it.dev &&
                      (delAsk === it.id ? (
                        <button type="button" className="k3-del is-ask" onClick={() => void removeItem(it)} onBlur={() => setDelAsk(null)} autoFocus>
                          {t('st.remove')}
                        </button>
                      ) : (
                        <button type="button" className="k3-del" aria-label={t('w3.delFile', { name: it.name })} title={t('st.remove')} onClick={() => setDelAsk(it.id)}>
                          <Icon name="close" size="xs" />
                        </button>
                      ))}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title={t('w3.importMore')} icon="plus" className="k-impanel">
            <ul className="k-wk-imp" aria-label={t('w3.importWays')}>
              <li>
                <button type="button" className="is-soon" aria-disabled="true">
                  <Icon name="eye" />
                  {t('w3.fromImage')}
                  <i>{t('c.soon')}</i>
                </button>
              </li>
              <li>
                <button type="button" onClick={() => fileRef.current?.click()} data-testid="import-3d">
                  <Icon name="cube" />
                  {t('w3.file3d')}
                  <i>glb</i>
                </button>
              </li>
              <li>
                <button type="button" className="is-soon" aria-disabled="true">
                  <Icon name="layers" />
                  {t('w3.fromGen')}
                  <i>{t('c.soon')}</i>
                </button>
              </li>
            </ul>
            <input
              ref={fileRef}
              type="file"
              accept=".glb,model/gltf-binary"
              multiple
              hidden
              data-testid="file-3d"
              onChange={(e) => {
                void addFiles([...(e.target.files ?? [])])
                e.target.value = ''
              }}
            />
          </Panel>
        </aside>

        <main className={`k-panel k3-center ${drop ? 'is-drop' : ''}`} aria-label={t('w3.view')} data-drop={t('w3.dropHere')} onDragOver={(e) => (e.preventDefault(), setDrop(true))} onDragLeave={() => setDrop(false)} onDrop={onDrop}>
          <div className="k3-meta">
            {asset ? (
              <>
                <span>
                  <Dot sev={sev} />
                  <b>
                    {asset.name} {angleLabel}
                  </b>
                  {t('w3.points', { n: score })}
                </span>
                <span className="k3-mut k-m">
                  {size} × {size}
                </span>
              </>
            ) : (
              <span className="k3-mut">{t('w3.pickHere')}</span>
            )}
          </div>
          <Viewport3d
            state={viewState}
            url={url}
            handleRef={handleRef}
            loadedRef={loadedRef}
            onChange={onChange}
            anim={override ? NO_ANIM : anim}
            onClips={onClips}
            onFaces={onFaces}
            onAnimTime={onAnimTime}
            onLoadError={() => setLoadFail(state.assetId)}
            overlay={
              !asset || loadFail ? (
                <div className="k3-empty" data-testid="empty-3d">
                  <span className="k3-eglyph">
                    <Icon name="cube" />
                  </span>
                  {loadFail ? (
                    <>
                      <b>{t('w3.readFail')}</b>
                      <p>{t('w3.readFailBody')}</p>
                    </>
                  ) : items.length === 0 ? (
                    <>
                      <b>{t('w3.noFiles')}</b>
                      <p>{t('w3.noFilesBody')}</p>
                    </>
                  ) : (
                    <>
                      <b>{t('w3.pickLeft')}</b>
                      <p>{t('w3.pickLeftBody')}</p>
                    </>
                  )}
                  {(loadFail || items.length === 0) && (
                    <Button variant="primary" icon="cube" data-nodrag onClick={() => fileRef.current?.click()}>
                      {t('w3.importFile')}
                    </Button>
                  )}
                </div>
              ) : undefined
            }
          />
          {asset && !loadFail && <ViewGizmo state={viewState} onChange={onChange} onPreview={setTween} />}
          <div className="k3-vtool" role="toolbar" aria-label={t('w3.tools')}>
            <button type="button" className="t k-m" aria-label={t('w3.zoomIn')} onClick={() => onChange({ distance: Math.max(LIMITS.distance.min, state.distance - 0.5) })}>
              +
            </button>
            <button type="button" className="t k-m" aria-label={t('w3.zoomOut')} onClick={() => onChange({ distance: Math.min(LIMITS.distance.max, state.distance + 0.5) })}>
              -
            </button>
            <i className="k-psep" />
            <button type="button" className="t" aria-label={t('w3.undo')} title={`${t('w3.undo')} (⌘Z)`} disabled={!canUndo} onClick={undo} data-testid="undo">
              <Icon name="undo" />
            </button>
            <button type="button" className="t" aria-label={t('w3.redo')} title={`${t('w3.redo')} (⌘⇧Z)`} disabled={!canRedo} onClick={redo} data-testid="redo">
              <Icon name="redo" />
            </button>
            <i className="k-psep" />
            <button type="button" className="t" title={t('w3.panTip')} disabled={state.pan.x === 0 && state.pan.y === 0} onClick={() => onChange({ pan: { x: 0, y: 0 } })} data-testid="fit">
              {t('w3.fit')}
            </button>
            <span className="t k-m" data-testid="angle-read">
              Y {r.y}° X {r.x}° Z {r.z}°
            </span>
          </div>
          {toast && (
            <div className="k3-toast" role="status">
              {toast}
            </div>
          )}
        </main>

        <Panel
          title={t('w3.refine')}
          icon="sliders"
          className="k-right"
          right={
            <div className="k-seg" role="tablist" aria-label={t('w3.rightPanel')}>
              {(
                [
                  ['props', t('w3.props'), undefined],
                  ['check', t('w3.check'), asset ? open.length : undefined],
                  ['ai', 'AI', undefined],
                ] as const
              ).map(([v, label, n]) => (
                <button key={v} type="button" role="tab" aria-selected={tab === v} className={tab === v ? 'is-on' : ''} onClick={() => setTab(v)} data-testid={`tab-${v}`}>
                  {label}
                  {n !== undefined && <b className="k-m k3-tn">{n}</b>}
                </button>
              ))}
            </div>
          }
        >
          {tab === 'props' && (
            <div className="k-rbody k3-body">
              <Sec title={t('w3.angle')}>
                <div className="k3-row3">
                  <Num label="Y" value={r.y} min={-180} max={180} onChange={(v) => setRot('y', v)} />
                  <Num label="X" value={r.x} min={-180} max={180} onChange={(v) => setRot('x', v)} />
                  <Num label="Z" value={r.z} min={-180} max={180} onChange={(v) => setRot('z', v)} />
                </div>
                <div className="k3-seg" role="group" aria-label={t('w3.anglePreset')}>
                  {PRESETS.map((p) => (
                    <button key={p.id} type="button" aria-pressed={matchPreset(r) === p.id} className={matchPreset(r) === p.id ? 'is-on' : ''} onClick={() => onChange({ rotation: { ...p.rotation } })}>
                      {p.label}
                    </button>
                  ))}
                </div>
              </Sec>
              <Sec title={t('w3.camera')} open={false}>
                <div className="k3-row2">
                  <Num label={t('w3.distance')} value={state.distance} min={LIMITS.distance.min} max={LIMITS.distance.max} step={0.1} onChange={(v) => onChange({ distance: Math.round(v * 100) / 100 })} />
                  <Num label={t('w3.fov')} value={state.fov} min={LIMITS.fov.min} max={LIMITS.fov.max} unit="°" onChange={(v) => onChange({ fov: v })} />
                </div>
              </Sec>
              <Sec title={t('w3.bg')}>
                <div className="k3-sw" role="group" aria-label={t('w3.bg')}>
                  {palette.map((c) => {
                    const on = bg.mode === 'solid' && colorEq(bg.color, c)
                    return <button key={c} type="button" style={{ background: c }} aria-label={t('w3.bgColor', { c })} aria-pressed={on} className={on ? 'is-on' : ''} onClick={() => onChange({ background: { mode: 'solid', color: c } })} />
                  })}
                  <button type="button" className={`is-none ${bg.mode === 'transparent' ? 'is-on' : ''}`} aria-label={t('w3.bgNone')} title={t('w3.transparent')} aria-pressed={bg.mode === 'transparent'} onClick={() => onChange({ background: { mode: 'transparent' } })} />
                </div>
                <p className="k3-hint">{t('w3.styleOnly')}</p>
              </Sec>
              <Sec title={t('w3.lightShadow')}>
                <div className="k3-seg" role="group" aria-label={t('w3.light')}>
                  {LIGHTS.map((l) => (
                    <button key={l.id} type="button" aria-pressed={state.light === l.id} className={state.light === l.id ? 'is-on' : ''} onClick={() => onChange({ light: l.id })}>
                      {l.label}
                    </button>
                  ))}
                </div>
                <Num label={t('w3.shadow')} value={state.shadow} min={0} max={1} step={0.05} tone={state.shadow > 0.4 ? 'warn' : undefined} onChange={(v) => onChange({ shadow: Math.round(v * 100) / 100 })} />
              </Sec>
              <Sec title={t('w3.color')}>
                <div className="k3-sw" role="group" aria-label={t('w3.tint')}>
                  <button type="button" className={`is-orig ${state.tint ? '' : 'is-on'}`} aria-label={t('w3.keepColor')} title={t('w3.original')} aria-pressed={!state.tint} onClick={() => onChange({ tint: '' })} data-testid="tint-orig" />
                  {palette.map((c) => {
                    const on = !!state.tint && colorEq(state.tint, c)
                    return <button key={c} type="button" style={{ background: c }} aria-label={t('w3.tintColor', { c })} aria-pressed={on} className={on ? 'is-on' : ''} onClick={() => onChange({ tint: c })} />
                  })}
                  <label className={`k3-tintpick ${state.tint && !palette.some((c) => colorEq(c, state.tint)) ? 'is-on' : ''}`} title={t('w3.custom')}>
                    <input type="color" aria-label={t('w3.tintCustom')} value={state.tint || '#888888'} onChange={(e) => onChange({ tint: e.target.value.toLowerCase() })} data-testid="tint-pick" />
                  </label>
                </div>
                <p className="k3-hint">{t('w3.tintNote')}</p>
              </Sec>
              <Sec title={t('w3.finish')}>
                <div className="k3-seg" role="group" aria-label={t('w3.finish')}>
                  {FINISHES.map((f) => (
                    <button key={f.id} type="button" aria-pressed={state.finish === f.id} className={state.finish === f.id ? 'is-on' : ''} onClick={() => onChange({ finish: f.id })}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </Sec>
              {faces.length > 1 && (
                <Sec title={t('w3.face')}>
                  <div className="k3-seg is-wrap" role="group" aria-label={t('w3.face')}>
                    {FACES.filter((f) => faces.includes(f.id)).map((f) => {
                      const on = (faces.includes(state.face as FaceId) ? state.face : DEFAULT_FACE_ID) === f.id
                      return (
                        <button key={f.id} type="button" aria-pressed={on} className={on ? 'is-on' : ''} onClick={() => onChange({ face: f.id })}>
                          {f.label}
                        </button>
                      )
                    })}
                  </div>
                </Sec>
              )}
              {clips.length > 0 && (
                <Sec title={t('w3.anim')}>
                  <div className="k3-seg is-wrap" role="group" aria-label={t('w3.clips')}>
                    {[{ name: '', label: t('w3.rest') }, ...clips.map((c) => ({ name: c.name, label: c.name }))].map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        aria-pressed={(anim.clip ?? '') === c.name}
                        className={(anim.clip ?? '') === c.name ? 'is-on' : ''}
                        onClick={() => setAnim(c.name ? { clip: c.name, time: 0, playing: true } : NO_ANIM)}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  {clip && (
                    <>
                      <div className="k3-playrow">
                        <Button small onClick={() => setAnim((a) => ({ ...a, playing: !a.playing }))} data-testid="anim-play">
                          {anim.playing ? t('w3.pause') : t('w3.play')}
                        </Button>
                        <span className="k-m" data-testid="anim-read">
                          {t('w3.timeRead', { a: anim.time.toFixed(2), b: clip.duration.toFixed(2) })}
                        </span>
                      </div>
                      <input type="range" className="k3-range" min={0} max={clip.duration} step={0.01} value={Math.min(anim.time, clip.duration)} aria-label={t('w3.frameTime')} data-testid="anim-time" onChange={(e) => setAnim((a) => ({ ...a, playing: false, time: Number(e.target.value) }))} />
                      <p className="k3-hint">{t('w3.frameNote')}</p>
                    </>
                  )}
                </Sec>
              )}
              <Sec title={t('w3.check')} right={open.length > 0 && asset ? <span className="k-chip">{open.length}</span> : undefined}>
                {checkPanel}
              </Sec>
              <Sec title={t('w3.expSize')}>{exportBlock}</Sec>
            </div>
          )}
          {tab === 'check' && (
            <div className="k-rbody k3-body">
              <div className="k-sum">
                <span className={`k-score is-${sevOfScore(score)}`}>{asset ? score : '-'}</span>
                <span className="k-of">/ 100</span>
                <dl>
                  <div>
                    <dt className="k-muted">{t('w3.mustFixLabel')}</dt>
                    <dd className="k-m">{asset ? errors : 0}</dd>
                  </div>
                  <div>
                    <dt className="k-muted">{t('w3.lookLabel')}</dt>
                    <dd className="k-m">{asset ? open.length - errors : 0}</dd>
                  </div>
                </dl>
              </div>
              {checkPanel}
              <Sec title={t('w3.expSize')}>{exportBlock}</Sec>
            </div>
          )}
          {tab === 'ai' && (
            <div className="k-rbody k3-body">
              <AiPane state={state} assets={items.map((i) => ({ id: i.id, name: i.name }))} onApply={onApply} health={bridge} onRecheck={recheck} />
            </div>
          )}
          {tab !== 'ai' && (
            <div className="k-rfoot">
              {asset && open.length > 0 ? (
                <>
                  <span>
                    <Dot sev={errors ? 'err' : 'warn'} /> {t('w3.left')} <span className="k-m">{open.length}</span>
                    <span className="k3-mut"> {t('w3.auto', { n: fixPlan.fixed })}</span>
                  </span>
                  <Button variant="primary" disabled={!fixPlan.fixed} onClick={fix} data-testid="autofix">
                    {t('w3.fixSafe')} <span className="k-m">{fixPlan.fixed}</span>
                  </Button>
                </>
              ) : (
                <span>{asset ? t('w3.noneLeft') : t('w3.pickToCheck')}</span>
              )}
            </div>
          )}
        </Panel>
      </div>
      <StatusBar
        right={
          <>
            <StatusItem dot={bridge ? 'ok' : undefined}>{t('w3.aiConn', { s: bridge === undefined ? t('w3.checkingS') : bridge ? t('w3.on') : t('w3.off') })}</StatusItem>
            <StatusSep />
            <StatusItem icon="sliders">{style.name}</StatusItem>
          </>
        }
      >
        <StatusItem icon={saving ? undefined : 'check'}>{saving ? t('sb.saving') : t('hm.saved')}</StatusItem>
        <StatusSep />
        <StatusItem icon="cube">
          {asset ? asset.name : t('w3.noPick')} {asset && <span className="k-m">{angleLabel}</span>}
        </StatusItem>
        <StatusSep />
        <StatusItem dot={sev}>{asset ? (open.length ? t('w3.statIssues', { n: open.length }) : t('w3.statDone')) : t('w3.statWait')}</StatusItem>
      </StatusBar>
    </div>
  )
}

