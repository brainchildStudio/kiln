import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, navigate } from '../router'
import { colorEq } from '../bench3d/checks'
import { useHistory } from '../history/useHistory'
import { getProject, getWork, type Project, type Work } from '../store/db'
import { profileOf } from '../profile/model'
import { styleOf } from '../store/projects'
import { createWorkIcon, duplicateWorkIcon, iconWorks, loadIconDoc, saveIconDoc } from '../store/icon'
import { touchWork } from '../store/bench3d'
import { accentOf } from '../studio/apply'
import { download, elementToPng } from '../studio/export'
import { MARKS, MARK_IDS, Glyph } from '../studio/render/shapes'
import { autofixIcon, iconSignature, openChecks, runIconChecks, scoreOf } from '../icon/checks'
import { colorsJson, iconSlug, piecesOf, readmeOf, zipFiles, type Piece } from '../icon/export'
import {
  ICON_BGS, ICON_BG_LABEL, ICON_GLYPHS, ICON_LIMITS, ICON_SHAPES, ICON_SHAPE_LABEL, ICON_SIZES, ICON_WEIGHTS, ICON_WEIGHT_LABEL,
  type IconBody,
} from '../icon/model'
import { appIconSvg, colorsOf, lockupH, lockupV, markSvg, minVisiblePx, wordOf } from '../icon/render'
import './theme.css'
import './kit.css'
import './wk.css'
import './wk3.css'
import './ws.css'
import './wi.css'
import { BenchSeg } from './BenchSeg'
import { Icon } from './icons'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, sevOfScore } from './kit'
import { CheckList, Sec } from './Wk3Parts'

const STEPS = ['채우기', '다듬기', '굽기']
const SCALES = [
  { v: 0.8, label: '작게' },
  { v: 1, label: '맞춤' },
  { v: 1.3, label: '크게' },
] as const
const SMALL_STEPS = [16, 24, 32, 48, 64]

/** SVG 글을 정해 둔 크기 상자에 넣는다(글은 render.ts 가 만든 것뿐이라 안전) */
function Art({ svg, w, h, label }: { svg: string; w: number; h: number; label?: string }) {
  return <span className="wi-art" style={{ width: w, height: h }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} dangerouslySetInnerHTML={{ __html: svg }} />
}

export function Wi({ id }: { id: string }) {
  const [work, setWork] = useState<Work | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [siblings, setSiblings] = useState<Work[]>([])
  const [missing, setMissing] = useState(false)
  const [ready, setReady] = useState(false)
  const { doc: body, reset, commit, undo, redo, canUndo, canRedo } = useHistory<IconBody>()
  const [firedSig, setFiredSig] = useState<string | null>(null)
  const [tab, setTab] = useState<'props' | 'check'>('props')
  const [scale, setScale] = useState<number>(1)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [tip, setTip] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const toastT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const flash = (m: string) => {
    setToast(m)
    clearTimeout(toastT.current)
    toastT.current = setTimeout(() => setToast(null), 3200)
  }

  useEffect(() => {
    let dead = false
    ;(async () => {
      const w = await getWork(id)
      if (dead) return
      if (!w || w.bench !== 'icon') return setMissing(true)
      const [pj, rec, sibs] = await Promise.all([getProject(w.projectId), loadIconDoc(id), iconWorks(w.projectId)])
      if (dead) return
      if (!rec) return setMissing(true)
      setProject(pj ?? null)
      setWork(w)
      reset(rec.body)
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

  useEffect(() => {
    if (!ready || !work || !body) return
    setSaving(true)
    const t = setTimeout(() => {
      void saveIconDoc(id, body, firedSig).then(() => touchWork(work)).then(setWork).finally(() => setSaving(false))
    }, 400)
    return () => clearTimeout(t)
    // work 는 저장 뒤 바뀌므로 넣지 않는다(무한 반복 방지)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, id, body, firedSig])

  const patch = useCallback((p: Partial<IconBody>, group: string | null = null) => commit((b) => ({ ...b, ...p }), group), [commit])

  const view = useMemo(() => {
    if (!body) return null
    const c = colorsOf(profile, body.accent)
    const word = wordOf(body, profile)
    return { c, word, pieces: piecesOf(body, profile), need: minVisiblePx(body) }
  }, [body, profile])

  const checks = body ? runIconChecks(body, profile, palette) : []
  const open = openChecks(checks)
  const errors = open.filter((c) => c.sev === 'err').length
  const score = scoreOf(checks)
  const sig = body ? iconSignature(body, profile) : ''
  const fired = firedSig === sig
  const fireOk = !!body && errors === 0 && !busy
  const step = fired ? 3 : errors === 0 ? 2 : 1
  const fixPlan = body ? autofixIcon(body, profile, palette) : { body, fixed: 0 }
  const sev = errors ? 'err' : open.length ? 'warn' : 'ok'

  // 내보내기: 화면 밖 무대에 실제 크기로 그려 두고 한 조각씩 PNG 로
  const capture = async (list: Piece[]) => {
    const root = stageRef.current
    if (!root) throw new Error('내보낼 그림이 아직 없음')
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const out: { piece: Piece; blob: Blob }[] = []
    for (const p of list) {
      const el = root.querySelector<HTMLElement>(`[data-shot="${p.file}"]`)
      if (!el) throw new Error('그림을 찾지 못함')
      out.push({ piece: p, blob: await elementToPng(el, p.ratio ?? 1) })
    }
    return out
  }
  const slug = view ? iconSlug(view.word) : 'brand'
  const wrap = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const exportSvg = () =>
    wrap(async () => {
      const p = view!.pieces.find((x) => x.file === 'logo/mark')!
      download(new Blob([p.svg], { type: 'image/svg+xml' }), `${slug}-mark.svg`)
      flash(`${slug}-mark.svg 저장`)
    })
  const exportPng = () =>
    wrap(async () => {
      const list = view!.pieces.filter((p) => p.file.startsWith('apps/icon-'))
      if (!list.length) return flash('내보낼 크기를 하나 이상 고르기')
      const files = await capture(list)
      if (files.length === 1) {
        const n = `${slug}-icon-${files[0].piece.w}.png`
        download(files[0].blob, n)
        return flash(`${n} 저장 (${files[0].piece.w} x ${files[0].piece.h}px)`)
      }
      const n = `${slug}-icons-${files.length}.zip`
      download(await zipFiles(files.map((f) => ({ name: `${slug}-icon-${f.piece.w}.png`, data: f.blob }))), n)
      flash(`${n} 저장`)
    })
  const kit = async (): Promise<boolean> => {
    let ok = false
    await wrap(async () => {
      const v = view!
      const pngs = await capture(v.pieces.filter((p) => p.png !== false))
      const top = `${slug}-icon-kit/`
      const files: { name: string; data: Blob | string }[] = pngs.map((f) => ({ name: `${top}${f.piece.file}.png`, data: f.blob }))
      for (const p of v.pieces) if (p.vector) files.push({ name: `${top}${p.file}.svg`, data: p.svg })
      files.push({ name: `${top}colors.json`, data: colorsJson(v.c) }, { name: `${top}README.txt`, data: readmeOf(body!, profile, v.c) })
      const n = `${slug}-icon-kit.zip`
      download(await zipFiles(files), n)
      flash(`${n} 저장`)
      ok = true
    })
    return ok
  }
  const fire = async () => {
    if (await kit()) setFiredSig(sig)
  }
  const fix = () => fixPlan.body && commit(() => fixPlan.body as IconBody)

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
          <b>작업을 찾을 수 없음</b>
          <p className="k-note">이 기기에 저장된 작업이 아니거나 삭제된 작업.</p>
        </div>
      </div>
    )
  }
  if (!work || !ready || !body || !view) return <div className="kiln-app k-wk" aria-busy="true" />

  const { c, word, pieces } = view
  const dark = c.ink
  const own = body.accent
  const lh = lockupH(body, c, word, 'color')
  const lhDark = lockupH(body, c, word, 'color', c.paper)
  const lv = lockupV(body, c, word)
  const lb = lockupH(body, c, word, 'black')
  const lw = lockupH(body, c, word, 'white')
  const z = scale
  const LH = 56 * z
  const fitW = (l: { w: number; h: number }, h: number) => Math.round((l.w / l.h) * h)

  const swatches = (
    <>
      <div className="k3-sw" role="group" aria-label="주색">
        <button type="button" className={`is-none ws-follow ${own === '' ? 'is-on' : ''}`} aria-pressed={own === ''} title="프로젝트 기준" aria-label="프로젝트 기준 색" onClick={() => patch({ accent: '' })} style={{ background: accentOf(profile) }} />
        {palette.map((p) => {
          const on = own !== '' && colorEq(own, p)
          return <button key={p} type="button" style={{ background: p }} aria-label={`주색 ${p}`} aria-pressed={on} className={on ? 'is-on' : ''} onClick={() => patch({ accent: p })} />
        })}
      </div>
      <p className="k3-hint">프로젝트 스타일 기준의 색만 고를 수 있음. 첫 칸은 프로필의 강조색.</p>
      <ul className="wi-pair" aria-label="같이 쓰는 색">
        {(
          [
            ['주색', c.primary],
            ['보조색', c.secondary],
            ['글자색', c.ink],
            ['바탕색', c.paper],
          ] as const
        ).map(([l, h]) => (
          <li key={l}>
            <i style={{ background: h }} />
            <span>{l}</span>
            <em className="k-m">{h.toUpperCase()}</em>
          </li>
        ))}
      </ul>
    </>
  )

  const checkPanel = (
    <>
      <CheckList checks={checks} />
      <p className="k-note">색은 기준 안에서만, 로고 글자는 비우지 않기, 작은 크기와 밝은 바탕에서도 마크가 보이게.</p>
    </>
  )

  const toggleSize = (s: number) => patch({ sizes: body.sizes.includes(s) ? body.sizes.filter((x) => x !== s) : [...body.sizes, s].sort((a, b) => a - b) })
  const exportUi = (
    <>
      <div className="k3-seg is-wrap" role="group" aria-label="PNG 크기">
        {ICON_SIZES.map((s) => (
          <button key={s} type="button" aria-pressed={body.sizes.includes(s)} className={body.sizes.includes(s) ? 'is-on' : ''} onClick={() => toggleSize(s)} data-testid={`size-${s}`}>
            {s}
          </button>
        ))}
      </div>
      <p className="k3-hint">16, 32 파비콘 · 180 홈 화면 · 192, 512 웹 앱 · 1024 스토어</p>
      <Button block icon="download" disabled={busy} onClick={() => void exportSvg()} data-testid="export-svg">
        마크 SVG
      </Button>
      <Button block icon="download" disabled={busy || !body.sizes.length} onClick={() => void exportPng()} data-testid="export-png">
        앱 아이콘 PNG <span className="k-m">{body.sizes.length}개</span>
      </Button>
      <Button block icon="layers" disabled={busy} onClick={() => void kit()} data-testid="export-all">
        전부 ZIP 으로 <span className="k-m">{pieces.filter((p) => p.png !== false).length + pieces.filter((p) => p.vector).length}개 파일</span>
      </Button>
    </>
  )

  const props = (
    <div className="k-rbody k3-body">
      <Sec title="마크 바탕">
        <div className="k3-seg" role="group" aria-label="모양">
          {ICON_SHAPES.map((s) => (
            <button key={s} type="button" aria-pressed={body.shape === s} className={body.shape === s ? 'is-on' : ''} onClick={() => patch({ shape: s })}>
              {ICON_SHAPE_LABEL[s]}
            </button>
          ))}
        </div>
        <div className="k3-seg" role="group" aria-label="바탕 색">
          {ICON_BGS.map((b) => (
            <button key={b} type="button" aria-pressed={body.bg === b} className={body.bg === b ? 'is-on' : ''} onClick={() => patch({ bg: b })}>
              {ICON_BG_LABEL[b]}
            </button>
          ))}
        </div>
        <div className="k3-seg" role="group" aria-label="마크 크기">
          {ICON_GLYPHS.map((g) => (
            <button key={g} type="button" aria-pressed={body.glyph === g} className={body.glyph === g ? 'is-on' : ''} onClick={() => patch({ glyph: g })} data-testid={`glyph-${g}`}>
              마크 {g}%
            </button>
          ))}
        </div>
        <p className="k3-hint">직접 그린 도형 마크. 로고 자산이 생기면 왼쪽 마크 목록에 더해짐.</p>
      </Sec>
      <Sec title="로고 글자와 글꼴">
        <label className="ws-field">
          <span>로고 글자</span>
          <input className="k-input" value={body.word} maxLength={ICON_LIMITS.wordChars} placeholder={profile.nameEn.trim() || profile.name.trim() || '프로필 이름'} aria-label="로고 글자" onChange={(e) => patch({ word: e.target.value.replace(/[\u0000-\u001f]/g, ' ') }, 'word')} data-testid="word" />
        </label>
        <p className="k3-hint">{body.word.trim() ? '이 작업만의 글자. 비우면 프로필 이름을 따름' : '프로필 이름을 따르는 중'}</p>
        <div className="k3-seg" role="group" aria-label="글자 굵기">
          {ICON_WEIGHTS.map((w) => (
            <button key={w} type="button" aria-pressed={body.weight === w} className={body.weight === w ? 'is-on' : ''} onClick={() => patch({ weight: w })}>
              {ICON_WEIGHT_LABEL[w]}
            </button>
          ))}
        </div>
        <p className="k3-hint">글꼴은 프리텐다드 하나</p>
        <Link to={`/p/${work.projectId}/style`} className="ws-link">
          프로필 고치기
        </Link>
      </Sec>
      <Sec title="주색">{swatches}</Sec>
      <Sec title="점검" right={open.length > 0 ? <span className="k-chip">{open.length}</span> : undefined}>
        {checkPanel}
      </Sec>
      <Sec title="내보내기">{exportUi}</Sec>
    </div>
  )

  return (
    <div className="kiln-app k-wk k-w3 k-ws k-wi">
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
        <BenchSeg projectId={project?.id} current="icon" />
        <ol className="k-steps" aria-label="단계">
          {STEPS.map((s, i) => (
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
                aria-label="작업 이름"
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
              <button type="button" className="k-name k-namebtn" title="이름 바꾸기" onClick={() => setEditing(true)}>
                {work.name}
              </button>
            )}
            <span>/</span>
            <span>아이콘 묶음</span>
          </div>
        </div>
        <div className="k-right-tools">
          <div className="k-badge">
            <span>
              점수 <b className={`k-m is-${sevOfScore(score)}`}>{score}</b>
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
            <Button variant="fire" className={fired ? 'is-done' : fireOk ? 'is-ready' : ''} icon={fired ? 'check' : fireOk ? 'flame' : 'lock'} disabled={!fireOk || fired} onClick={() => void fire()} data-testid="fire">
              {fired ? '굽기 완료' : '굽기'}
            </Button>
            {tip && !fireOk && !fired && <span className="k-tip">{busy ? '내보내는 중' : `꼭 고칠 것 ${errors}개 남음`}</span>}
          </span>
        </div>
      </header>

      <div className="k-main">
        <aside className="k-left">
          <Panel title="작업" icon="layers" className="k3-assets" count={siblings.length}>
            <div className="ws-new">
              <Button small icon="plus" onClick={async () => navigate(`/w/${(await createWorkIcon(work.projectId)).id}`)} data-testid="wi-new">
                새 아이콘 묶음
              </Button>
            </div>
            <div className="k3-alist">
              {siblings.map((w) => (
                <div key={w.id} className={`k3-as ${w.id === id ? 'is-on' : ''}`}>
                  <button type="button" className="k3-pick" onClick={() => w.id !== id && navigate(`/w/${w.id}`)}>
                    <span className="k3-tl">
                      <Icon name="shapes" />
                    </span>
                    <span className="k3-an">{w.name}</span>
                  </button>
                  {w.id !== id && (
                    <button type="button" className="ws-dup" aria-label={`${w.name} 복제`} title="복제" onClick={async () => (await duplicateWorkIcon(w), setSiblings(await iconWorks(work.projectId)))}>
                      <Icon name="copy" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="마크" icon="shapes" count={MARK_IDS.length}>
            <ul className="wi-marks" aria-label="마크 목록">
              {MARK_IDS.map((m) => (
                <li key={m}>
                  <button type="button" className={body.mark === m ? 'is-on' : ''} aria-pressed={body.mark === m} onClick={() => patch({ mark: m })} data-testid={`mark-${m}`}>
                    <span className="wi-mk">
                      <Glyph mark={m} size={22} color="currentColor" />
                    </span>
                    {MARKS[m].label}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </aside>

        <main className="k-panel k3-center ws-center" aria-label="보드">
          <div className="k3-meta">
            <span>
              <Dot sev={sev} />
              <b>{work.name}</b>
              {score}점
            </span>
            <span className="k3-mut k-m">{word || '로고 글자 없음'}</span>
          </div>
          <div className="ws-scroll">
            <div className="wi-board" data-testid="board">
              <section className="wi-sec" aria-label="마크">
                <h3>마크</h3>
                <div className="wi-hero" style={{ background: c.paper }}>
                  <Art svg={markSvg(body, c, 100)} w={200 * z} h={200 * z} label="마크" />
                </div>
              </section>
              <section className="wi-sec" aria-label="로고 변형">
                <h3>로고 변형</h3>
                <div className="wi-grid">
                  <figure style={{ background: c.paper }}>
                    <Art svg={lh.svg} w={fitW(lh, LH)} h={LH} label="가로형" />
                    <figcaption style={{ color: c.ink }}>가로형</figcaption>
                  </figure>
                  <figure style={{ background: dark }}>
                    <Art svg={lhDark.svg} w={fitW(lhDark, LH)} h={LH} label="가로형 어두운 바탕" />
                    <figcaption style={{ color: c.paper }}>어두운 바탕</figcaption>
                  </figure>
                  <figure style={{ background: c.paper }}>
                    <Art svg={lv.svg} w={fitW(lv, 120 * z)} h={120 * z} label="세로형" />
                    <figcaption style={{ color: c.ink }}>세로형</figcaption>
                  </figure>
                  <figure style={{ background: '#fff' }}>
                    <Art svg={lb.svg} w={fitW(lb, LH)} h={LH} label="단색 검정" />
                    <figcaption style={{ color: '#000' }}>단색 검정</figcaption>
                  </figure>
                  <figure style={{ background: '#17171a' }}>
                    <Art svg={lw.svg} w={fitW(lw, LH)} h={LH} label="단색 흰색" />
                    <figcaption style={{ color: '#fff' }}>단색 흰색</figcaption>
                  </figure>
                  <figure style={{ background: c.paper }}>
                    <Art svg={markSvg(body, c, 100, 'round')} w={64 * z} h={64 * z} label="원형 마크" />
                    <figcaption style={{ color: c.ink }}>원형 마크</figcaption>
                  </figure>
                </div>
              </section>
              <section className="wi-sec" aria-label="작은 크기">
                <h3>
                  작은 크기 <small>마크의 가장 가는 선이 {view.need}px 부터 또렷함</small>
                </h3>
                <div className="wi-smalls">
                  {[c.paper, dark].map((bg, k) => (
                    <div key={bg} className="wi-srow" style={{ background: bg }}>
                      {SMALL_STEPS.map((s) => (
                        <span key={s} className={s < view.need ? 'is-thin' : ''}>
                          <Art svg={appIconSvg(body, c, s)} w={s} h={s} />
                          <em style={{ color: k ? c.paper : c.ink }}>{s}</em>
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </section>
              <section className="wi-sec" aria-label="쓰이는 모습">
                <h3>쓰이는 모습</h3>
                <div className="wi-uses">
                  <figure>
                    <span className="wi-home">
                      <Art svg={markSvg(body, c, 100, 'soft')} w={72} h={72} label="홈 화면 아이콘" />
                    </span>
                    <figcaption>홈 화면</figcaption>
                  </figure>
                  <figure>
                    <span className="wi-tab">
                      <Art svg={appIconSvg(body, c, 16)} w={16} h={16} />
                      <b>{word || '이름'}</b>
                    </span>
                    <figcaption>브라우저 탭</figcaption>
                  </figure>
                  <figure>
                    <span className="wi-prof">
                      <Art svg={markSvg(body, c, 100, 'round')} w={56} h={56} />
                    </span>
                    <figcaption>프로필 사진</figcaption>
                  </figure>
                </div>
              </section>
            </div>
          </div>
          <div className="k3-vtool" role="toolbar" aria-label="보기 도구">
            <button type="button" className="t" aria-label="되돌리기" title="되돌리기 (⌘Z)" disabled={!canUndo} onClick={undo} data-testid="undo">
              <Icon name="undo" />
            </button>
            <button type="button" className="t" aria-label="다시하기" title="다시하기 (⌘⇧Z)" disabled={!canRedo} onClick={redo} data-testid="redo">
              <Icon name="redo" />
            </button>
            <i className="k-psep" />
            {SCALES.map((s) => (
              <button key={s.v} type="button" className={`t ${scale === s.v ? 'is-on' : ''}`} aria-pressed={scale === s.v} onClick={() => setScale(s.v)}>
                {s.label}
              </button>
            ))}
          </div>
          {toast && (
            <div className="k3-toast" role="status">
              {toast}
            </div>
          )}
        </main>

        <Panel
          title="다듬기"
          icon="sliders"
          className="k-right"
          right={
            <div className="k-seg" role="tablist" aria-label="오른쪽 패널">
              {(
                [
                  ['props', '속성', undefined],
                  ['check', '점검', open.length],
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
                    <dt className="k-muted">꼭 고칠 것</dt>
                    <dd className="k-m">{errors}</dd>
                  </div>
                  <div>
                    <dt className="k-muted">살펴볼 것</dt>
                    <dd className="k-m">{open.length - errors}</dd>
                  </div>
                </dl>
              </div>
              {checkPanel}
              <Sec title="내보내기">{exportUi}</Sec>
            </div>
          )}
          <div className="k-rfoot">
            {open.length > 0 ? (
              <>
                <span>
                  <Dot sev={errors ? 'err' : 'warn'} /> 남음 <span className="k-m">{open.length}</span>
                  <span className="k3-mut"> 자동 {fixPlan.fixed}</span>
                </span>
                <Button variant="primary" disabled={!fixPlan.fixed} onClick={fix} data-testid="autofix">
                  안전한 것 고치기 <span className="k-m">{fixPlan.fixed}</span>
                </Button>
              </>
            ) : (
              <span>남은 어긋남 없음</span>
            )}
          </div>
        </Panel>
      </div>
      <StatusBar right={<StatusItem icon="sliders">{style.name}</StatusItem>}>
        <StatusItem icon={saving ? undefined : 'check'}>{saving ? '저장 중' : '이 기기에 저장됨'}</StatusItem>
        <StatusSep />
        <StatusItem icon="shapes">{MARKS[body.mark]?.label ?? '마크'}</StatusItem>
        <StatusSep />
        <StatusItem dot={sev}>{open.length ? `어긋남 ${open.length}` : '점검 끝 · 어긋남 0'}</StatusItem>
      </StatusBar>

      {/* 내보내기 무대: 화면 밖에 실제 크기로 그려 두고 한 조각씩 PNG 로 바꾼다 */}
      <div className="ws-stage wi-stage" ref={stageRef} aria-hidden>
        {pieces
          .filter((p) => p.png !== false)
          .map((p) => (
            <div key={p.file} data-shot={p.file} style={{ width: p.w, height: p.h }} dangerouslySetInnerHTML={{ __html: p.svg }} />
          ))}
      </div>
      
    </div>
  )
}
