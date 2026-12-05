// 스타일 기준 화면(/p/:id/style). 프로젝트 프로필 한 벌을 적는다. 강조색은 굽기 파일의 스타일 기준과 3D 작업대 배경 색에 반영된다.
// 팀 스튜디오의 프로필 화면은 단계형이었으나 킬른 시안 결(어두운 도구형, 왼쪽 메뉴 + 가운데 편집 + 오른쪽 미리보기)에 맞춰 한 화면에 모았다.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '../router'
import { COLOR_PAIRS } from '../profile/pairs'
import { PROFILE_LIMITS as L, profileOf, stripControl, validateProfile, type ProjectProfile, type StoryList } from '../profile/model'
import { getProject, type Project } from '../store/db'
import { saveProfile, stepsOf, styleOf } from '../store/projects'
import { PjRail } from './Pj'
import { Icon } from './icons'
import { Dot, Panel, StatusBar, StatusItem, StatusSep } from './kit'
import './theme.css'
import './kit.css'
import './hm.css'
import './pj.css'
import './sb.css'

const STORY_ROWS: { key: StoryList; label: string; hint: string }[] = [
  { key: 'problem', label: '풀려는 문제', hint: '한 줄에 하나' },
  { key: 'solution', label: '해결 방법', hint: '한 줄에 하나' },
  { key: 'traction', label: '지금까지 한 것', hint: '한 줄에 하나' },
  { key: 'roadmap', label: '앞으로 할 일', hint: '한 줄에 하나' },
  { key: 'market', label: '시장', hint: '한 줄에 하나, 「숫자 · 설명」 꼴' },
  { key: 'businessModel', label: '수익 구조', hint: '「상품 · 가격 · 설명」 꼴' },
  { key: 'competition', label: '경쟁', hint: '첫 줄은 머리, 칸은 | 로 나눔' },
  { key: 'ask', label: '요청', hint: '한 줄에 하나' },
]

type Save = 'idle' | 'dirty' | 'saving' | 'saved' | 'error'

/** 미리보기 문서: 지금 스타일 기준을 그대로 얹은 작은 화면 한 장 */
const sampleDoc = (css: string, p: ProjectProfile) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${css}
body{margin:0;padding:18px;background:var(--surface-canvas);color:var(--text-default);font-family:var(--font-body);font-size:13px;line-height:1.5}
.c{background:var(--surface-raised);border-radius:var(--radius-3);padding:16px;box-shadow:var(--elev-card);display:grid;gap:10px}
h1{margin:0;font-size:17px}p{margin:0;color:var(--text-muted)}
.r{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.b{border:0;border-radius:var(--radius-2);padding:8px 14px;background:var(--button-bg);color:var(--button-fg);font:inherit;font-weight:600}
.w{border:0;border-radius:var(--radius-2);padding:8px 14px;background:var(--button-weak-bg);color:var(--button-weak-fg);font:inherit;font-weight:600}
.g{border-radius:999px;padding:2px 9px;background:var(--badge-bg);color:var(--badge-fg);font-size:11px;font-weight:600}
a{color:var(--accent-text)}
</style></head><body><div class="c"><span class="g">${esc(p.industry || '업종')}</span><h1>${esc(p.name || '브랜드 이름')}</h1><p>${esc(p.tagline || '한 줄 소개가 이 자리에 들어감')}</p><div class="r"><button class="b">주 버튼</button><button class="w">보조 버튼</button><a href="#">링크</a></div></div></body></html>`
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export function Sb({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null)
  const [missing, setMissing] = useState(false)
  const [p, setP] = useState<ProjectProfile | null>(null)
  const [save, setSave] = useState<Save>('idle')
  const [error, setError] = useState('')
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
      setError(e instanceof Error ? e.message : '저장하지 못함.')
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

  if (missing) {
    return (
      <div className="kiln-app k-hm">
        <div className="k-pj-missing">
          <b>프로젝트를 찾을 수 없음</b>
          <p>이 기기에 저장된 프로젝트가 아니거나 삭제된 프로젝트.</p>
          <Link to="/" className="k-btn">
            모든 프로젝트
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
  const saveText = { idle: '저장됨', dirty: '고치는 중', saving: '저장 중', saved: '저장됨', error: '저장 못 함' }[save]

  return (
    <div className="kiln-app k-hm">
      <div className="k-hm-body">
        <PjRail p={project} active="style" />

        <main className="k-panel k-hm-center">
          <div className="k-hm-head">
            <h1>
              스타일 기준<span>{project.name}</span>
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
            <p className="k-note k-sb-lead">이 프로젝트의 모든 작업대가 같은 기준을 씀. 강조색을 바꾸면 굽기 파일의 스타일 기준과 3D 작업대의 배경 색에 바로 반영.</p>

            <div className="k-sec k-hm-sec">
              <Icon name="folder" size="s" />
              기본
            </div>
            <div className="k-sb-grid">
              {text('이름', p.name, (v) => edit((x) => ({ ...x, name: v })), L.nameChars, '예: 달빛 베이커리')}
              {text('업종', p.industry, (v) => edit((x) => ({ ...x, industry: v })), L.industryChars, '예: 카페, 학원, 디자인 스튜디오')}
            </div>
            <div className="k-sb-grid">
              {text('영문 이름', p.nameEn, (v) => edit((x) => ({ ...x, nameEn: v })), L.nameEnChars, '예: Moonlight Bakery')}
              {text('웹 주소', p.web, (v) => edit((x) => ({ ...x, web: v })), L.webChars, '예: moonlight.example')}
            </div>
            {text('한 줄 소개', p.tagline, (v) => edit((x) => ({ ...x, tagline: v })), L.taglineChars)}
            {text('대표 메일', p.email, (v) => edit((x) => ({ ...x, email: v })), L.emailChars)}

            <div className="k-sec k-hm-sec">
              <Icon name="home" size="s" />
              장소
            </div>
            {text('주소', p.place.address, (v) => edit((x) => ({ ...x, place: { ...x.place, address: v } })), L.addressChars)}
            <div className="k-sb-grid">
              {text('영업시간', p.place.hours, (v) => edit((x) => ({ ...x, place: { ...x.place, hours: v } })), L.hoursChars)}
              {text('전화', p.place.phone, (v) => edit((x) => ({ ...x, place: { ...x.place, phone: v } })), L.phoneChars)}
            </div>

            <div className="k-sec k-hm-sec">
              <Icon name="layers" size="s" />
              메뉴·서비스
            </div>
            <div className="k-sb-rows">
              {p.offers.map((o, i) => (
                <div key={i} className="k-sb-row">
                  <input className="k-input" aria-label={`메뉴 ${i + 1} 이름`} placeholder="이름" maxLength={L.offerNameChars} value={o.name} onChange={(e) => edit((x) => ({ ...x, offers: x.offers.map((y, j) => (j === i ? { ...y, name: stripControl(e.target.value) } : y)) }))} />
                  <input className="k-input is-sm" aria-label={`메뉴 ${i + 1} 가격`} placeholder="가격" maxLength={L.offerPriceChars} value={o.price} onChange={(e) => edit((x) => ({ ...x, offers: x.offers.map((y, j) => (j === i ? { ...y, price: stripControl(e.target.value) } : y)) }))} />
                  <input className="k-input" aria-label={`메뉴 ${i + 1} 설명`} placeholder="설명" maxLength={L.offerDescChars} value={o.desc} onChange={(e) => edit((x) => ({ ...x, offers: x.offers.map((y, j) => (j === i ? { ...y, desc: stripControl(e.target.value) } : y)) }))} />
                  <button type="button" className="k-sb-x" aria-label={`메뉴 ${i + 1} 지우기`} onClick={() => edit((x) => ({ ...x, offers: x.offers.filter((_, j) => j !== i) }))}>
                    <Icon name="close" size="s" />
                  </button>
                </div>
              ))}
              <button type="button" className="k-btn is-sm" disabled={p.offers.length >= L.offers} onClick={() => edit((x) => ({ ...x, offers: [...x.offers, { name: '', price: '', desc: '' }] }))}>
                <Icon name="plus" size="s" />
                메뉴 더하기
              </button>
            </div>

            <div className="k-sec k-hm-sec">
              <Icon name="key" size="s" />
              사람
            </div>
            <div className="k-sb-rows">
              {p.members.map((m, i) => (
                <div key={i} className="k-sb-row is-member">
                  <input className="k-input" aria-label={`사람 ${i + 1} 이름`} placeholder="이름" maxLength={L.memberNameChars} value={m.name} onChange={(e) => edit((x) => ({ ...x, members: x.members.map((y, j) => (j === i ? { ...y, name: stripControl(e.target.value) } : y)) }))} />
                  <input className="k-input" aria-label={`사람 ${i + 1} 직함`} placeholder="직함" maxLength={L.memberRoleChars} value={m.role} onChange={(e) => edit((x) => ({ ...x, members: x.members.map((y, j) => (j === i ? { ...y, role: stripControl(e.target.value) } : y)) }))} />
                  <input className="k-input" aria-label={`사람 ${i + 1} 전화`} placeholder="전화" maxLength={L.phoneChars} value={m.phone} onChange={(e) => edit((x) => ({ ...x, members: x.members.map((y, j) => (j === i ? { ...y, phone: stripControl(e.target.value) } : y)) }))} />
                  <input className="k-input" aria-label={`사람 ${i + 1} 메일`} placeholder="메일" maxLength={L.emailChars} value={m.email} onChange={(e) => edit((x) => ({ ...x, members: x.members.map((y, j) => (j === i ? { ...y, email: stripControl(e.target.value) } : y)) }))} />
                  <label className="k-sb-chk">
                    <input type="checkbox" checked={m.showOnCard} onChange={(e) => edit((x) => ({ ...x, members: x.members.map((y, j) => (j === i ? { ...y, showOnCard: e.target.checked } : y)) }))} />
                    명함에 보이기
                  </label>
                  <button type="button" className="k-sb-x" aria-label={`사람 ${i + 1} 지우기`} onClick={() => edit((x) => ({ ...x, members: x.members.filter((_, j) => j !== i) }))}>
                    <Icon name="close" size="s" />
                  </button>
                </div>
              ))}
              <button type="button" className="k-btn is-sm" disabled={p.members.length >= L.members} onClick={() => edit((x) => ({ ...x, members: [...x.members, { name: '', role: '', phone: '', email: '', showOnCard: true }] }))}>
                <Icon name="plus" size="s" />
                사람 더하기
              </button>
            </div>

            <div className="k-sec k-hm-sec">
              <Icon name="spark" size="s" />
              강조색
            </div>
            <div className="k-sb-pairs" role="radiogroup" aria-label="강조색">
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
              이야기
            </div>
            {text('한 줄 이야기', p.story.oneLiner, (v) => edit((x) => ({ ...x, story: { ...x.story, oneLiner: v } })), L.oneLinerChars)}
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
          </div>
        </main>

        <aside className="k-hm-right" aria-label="미리보기">
          <div className="k-hm-rh">
            미리보기
            <span className="k-pj-rhs">{style.name}</span>
          </div>
          <Panel title="지금 기준으로 그린 화면" icon="eye" className="k-hm-card2">
            <iframe className="k-sb-frame" title="스타일 기준 미리보기" sandbox="" srcDoc={sampleDoc(style.tokensCss, p)} />
          </Panel>
          <Panel title="색, 글자, 간격" icon="sliders" className="k-hm-card2">
            <div className="k-pj-sw2" aria-label="색">
              {style.colors.map((c) => (
                <i key={c} style={{ background: c }} title={c} />
              ))}
            </div>
            <div className="k-pj-sub">
              <span className="k-pj-chip">
                색 <b className="k-m">{style.colors.length}</b>
              </span>
              <span className="k-pj-chip">
                글자 단계 <b className="k-m">{steps.type}</b>
              </span>
              <span className="k-pj-chip">
                간격 <b className="k-m">{steps.space}</b>단계
              </span>
            </div>
          </Panel>
        </aside>
      </div>
      <StatusBar>
        <StatusItem icon="check">이 기기에 저장됨</StatusItem>
        <StatusSep />
        <StatusItem icon="folder">{project.name}</StatusItem>
      </StatusBar>
    </div>
  )
}

/** 줄바꿈으로 나눈 칸. 끝의 빈 줄은 적는 중일 수 있어 남기고, 저장 때 검사가 길이만 본다 */
const stripControlLines = (v: string) => v.split('\n').map((l) => stripControl(l))
