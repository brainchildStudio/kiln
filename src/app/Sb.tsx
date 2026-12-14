// 스타일 기준 화면(/p/:id/style). 프로젝트 프로필 한 벌을 적는다. 강조색은 굽기 파일의 스타일 기준에 반영된다.
// 이전 사이드 프로젝트 스튜디오의 프로필 화면은 단계형이었으나 킬른 시안 결(어두운 도구형, 왼쪽 메뉴 + 가운데 편집 + 오른쪽 미리보기)에 맞춰 한 화면에 모았다.
import { useEffect, useMemo, useRef, useState } from 'react'
import { getLang, t } from '../i18n'
import { Link, useLeaveGuard } from '../router'
import { COLOR_PAIRS } from '../profile/pairs'
import { PROFILE_LIMITS as L, profileOf, stripControl, validateProfile, type ProjectProfile, type StoryList } from '../profile/model'
import { getProject, type Project } from '../store/db'
import { fixedCount, sameDials, tokensCssOf, type StyleDials } from '../profile/style'
import { saveDials, saveProfile, stepsOf, styleOf } from '../store/projects'
import { restyleProject } from './restyle'
import { StyleTab } from './Sy'
import { PjRail } from './Pj'
import { Icon } from './icons'
import { SAMPLE_SANDBOX } from './sandbox'
import { Dot, Panel, StatusBar, StatusItem, StatusSep } from './kit'
import './theme.css'
import './kit.css'
import './hm.css'
import './pj.css'
import './sb.css'

const STORY_ROWS: { key: StoryList; label: string; hint: string }[] = [
  { key: 'problem', get label() { return t('sb.problem') }, get hint() { return t('sb.perLine') } },
  { key: 'solution', get label() { return t('sb.solution') }, get hint() { return t('sb.perLine') } },
  { key: 'traction', get label() { return t('sb.traction') }, get hint() { return t('sb.perLine') } },
  { key: 'roadmap', get label() { return t('sb.roadmap') }, get hint() { return t('sb.perLine') } },
  { key: 'market', get label() { return t('sb.market') }, get hint() { return t('sb.marketHint') } },
  { key: 'businessModel', get label() { return t('sb.model') }, get hint() { return t('sb.modelHint') } },
  { key: 'competition', get label() { return t('sb.competition') }, get hint() { return t('sb.competitionHint') } },
  { key: 'ask', get label() { return t('sb.ask') }, get hint() { return t('sb.perLine') } },
]

type Save = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

/** 미리보기 문서: 지금 스타일 기준을 그대로 얹은 작은 화면 한 장 */
const sampleDoc = (css: string, p: ProjectProfile) => `<!doctype html><html lang="${getLang()}"><head><meta charset="utf-8"><style>${css}
body{margin:0;padding:18px;background:var(--surface-canvas);color:var(--text-default);font-family:var(--font-body);font-size:13px;line-height:1.5}
.c{background:var(--surface-raised);border-radius:var(--radius-3);padding:16px;box-shadow:var(--elev-card);display:grid;gap:10px}
h1{margin:0;font-size:17px}p{margin:0;color:var(--text-muted)}
.r{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.b{border:0;border-radius:var(--radius-2);padding:8px 14px;background:var(--button-bg);color:var(--button-fg);font:inherit;font-weight:600}
.w{border:0;border-radius:var(--radius-2);padding:8px 14px;background:var(--button-weak-bg);color:var(--button-weak-fg);font:inherit;font-weight:600}
.g{border-radius:999px;padding:2px 9px;background:var(--badge-bg);color:var(--badge-fg);font-size:11px;font-weight:600}
a{color:var(--accent-text)}
</style></head><body><div class="c"><span class="g">${esc(p.industry || t('sb.sampleIndustry'))}</span><h1>${esc(p.name || t('sb.sampleName'))}</h1><p>${esc(p.tagline || t('sb.sampleTagline'))}</p><div class="r"><button class="b">${t('sb.samplePrimary')}</button><button class="w">${t('sb.sampleSecondary')}</button><a href="#">${t('sb.sampleLink')}</a></div></div></body></html>`
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export function Sb({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null)
  const [missing, setMissing] = useState(false)
  const [p, setP] = useState<ProjectProfile | null>(null)
  const [save, setSave] = useState<Save>('idle')
  const [error, setError] = useState('')
  const [draftDials, setDraftDials] = useState<StyleDials | null>(null)
  const [dialSaving, setDialSaving] = useState(false)
  const latest = useRef<{ project: Project | null; p: ProjectProfile | null; dirty: boolean }>({ project: null, p: null, dirty: false })

  useEffect(() => {
    getProject(id).then((x) => {
      if (!x) return setMissing(true)
      setProject(x)
      setP(profileOf(x))
    })
  }, [id])
  useEffect(() => {
    latest.current.project = project
    latest.current.p = p
  })

  const flush = async () => {
    const { project: proj, p: prof, dirty } = latest.current
    if (!proj || !prof || !dirty) return
    const bad = validateProfile(prof)
    if (bad) {
      setSave('error')
      setError(bad)
      return
    }
    setSave('saving')
    try {
      const next = await saveProfile(proj, prof)
      latest.current.dirty = latest.current.p !== prof
      setProject(next)
      setSave(latest.current.dirty ? 'dirty' : 'saved')
      setError('')
    } catch (e) {
      setSave('error')
      setError(e instanceof Error ? e.message : t('sb.saveFail'))
    }
  }
  const flushRef = useRef(flush)
  flushRef.current = flush
  const edit = (fn: (x: ProjectProfile) => ProjectProfile) => {
    setP((x) => (x ? fn(x) : x))
    latest.current.dirty = true
    setSave('dirty')
  }
  // 적는 대로 저장(입력이 멈추고 0.7초 뒤). 화면을 떠날 때도 남은 것을 저장
  useEffect(() => {
    if (save !== 'dirty') return
    const t = setTimeout(() => void flushRef.current(), 700)
    return () => clearTimeout(t)
  }, [p, save])
  useEffect(() => () => void flushRef.current(), [])

  const style = useMemo(() => styleOf(project && p ? { ...project, profile: p } : undefined), [project, p])
  const steps = useMemo(() => stepsOf(style.tokensCss), [style])
  const accent = p ? p.accent : ''
  const dials = draftDials ?? style.dials
  const edited = !sameDials(dials, style.dials)
  useLeaveGuard(edited, t('sy.leaveUnsaved'))
  const previewCss = edited ? tokensCssOf(dials, accent) : style.tokensCss
  const saveStyleDials = async () => {
    if (!project || !draftDials) return
    setDialSaving(true)
    try {
      const next = await saveDials(project, draftDials)
      await restyleProject(next)
      setProject(next)
      setDraftDials(null)
    } catch (e) {
      setSave('error')
      setError(e instanceof Error ? e.message : t('sb.saveFail'))
    } finally {
      setDialSaving(false)
    }
  }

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
  if (!project || !p) return <div className="kiln-app k-hm" aria-busy="true" />

  const text = (label: string, value: string, set: (v: string) => void, max: number, hint?: string) => (
    <label className="k-sb-f">
      <span>{label}</span>
      <input className="k-input" maxLength={max} placeholder={hint} value={value} onChange={(e) => set(stripControl(e.target.value))} />
    </label>
  )
  const saveText = { idle: t('sb.saved'), dirty: t('sb.dirty'), saving: t('sb.saving'), saved: t('sb.saved'), error: t('sb.error') }[save]

  return (
    <div className="kiln-app k-hm">
      <div className="k-hm-body">
        <PjRail p={project} active="style" />

        <main className="k-panel k-hm-center">
          <div className="k-hm-head">
            <h1>
              {t('pj.style')}<span>{project.name}</span>
            </h1>
            <span className={`k-sb-save is-${save}`} role="status">
              <Dot sev={save === 'error' ? 'err' : save === 'saved' || save === 'idle' ? 'ok' : undefined} ring={save === 'saving' || save === 'dirty'} />
              {saveText}
            </span>
          </div>
          <div className="k-sb-body">
            {error && (
              <p className="k-sb-err" role="alert">
                <Icon name="alert" size="s" />
                {error}
              </p>
            )}
            <p className="k-note k-sb-lead">{t('sb.dialLead')}</p>
            <div className="k-sb-dials">
              <StyleTab dials={dials} onChange={setDraftDials} accent={accent} edited={edited} saving={dialSaving} onReset={() => setDraftDials(null)} onSave={saveStyleDials} fixed={fixedCount(dials, accent)} />
            </div>
            <details className="k-sb-biz">
              <summary>{t('sb.bizTitle')}</summary>
            <p className="k-note k-sb-lead">{t('sb.lead')}</p>

            <div className="k-sec k-hm-sec">
              <Icon name="folder" size="s" />
              {t('sb.basic')}
            </div>
            <div className="k-sb-grid">
              {text(t('c.name'), p.name, (v) => edit((x) => ({ ...x, name: v })), L.nameChars, t('sb.nameEx'))}
              {text(t('sb.industry'), p.industry, (v) => edit((x) => ({ ...x, industry: v })), L.industryChars, t('sb.industryEx'))}
            </div>
            <div className="k-sb-grid">
              {text(t('sb.nameEn'), p.nameEn, (v) => edit((x) => ({ ...x, nameEn: v })), L.nameEnChars, t('sb.nameEnEx'))}
              {text(t('sb.web'), p.web, (v) => edit((x) => ({ ...x, web: v })), L.webChars, t('sb.webEx'))}
            </div>
            {text(t('sb.tagline'), p.tagline, (v) => edit((x) => ({ ...x, tagline: v })), L.taglineChars)}
            {text(t('sb.email'), p.email, (v) => edit((x) => ({ ...x, email: v })), L.emailChars)}

            <div className="k-sec k-hm-sec">
              <Icon name="home" size="s" />
              {t('sb.place')}
            </div>
            {text(t('sb.address'), p.place.address, (v) => edit((x) => ({ ...x, place: { ...x.place, address: v } })), L.addressChars)}
            <div className="k-sb-grid">
              {text(t('sb.hours'), p.place.hours, (v) => edit((x) => ({ ...x, place: { ...x.place, hours: v } })), L.hoursChars)}
              {text(t('sb.phone'), p.place.phone, (v) => edit((x) => ({ ...x, place: { ...x.place, phone: v } })), L.phoneChars)}
            </div>

            <div className="k-sec k-hm-sec">
              <Icon name="layers" size="s" />
              {t('sb.offers')}
            </div>
            <div className="k-sb-rows">
              {p.offers.map((o, i) => (
                <div key={i} className="k-sb-row">
                  <input className="k-input" aria-label={t('sb.offerN', { n: i + 1, f: t('c.name') })} placeholder={t('c.name')} maxLength={L.offerNameChars} value={o.name} onChange={(e) => edit((x) => ({ ...x, offers: x.offers.map((y, j) => (j === i ? { ...y, name: stripControl(e.target.value) } : y)) }))} />
                  <input className="k-input is-sm" aria-label={t('sb.offerN', { n: i + 1, f: t('sb.price') })} placeholder={t('sb.price')} maxLength={L.offerPriceChars} value={o.price} onChange={(e) => edit((x) => ({ ...x, offers: x.offers.map((y, j) => (j === i ? { ...y, price: stripControl(e.target.value) } : y)) }))} />
                  <input className="k-input" aria-label={t('sb.offerN', { n: i + 1, f: t('sb.desc') })} placeholder={t('sb.desc')} maxLength={L.offerDescChars} value={o.desc} onChange={(e) => edit((x) => ({ ...x, offers: x.offers.map((y, j) => (j === i ? { ...y, desc: stripControl(e.target.value) } : y)) }))} />
                  <button type="button" className="k-sb-x" aria-label={t('sb.offerDel', { n: i + 1 })} onClick={() => edit((x) => ({ ...x, offers: x.offers.filter((_, j) => j !== i) }))}>
                    <Icon name="close" size="s" />
                  </button>
                </div>
              ))}
              <button type="button" className="k-btn is-sm" disabled={p.offers.length >= L.offers} onClick={() => edit((x) => ({ ...x, offers: [...x.offers, { name: '', price: '', desc: '' }] }))}>
                <Icon name="plus" size="s" />
                {t('sb.addOffer')}
              </button>
            </div>

            <div className="k-sec k-hm-sec">
              <Icon name="key" size="s" />
              {t('sb.people')}
            </div>
            <div className="k-sb-rows">
              {p.members.map((m, i) => (
                <div key={i} className="k-sb-row is-member">
                  <input className="k-input" aria-label={t('sb.personN', { n: i + 1, f: t('c.name') })} placeholder={t('c.name')} maxLength={L.memberNameChars} value={m.name} onChange={(e) => edit((x) => ({ ...x, members: x.members.map((y, j) => (j === i ? { ...y, name: stripControl(e.target.value) } : y)) }))} />
                  <input className="k-input" aria-label={t('sb.personN', { n: i + 1, f: t('sb.role') })} placeholder={t('sb.role')} maxLength={L.memberRoleChars} value={m.role} onChange={(e) => edit((x) => ({ ...x, members: x.members.map((y, j) => (j === i ? { ...y, role: stripControl(e.target.value) } : y)) }))} />
                  <input className="k-input" aria-label={t('sb.personN', { n: i + 1, f: t('sb.phone') })} placeholder={t('sb.phone')} maxLength={L.phoneChars} value={m.phone} onChange={(e) => edit((x) => ({ ...x, members: x.members.map((y, j) => (j === i ? { ...y, phone: stripControl(e.target.value) } : y)) }))} />
                  <input className="k-input" aria-label={t('sb.personN', { n: i + 1, f: t('sb.mail') })} placeholder={t('sb.mail')} maxLength={L.emailChars} value={m.email} onChange={(e) => edit((x) => ({ ...x, members: x.members.map((y, j) => (j === i ? { ...y, email: stripControl(e.target.value) } : y)) }))} />
                  <label className="k-sb-chk">
                    <input type="checkbox" checked={m.showOnCard} onChange={(e) => edit((x) => ({ ...x, members: x.members.map((y, j) => (j === i ? { ...y, showOnCard: e.target.checked } : y)) }))} />
                    {t('sb.onCard')}
                  </label>
                  <button type="button" className="k-sb-x" aria-label={t('sb.personDel', { n: i + 1 })} onClick={() => edit((x) => ({ ...x, members: x.members.filter((_, j) => j !== i) }))}>
                    <Icon name="close" size="s" />
                  </button>
                </div>
              ))}
              <button type="button" className="k-btn is-sm" disabled={p.members.length >= L.members} onClick={() => edit((x) => ({ ...x, members: [...x.members, { name: '', role: '', phone: '', email: '', showOnCard: true }] }))}>
                <Icon name="plus" size="s" />
                {t('sb.addPerson')}
              </button>
            </div>

            <div className="k-sec k-hm-sec">
              <Icon name="spark" size="s" />
              {t('sb.accent')}
            </div>
            <div className="k-sb-pairs" role="radiogroup" aria-label={t('sb.accent')}>
              {COLOR_PAIRS.map((c) => {
                const on = p.accent.toLowerCase() === c.accent
                return (
                  <button key={c.id} type="button" role="radio" aria-checked={on} className={`k-sb-pair${on ? ' is-on' : ''}`} onClick={() => edit((x) => ({ ...x, accent: c.accent }))}>
                    <i style={c.accent ? { background: c.accent } : undefined} className={c.accent ? '' : 'is-default'} />
                    {c.label}
                  </button>
                )
              })}
            </div>

            <div className="k-sec k-hm-sec">
              <Icon name="layout" size="s" />
              {t('sb.story')}
            </div>
            {text(t('sb.oneLiner'), p.story.oneLiner, (v) => edit((x) => ({ ...x, story: { ...x.story, oneLiner: v } })), L.oneLinerChars)}
            <div className="k-sb-grid">
              {STORY_ROWS.map((r) => (
                <label key={r.key} className="k-sb-f">
                  <span>
                    {r.label}
                    <small>{r.hint}</small>
                  </span>
                  <textarea
                    className="k-input"
                    rows={3}
                    aria-label={r.label}
                    value={p.story[r.key].join('\n')}
                    onChange={(e) => {
                      const lines = stripControlLines(e.target.value)
                      edit((x) => ({ ...x, story: { ...x.story, [r.key]: lines } }))
                    }}
                  />
                </label>
              ))}
            </div>
            </details>
          </div>
        </main>

        <aside className="k-hm-right" aria-label={t('sb.preview')}>
          <div className="k-hm-rh">
            {t('sb.preview')}
            <span className="k-pj-rhs">{style.name}</span>
          </div>
          <Panel title={t('sb.drawn')} icon="eye" className="k-hm-card2">
            <iframe className="k-sb-frame" title={t('sb.previewTitle')} sandbox={SAMPLE_SANDBOX} srcDoc={sampleDoc(previewCss, p)} />
          </Panel>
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
        </aside>
      </div>
      <StatusBar>
        <StatusItem icon="check">{t('hm.saved')}</StatusItem>
        <StatusSep />
        <StatusItem icon="folder">{project.name}</StatusItem>
      </StatusBar>
    </div>
  )
}

/** 줄바꿈으로 나눈 칸. 끝의 빈 줄은 적는 중일 수 있어 남기고, 저장 때 검사가 길이만 본다 */
const stripControlLines = (v: string) => v.split('\n').map((l) => stripControl(l))
