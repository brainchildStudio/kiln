import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../i18n'
import { Link, navigate } from '../router'
import { colorEq } from '../bench3d/checks'
import { useHistory } from '../history/useHistory'
import { getProject, getWork, type Project, type Work } from '../store/db'
import { profileOf } from '../profile/model'
import { styleOf } from '../store/projects'
import { createWorkStudio, duplicateWorkStudio, loadStudioDoc, saveStudioDoc, studioWorks } from '../store/studio'
import { touchWork } from '../store/bench3d'
import { accentOf, followSns, printProfileOf, snsExportIdx, snsSourceOf, SNS_EXAMPLE } from '../studio/apply'
import { autofixStudio, openChecks, runStudioChecks, scoreOf, studioSignature } from '../studio/checks'
import { download, elementToPng, pngName, safeName, zipPngs } from '../studio/export'
import {
  MENU_SIZE_LABEL, PRINT_STYLE_LABEL, PRINT_STYLE_OPTIONS, PRINT_SIZES, PRINT_LIMITS, SIZE_LABEL, SNS_BG_LABEL, SNS_BGS, SNS_FIELDS, SNS_KIND_LABEL, SNS_KINDS, SNS_LIMITS, STUDIO_HINT, STUDIO_KINDS, STUDIO_LABEL, EMPTY_NEWS, docKindOf,
  type PrintBody, type SnsBody, type SnsBg, type SnsCardKind, type StudioDoc, type StudioKind,
} from '../studio/model'
import { MARKS, MARK_IDS } from '../studio/render/shapes'
import { SNS_H, SNS_W, SnsCard } from '../studio/render/sns-cards'
import { Guides, useFit } from '../studio/render/print/fit'
import { SheetMode } from '../studio/render/print/sheet-mode'
import { Boxed, exportable, exportBlock, pageMm, printSlug, sheetsOf, type SheetItem } from '../studio/sheets'
import { type PaperId } from '../studio/render/print/units'
import './theme.css'
import './kit.css'
import './wk.css'
import './wk3.css'
import './ws.css'
import { BenchSeg } from './BenchSeg'
import { Icon } from './icons'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, sevOfScore } from './kit'
import { CheckList, Sec } from './Wk3Parts'

const steps = () => [t('wi.step1'), t('w3.step2'), t('w3.step3')]
const SCALES = [
  { v: 0.7, get label() { return t('wi.small') } },
  { v: 1, get label() { return t('wi.fit') } },
  { v: 1.4, get label() { return t('wi.large') } },
] as const

/** 내보낼 그림 한 장: 이름, 그릴 DOM, 크기(px), 배율 */
type Shot = { key: string; label: string; w: number; h: number; ratio: number; node: ReactNode }

export function Ws({ id }: { id: string }) {
  const [work, setWork] = useState<Work | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [siblings, setSiblings] = useState<Work[]>([])
  const [missing, setMissing] = useState(false)
  const [ready, setReady] = useState(false)
  const { doc, reset, commit, undo, redo, canUndo, canRedo } = useHistory<StudioDoc>()
  const [firedSig, setFiredSig] = useState<string | null>(null)
  const [sel, setSel] = useState(0)
  const [tab, setTab] = useState<'props' | 'check'>('props')
  const [scale, setScale] = useState<number>(1)
  const [guides, setGuides] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [tip, setTip] = useState(false)
  const [width, setWidth] = useState(720)
  const [printing, setPrinting] = useState(false)
  const [newMenu, setNewMenu] = useState(false)
  const boardRef = useRef<HTMLDivElement>(null)
  const centerRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const toastT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const flash = (m: string) => {
    setToast(m)
    clearTimeout(toastT.current)
    toastT.current = setTimeout(() => setToast(null), 3200)
  }

  // 작업 읽기
  useEffect(() => {
    let dead = false
    ;(async () => {
      const w = await getWork(id)
      if (dead) return
      if (!w || w.bench !== 'studio') return setMissing(true)
      const [pj, rec, sibs] = await Promise.all([getProject(w.projectId), loadStudioDoc(id), studioWorks(w.projectId)])
      if (dead) return
      if (!rec) return setMissing(true)
      setProject(pj ?? null)
      setWork(w)
      reset(rec.doc)
      setFiredSig(rec.firedSig)
      setSiblings(sibs)
      setReady(true)
    })()
    return () => {
      dead = true
    }
  }, [id, reset])

  const profile = useMemo(() => profileOf(project ?? undefined), [project])
  const style = useMemo(() => styleOf(project ?? undefined), [project])
  const palette = useMemo(() => [...new Set(style.colors.map((c) => c.toLowerCase()))].slice(0, 7), [style])

  // 프로필을 따르는 SNS 묶음은 지금 프로필 글로 보인다
  const shown: StudioDoc | null = useMemo(() => (doc ? (doc.kind === 'sns' ? { kind: 'sns', body: followSns(doc.body, profile) } : doc) : null), [doc, profile])

  // 저장(잠깐 모아서)
  useEffect(() => {
    if (!ready || !work || !doc) return
    setSaving(true)
    const t = setTimeout(() => {
      void saveStudioDoc(id, doc, firedSig).then(() => touchWork(work)).then(setWork).finally(() => setSaving(false))
    }, 400)
    return () => clearTimeout(t)
    // work 는 저장 뒤 바뀌므로 넣지 않는다(무한 반복 방지)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, id, doc, firedSig])

  useEffect(() => {
    const el = centerRef.current
    if (!el || !ready) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [ready])

  const patch = commit

  // 그릴 종이들
  const accent = shown ? accentOf(profile, shown.body.accent) : accentOf(profile)
  const built = useMemo(() => {
    if (!shown) return null
    if (shown.kind === 'sns') {
      const src = snsSourceOf(profile, accent)
      const cards = shown.body.cards
      const items = cards.map((c, i) => ({
        key: c.id,
        label: `${i + 1}. ${SNS_KIND_LABEL[c.kind]}`,
        w: SNS_W,
        h: SNS_H,
        bleed: 0,
        k: 1,
        node: <SnsCard card={c} n={i + 1} total={cards.length} team={src.team} people={src.people} preview examples={src.examples} />,
        shot: <SnsCard card={c} n={i + 1} total={cards.length} team={src.team} people={src.people} preview={false} />,
      }))
      return { kind: 'sns' as const, items, slug: printSlug(src.team.nameEn, 'sns') }
    }
    const r = sheetsOf(shown.body, profile)
    return { kind: 'print' as const, items: r.sheets.map((s) => ({ ...s, shot: s.node })), slug: printSlug(r.profile.brand.nameEn || r.profile.brand.name, shown.body.print) }
  }, [shown, profile, accent])

  const count = built?.items.length ?? 0
  const cur = Math.min(sel, Math.max(0, count - 1))

  // 글자 넘침은 그린 뒤 DOM 으로 잰다
  const fitKey = useMemo(() => JSON.stringify([shown, profile, guides]), [shown, profile, guides])
  const fit = useFit(boardRef, ready && !!built, fitKey)
  const checks = shown ? runStudioChecks(shown, profile, palette, fit ?? null) : []
  const open = openChecks(checks)
  const errors = open.filter((c) => c.sev === 'err').length
  const score = scoreOf(checks)
  const sig = shown ? studioSignature(shown, profile) : ''
  const fired = firedSig === sig
  const fireOk = !!doc && errors === 0 && !!fit && !busy
  const step = fired ? 3 : errors === 0 ? 2 : 1
  const fixPlan = shown ? autofixStudio(shown, profile, palette) : { doc: shown, fixed: 0 }
  const sev = errors ? 'err' : open.length ? 'warn' : 'ok'

  // 내보낼 그림: 스튜디오가 숨겨 둔 무대(stage)에 그려 한 장씩 PNG 로
  const shots: Shot[] = useMemo(() => {
    if (!built || !shown) return []
    if (shown.kind === 'sns') {
      const keep = snsExportIdx(shown.body.cards)
      return keep.map((i) => ({ key: built.items[i].key, label: built.items[i].label, w: SNS_W, h: SNS_H, ratio: 1, node: (built.items[i] as { shot: ReactNode }).shot }))
    }
    const { items } = exportable(built.items as SheetItem[])
    return items.map((s) => ({ key: s.key, label: s.label, w: s.w, h: s.h, ratio: 2, node: <SheetMode.Provider value="crop"><div style={{ width: s.w, height: s.h }}>{s.node}</div></SheetMode.Provider> }))
  }, [built, shown])

  const shotsReady = shown ? (shown.kind === 'sns' ? true : !exportBlock(shown.body as PrintBody, printProfileOf(profile, accent))) : false
  const capture = async (list: Shot[]) => {
    const root = stageRef.current
    if (!root) throw new Error(t('wi.noArt'))
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const out: { name: string; blob: Blob }[] = []
    for (const [i, s] of list.entries()) {
      const el = root.querySelector<HTMLElement>(`[data-shot="${s.key}"]`)
      if (!el) throw new Error(t('wi.noEl'))
      out.push({ name: pngName(built!.slug, i, s.label.replace(/^\d+\.\s*/, '')), blob: await elementToPng(el, s.ratio) })
    }
    return out
  }
  const exportOne = async () => {
    const s = shots.find((x) => x.key === built?.items[cur]?.key)
    if (!s) return flash(t('ws.emptyOne'))
    setBusy(true)
    try {
      const [f] = await capture([s])
      download(f.blob, f.name)
      flash(t('w3.saved', { name: f.name, px: `${s.w * s.ratio} x ${s.h * s.ratio}` }))
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const exportAll = async (): Promise<boolean> => {
    if (!shots.length) {
      flash(t('ws.noneToExport'))
      return false
    }
    setBusy(true)
    try {
      const files = await capture(shots)
      const name = `${built!.slug}-${t('w3.zipCount', { n: files.length })}.zip`
      download(await zipPngs(files), name)
      flash(t('w3.savedName', { name }))
      return true
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  const fire = async () => {
    if (await exportAll()) setFiredSig(sig)
  }
  const fix = () => fixPlan.doc && commit(() => fixPlan.doc as StudioDoc)

  // 인쇄: 재단 여백까지 그린 종이를 body 에 올리고 브라우저 인쇄를 부른다
  const printable = shown?.kind === 'print' && built ? exportable(built.items as SheetItem[]).items : []
  const doPrint = () => {
    if (!printable.length) return flash(t('ws.noPaper'))
    setPrinting(true)
  }
  useEffect(() => {
    if (!printing) return
    const done = () => setPrinting(false)
    window.addEventListener('afterprint', done, { once: true })
    const t = setTimeout(() => window.print(), 80)
    return () => {
      clearTimeout(t)
      window.removeEventListener('afterprint', done)
    }
  }, [printing])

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
  if (!work || !ready || !doc || !shown || !built) return <div className="kiln-app k-wk" aria-busy="true" />

  const kind: StudioKind = docKindOf(doc)
  const pageMmText = built.kind === 'print' && built.items[0] ? (() => { const m = pageMm(built.items[0] as SheetItem); return `${m.w} x ${m.h} mm` })() : `${SNS_W} x ${SNS_H}px`

  // ---- 편집 ----
  const setAccent = (c: string) => patch((d) => ({ ...d, body: { ...d.body, accent: c } }) as StudioDoc)
  const sns = shown.kind === 'sns' ? (shown.body as SnsBody) : null
  const prt = shown.kind === 'print' ? (shown.body as PrintBody) : null
  const card = sns?.cards[cur]
  /** 카드 값을 고친다. 프로필을 따르던 묶음이면 지금 글을 그대로 굳히고 따름을 끈다 */
  const editCard = (i: number, fn: (c: SnsBody['cards'][number]) => SnsBody['cards'][number], group: string | null = null) =>
    patch((d) => {
      if (d.kind !== 'sns') return d
      const base = d.body.follow ? followSns(d.body, profile) : d.body
      return { kind: 'sns', body: { ...base, follow: false, cards: base.cards.map((c, j) => (j === i ? fn(c) : c)) } }
    }, group)
  const setLine = (i: number, line: number, text: string) =>
    editCard(i, (c) => ({ ...c, lines: SNS_FIELDS[c.kind].map((_, k) => (k === line ? [...text.replace(/[\u0000-\u001f]/g, ' ')].slice(0, SNS_LIMITS.lineChars).join('') : (c.lines[k] ?? ''))) }), `line:${i}:${line}`)
  const setFollow = (on: boolean) => patch((d) => (d.kind === 'sns' ? { kind: 'sns', body: { ...d.body, follow: on } } : d))
  const addCard = (k: SnsCardKind) =>
    patch((d) => {
      if (d.kind !== 'sns' || d.body.cards.length >= SNS_LIMITS.cards) return d
      const n = Math.max(0, ...d.body.cards.map((c) => Number(c.id.slice(1)) || 0)) + 1
      const base = d.body.follow ? followSns(d.body, profile) : d.body
      return { kind: 'sns', body: { ...base, cards: [...base.cards, { id: `c${n}`, kind: k, lines: SNS_FIELDS[k].map(() => ''), bg: k === 'done' ? 'dark' : 'white' }] } }
    })
  const moveCard = (i: number, dir: -1 | 1) =>
    patch((d) => {
      if (d.kind !== 'sns') return d
      const j = i + dir
      if (j < 0 || j >= d.body.cards.length) return d
      const cs = [...d.body.cards]
      ;[cs[i], cs[j]] = [cs[j], cs[i]]
      return { kind: 'sns', body: { ...d.body, cards: cs } }
    })
  const dropCard = (i: number) =>
    patch((d) => (d.kind === 'sns' && d.body.cards.length > 1 ? { kind: 'sns', body: { ...d.body, cards: d.body.cards.filter((_, j) => j !== i) } } : d))
  const editPrint = (p: Partial<PrintBody>) => patch((d) => (d.kind === 'print' ? { kind: 'print', body: { ...d.body, ...p } } : d))
  const editNews = (k: keyof typeof EMPTY_NEWS, v: string) => patch((d) => (d.kind === 'print' ? { kind: 'print', body: { ...d.body, news: { ...EMPTY_NEWS, ...d.body.news, [k]: v } } } : d), `news:${k}`)

  const newWork = async (k: StudioKind) => {
    setNewMenu(false)
    navigate(`/w/${(await createWorkStudio(work.projectId, k)).id}`)
  }

  // ---- 화면 조각 ----
  const items = built.items as (SheetItem & { shot?: ReactNode })[]
  const baseW = Math.max(...items.map((s) => s.w * s.k + (built.kind === 'print' ? s.bleed * 2 * s.k : 0)), 1)
  const fitScale = built.kind === 'sns' ? 0.3 : Math.min(1, Math.max(0.15, (width - 72) / baseW))
  const z = fitScale * scale

  const swatches = (
    <>
      <div className="k3-sw" role="group" aria-label={t('ws.accent')}>
        <button type="button" className={`is-none ws-follow ${shown.body.accent === '' ? 'is-on' : ''}`} aria-pressed={shown.body.accent === ''} title={t('wi.pjBasis')} aria-label={t('wi.pjBasisColor')} onClick={() => setAccent('')} style={{ background: accentOf(profile) }} />
        {palette.map((c) => {
          const on = shown.body.accent !== '' && colorEq(shown.body.accent, c)
          return <button key={c} type="button" style={{ background: c }} aria-label={t('ws.accentColor', { c })} aria-pressed={on} className={on ? 'is-on' : ''} onClick={() => setAccent(c)} />
        })}
      </div>
      <p className="k3-hint">{t('wi.styleOnly')}</p>
    </>
  )

  const checkPanel = (
    <>
      <CheckList checks={checks} />
      <p className="k-note">{t('ws.checkNote')}</p>
    </>
  )

  const exportBlockUi = (
    <>
      <span className="k3-hint k-m">{pageMmText}{built.kind === 'print' ? t('ws.trimSize') : ''}</span>
      <Button block icon="download" disabled={busy || !shots.length} onClick={() => void exportOne()} data-testid="export-btn">
        {built.kind === 'sns' ? t('ws.cardPng') : t('ws.pagePng')}
      </Button>
      <Button block icon="layers" disabled={busy || !shots.length} onClick={() => void exportAll()} data-testid="export-all">
        {t('wi.allZip')} <span className="k-m">{t('ws.nSheets', { n: shots.length })}</span>
      </Button>
      {built.kind === 'print' && (
        <Button block icon="monitor" disabled={busy || !printable.length || !shotsReady} onClick={doPrint} data-testid="print-btn">
          {t('ws.print')}
        </Button>
      )}
      {shown.kind === 'print' && !shotsReady && <p className="k3-hint">{exportBlock(shown.body as PrintBody, printProfileOf(profile, accent))}</p>}
      {shown.kind === 'sns' && shots.length < count && <p className="k3-hint">{t('ws.skipEmpty')}</p>}
    </>
  )

  const props = (
    <div className="k-rbody k3-body">
      {shown.kind === 'sns' && sns && card && (
        <>
          <Sec title={t('ws.source')}>
            <label className="ws-row">
              <input type="checkbox" checked={sns.follow} onChange={(e) => setFollow(e.target.checked)} data-testid="follow" />
              <span>{t('ws.follow')}</span>
            </label>
            <p className="k3-hint">{sns.follow ? t('ws.followOn') : t('ws.followOff')}</p>
            <Link to={`/p/${work.projectId}/style`} className="ws-link">
              {t('wi.editProf')}
            </Link>
          </Sec>
          <Sec title={t('ws.cardTitle', { n: cur + 1, kind: SNS_KIND_LABEL[card.kind] })}>
            <div className="ws-fields">
              {SNS_FIELDS[card.kind].map((f, k) => (
                <label key={f} className="ws-field">
                  <span>{f}</span>
                  <textarea className="k-input" rows={2} value={card.lines[k] ?? ''} maxLength={SNS_LIMITS.lineChars} placeholder={SNS_EXAMPLE[card.kind as 'problem' | 'solve' | 'done' | 'people']?.[k] ?? ''} aria-label={`${f}`} onChange={(e) => setLine(cur, k, e.target.value)} data-testid={`line-${k}`} />
                </label>
              ))}
            </div>
            <div className="k3-seg" role="group" aria-label={t('ws.bg')}>
              {SNS_BGS.map((b) => (
                <button key={b} type="button" aria-pressed={card.bg === b} className={card.bg === b ? 'is-on' : ''} onClick={() => editCard(cur, (c) => ({ ...c, bg: b as SnsBg }))}>
                  {SNS_BG_LABEL[b]}
                </button>
              ))}
            </div>
          </Sec>
          <Sec title={t('ws.order')}>
            <div className="ws-btns">
              <Button small disabled={cur === 0} onClick={() => (moveCard(cur, -1), setSel(cur - 1))}>
                {t('ws.forward')}
              </Button>
              <Button small disabled={cur === count - 1} onClick={() => (moveCard(cur, 1), setSel(cur + 1))}>
                {t('ws.backward')}
              </Button>
              <Button small variant="danger" disabled={count <= 1} onClick={() => (dropCard(cur), setSel(Math.max(0, cur - 1)))}>
                {t('st.remove')}
              </Button>
            </div>
            <div className="k3-seg is-wrap" role="group" aria-label={t('ws.addCard')}>
              {SNS_KINDS.map((k) => (
                <button key={k} type="button" disabled={count >= SNS_LIMITS.cards} onClick={() => (addCard(k), setSel(count))}>
                  + {SNS_KIND_LABEL[k]}
                </button>
              ))}
            </div>
          </Sec>
        </>
      )}
      {prt && (
        <>
          <Sec title={t('ws.source')}>
            <p className="k3-hint">{t('ws.printSource')}</p>
            <Link to={`/p/${work.projectId}/style`} className="ws-link">
              {t('wi.editProf')}
            </Link>
          </Sec>
          <Sec title={t('ws.inner')}>
            <div className="k3-seg" role="group" aria-label={t('ws.inner')}>
              {PRINT_STYLE_OPTIONS[prt.print].map((s) => (
                <button key={s} type="button" aria-pressed={prt.style === s} className={prt.style === s ? 'is-on' : ''} onClick={() => editPrint({ style: s })}>
                  {PRINT_STYLE_LABEL[prt.print][s]}
                </button>
              ))}
            </div>
            {PRINT_SIZES[prt.print].length > 1 && (
              <div className="k3-seg" role="group" aria-label={t('ws.paperSize')}>
                {PRINT_SIZES[prt.print].map((s: PaperId) => (
                  <button key={s} type="button" aria-pressed={prt.size === s} className={prt.size === s ? 'is-on' : ''} onClick={() => editPrint({ size: s })}>
                    {(prt.print === 'menu' ? MENU_SIZE_LABEL : SIZE_LABEL)[s]}
                  </button>
                ))}
              </div>
            )}
          </Sec>
          <Sec title={t('wi.mark')}>
            <div className="k3-seg is-wrap" role="group" aria-label={t('wi.mark')}>
              {MARK_IDS.map((m) => (
                <button key={m} type="button" aria-pressed={prt.mark === m} className={prt.mark === m ? 'is-on' : ''} onClick={() => editPrint({ mark: m })}>
                  {MARKS[m].label}
                </button>
              ))}
            </div>
            <p className="k3-hint">{t('ws.markNote')}</p>
          </Sec>
          {prt.print === 'flyer' && (
            <Sec title={t('ws.news')}>
              <div className="ws-fields">
                {(
                  [
                    ['kicker', t('ws.kicker'), PRINT_LIMITS.newsChars],
                    ['headline', t('ws.headline'), PRINT_LIMITS.headlineChars * 2],
                    ['period', t('ws.period'), PRINT_LIMITS.newsChars],
                    ['note', t('ws.note'), PRINT_LIMITS.newsChars],
                  ] as const
                ).map(([k, label, max]) => (
                  <label key={k} className="ws-field">
                    <span>{label}</span>
                    <textarea className="k-input" rows={k === 'headline' ? 3 : 1} maxLength={max} value={prt.news?.[k] ?? ''} aria-label={label} onChange={(e) => editNews(k, k === 'headline' ? e.target.value.split('\n').slice(0, 3).join('\n') : e.target.value.replace(/\n/g, ' '))} data-testid={`news-${k}`} />
                  </label>
                ))}
              </div>
            </Sec>
          )}
        </>
      )}
      <Sec title={t('ws.accent')}>{swatches}</Sec>
      <Sec title={t('w3.check')} right={open.length > 0 ? <span className="k-chip">{open.length}</span> : undefined}>
        {checkPanel}
      </Sec>
      <Sec title={t('wi.export')}>{exportBlockUi}</Sec>
    </div>
  )

  const listLabel = (w: Work) => w.name
  return (
    <div className="kiln-app k-wk k-w3 k-ws">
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
        <BenchSeg projectId={project?.id} current="studio" />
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
            <span>/</span>
            <span>{STUDIO_LABEL[kind]}</span>
          </div>
        </div>
        <div className="k-right-tools">
          <div className="k-badge">
            <span>
              {t('wk.score')} <b className={`k-m is-${sevOfScore(score)}`}>{score}</b>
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
            <Button variant="fire" className={fired ? 'is-done' : fireOk ? 'is-ready' : ''} icon={fired ? 'check' : fireOk ? 'flame' : 'lock'} disabled={!fireOk || fired} onClick={() => void fire()} data-testid="fire">
              {fired ? t('w3.fired') : t('hm.step3')}
            </Button>
            {tip && !fireOk && !fired && <span className="k-tip">{busy ? t('w3.exporting') : !fit ? t('ws.measuring') : t('w3.mustFix', { n: errors })}</span>}
          </span>
        </div>
      </header>

      <div className="k-main">
        <aside className="k-left">
          <Panel title={t('wi.works')} icon="layers" className="k3-assets" count={siblings.length}>
            <div className="ws-new">
              <Button small icon="plus" onClick={() => setNewMenu(!newMenu)} aria-expanded={newMenu} data-testid="ws-new">
                {t('ws.newWork')}
              </Button>
              {newMenu && (
                <ul className="ws-newmenu" aria-label={t('ws.newKind')}>
                  {STUDIO_KINDS.map((k) => (
                    <li key={k}>
                      <button type="button" onClick={() => void newWork(k)} data-testid={`new-${k}`}>
                        <b>{STUDIO_LABEL[k]}</b>
                        <small>{STUDIO_HINT[k]}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="k3-alist">
              {siblings.map((w) => (
                <div key={w.id} className={`k3-as ${w.id === id ? 'is-on' : ''}`}>
                  <button type="button" className="k3-pick" onClick={() => w.id !== id && navigate(`/w/${w.id}`)}>
                    <span className="k3-tl">
                      <Icon name="layout" />
                    </span>
                    <span className="k3-an">{listLabel(w)}</span>
                  </button>
                  {w.id !== id && (
                    <button type="button" className="ws-dup" aria-label={t('wi.dupOf', { name: w.name })} title={t('wi.dup')} onClick={async () => (await duplicateWorkStudio(w), setSiblings(await studioWorks(work.projectId)))}>
                      <Icon name="copy" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Panel>
          <Panel title={built.kind === 'sns' ? t('ws.card') : kind === 'deck' ? t('ws.sheet') : t('ws.page')} icon="stack" count={count}>
            <ol className="ws-pages" aria-label={t('ws.pageList')}>
              {items.map((s, i) => (
                <li key={s.key}>
                  <button type="button" className={i === cur ? 'is-on' : ''} onClick={() => setSel(i)} data-testid={`page-${i}`}>
                    <i className="k-m">{i + 1}</i>
                    {s.label.replace(/^\d+\.\s*/, '')}
                    {s.example && <small>{t('ws.example')}</small>}
                  </button>
                </li>
              ))}
              {items.length === 0 && <li className="ws-none">{t('ws.noPages')}</li>}
            </ol>
          </Panel>
        </aside>

        <main className="k-panel k3-center ws-center" aria-label={t('wi.board')} ref={centerRef}>
          <div className="k3-meta">
            <span>
              <Dot sev={sev} />
              <b>{work.name}</b>
              {t('w3.points', { n: score })}
            </span>
            <span className="k3-mut k-m">{pageMmText}</span>
          </div>
          <Guides.Provider value={guides && built.kind === 'print'}>
            <div className="ws-scroll">
              <div className={`ws-board is-${built.kind}`} ref={boardRef} data-testid="board">
                {items.length === 0 && (
                  <div className="k3-empty">
                    <b>{t('ws.nothing')}</b>
                    <p>{shown.kind === 'print' ? exportBlock(shown.body as PrintBody, printProfileOf(profile, accent)) : ''}</p>
                    <Link to={`/p/${work.projectId}/style`} className="k-btn">
                      {t('ws.fillProf')}
                    </Link>
                  </div>
                )}
                {items.map((s, i) => (
                  <figure key={s.key} className={`ws-sheet ${i === cur ? 'is-on' : ''} ${s.example ? 'is-ex' : ''}`}>
                    <button type="button" className="ws-pick" aria-label={t('ws.pick', { name: s.label })} aria-pressed={i === cur} onClick={() => setSel(i)}>
                      <div style={{ width: s.w * z * s.k + (built.kind === 'print' ? s.bleed * 2 * s.k * z : 0), height: s.h * z * s.k + (built.kind === 'print' ? s.bleed * 2 * s.k * z : 0) }}>
                        <div style={{ transform: `scale(${z})`, transformOrigin: '0 0', width: 'max-content' }}>{built.kind === 'sns' ? <div style={{ width: SNS_W, height: SNS_H }}>{s.node}</div> : <Boxed item={s} mode="view" />}</div>
                      </div>
                    </button>
                    <figcaption>
                      <span className="k-m">{i + 1}</span>
                      {s.label.replace(/^\d+\.\s*/, '')}
                      {s.example && <em>{t('ws.exampleNote')}</em>}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </Guides.Provider>
          <div className="k3-vtool" role="toolbar" aria-label={t('w3.tools')}>
            <button type="button" className="t" aria-label={t('w3.undo')} title={`${t('w3.undo')} (⌘Z)`} disabled={!canUndo} onClick={undo} data-testid="undo">
              <Icon name="undo" />
            </button>
            <button type="button" className="t" aria-label={t('w3.redo')} title={`${t('w3.redo')} (⌘⇧Z)`} disabled={!canRedo} onClick={redo} data-testid="redo">
              <Icon name="redo" />
            </button>
            <i className="k-psep" />
            {SCALES.map((s) => (
              <button key={s.v} type="button" className={`t ${scale === s.v ? 'is-on' : ''}`} aria-pressed={scale === s.v} onClick={() => setScale(s.v)}>
                {s.label}
              </button>
            ))}
            {built.kind === 'print' && (
              <>
                <i className="k-psep" />
                <button type="button" className={`t ${guides ? 'is-on' : ''}`} aria-pressed={guides} onClick={() => setGuides(!guides)}>
                  {t('ws.guides')}
                </button>
              </>
            )}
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
                  ['check', t('w3.check'), open.length],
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
          {tab === 'props' && props}
          {tab === 'check' && (
            <div className="k-rbody k3-body">
              <div className="k-sum">
                <span className={`k-score is-${sevOfScore(score)}`}>{score}</span>
                <span className="k-of">/ 100</span>
                <dl>
                  <div>
                    <dt className="k-muted">{t('w3.mustFixLabel')}</dt>
                    <dd className="k-m">{errors}</dd>
                  </div>
                  <div>
                    <dt className="k-muted">{t('w3.lookLabel')}</dt>
                    <dd className="k-m">{open.length - errors}</dd>
                  </div>
                </dl>
              </div>
              {checkPanel}
              <Sec title={t('wi.export')}>{exportBlockUi}</Sec>
            </div>
          )}
          <div className="k-rfoot">
            {open.length > 0 ? (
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
              <span>{t('w3.noneLeft')}</span>
            )}
          </div>
        </Panel>
      </div>
      <StatusBar
        right={
          <StatusItem icon="sliders">{style.name}</StatusItem>
        }
      >
        <StatusItem icon={saving ? undefined : 'check'}>{saving ? t('sb.saving') : t('hm.saved')}</StatusItem>
        <StatusSep />
        <StatusItem icon="layout">
          {STUDIO_LABEL[kind]} <span className="k-m">{count}</span>
        </StatusItem>
        <StatusSep />
        <StatusItem dot={sev}>{open.length ? t('w3.statIssues', { n: open.length }) : t('w3.statDone')}</StatusItem>
      </StatusBar>

      {/* 내보내기 무대: 화면 밖에 실제 크기로 그려 두고 한 장씩 PNG 로 바꾼다 */}
      <div className="ws-stage" ref={stageRef} aria-hidden>
        {shots.map((s) => (
          <div key={s.key} data-shot={s.key} style={{ width: s.w, height: s.h }}>
            {s.node}
          </div>
        ))}
      </div>
      {printing &&
        createPortal(
          <div className="ws-printarea" data-testid="printarea">
            <style>{`@page { size: ${pageMm(printable[0]).w}mm ${pageMm(printable[0]).h}mm; margin: 0 }`}</style>
            {printable.map((s) => (
              <div key={s.key} className="ws-printpage">
                <Boxed item={{ ...s, k: 1 }} mode="bleed" />
              </div>
            ))}
          </div>,
          document.body,
        )}
      <span hidden>{safeName(work.name)}</span>
    </div>
  )
}
