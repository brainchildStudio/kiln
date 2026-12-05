import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, navigate } from '../router'
import { getKeys, listProjects, listVersions, listWorks, newId, removeProject, save, type Project, type Provider, type Version, type Work } from '../store/db'
import { createProject, renameProject, styleOf } from '../store/projects'
import { BENCHES } from './benches'
import { createExampleWork } from './example'
import { Icon } from './icons'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, sevOfScore } from './kit'
import { Thumb } from './Thumb'
import { ago } from './time'
import './theme.css'
import './kit.css'
import './hm.css'
import './pj.css'

export interface Row {
  project: Project
  works: Work[]
  vs: Map<string, Version[]>
  /** 프로젝트 안에서 마지막으로 손댄 때 */
  last: number
}
type Tab = 'all' | 'baked'

const bytes = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
export const firedOf = (vs: Version[] | undefined) => (vs ?? []).filter((v) => v.source === 'fired')
export const curOf = (w: Work, vs: Map<string, Version[]>) => vs.get(w.id)?.find((v) => v.id === w.currentId)

/** 프로젝트 안에서 가장 최근에 구운 판 */
export function lastBaked(row: Row): { work: Work; version: Version } | null {
  let best: { work: Work; version: Version } | null = null
  for (const w of row.works) for (const v of firedOf(row.vs.get(w.id))) if (!best || v.createdAt > best.version.createdAt) best = { work: w, version: v }
  return best
}

/** 프로젝트 복제 없이, 작업 하나를 판 통째로 복제한다 */
export async function duplicateWork(work: Work) {
  const vs = await listVersions(work.id)
  const id = newId()
  const map = new Map(vs.map((v) => [v.id, newId()]))
  const copies = vs.map((v) => ({ ...v, id: map.get(v.id)!, workId: id, parentId: v.parentId ? map.get(v.parentId)! : null }))
  const now = Date.now()
  await save({ ...work, id, name: `${work.name} (복제)`, currentId: map.get(work.currentId)!, createdAt: now, updatedAt: now }, copies)
}

export async function loadRows(): Promise<Row[]> {
  const [projects, works] = await Promise.all([listProjects(), listWorks()])
  const all = await Promise.all(works.map((w) => listVersions(w.id)))
  const vs = new Map(works.map((w, i) => [w.id, all[i]]))
  return projects
    .map((project) => {
      const mine = works.filter((w) => w.projectId === project.id)
      return { project, works: mine, vs, last: Math.max(project.updatedAt, ...mine.map((w) => w.updatedAt)) }
    })
    .sort((a, b) => b.last - a.last)
}

const START = [
  { key: 'figma', label: 'Figma 에서 스타일 가져오기', hint: '색, 글자, 간격', icon: 'link', ready: false },
  { key: 'image', label: '이미지 한 장에서 뽑기', hint: '색, 분위기', icon: 'eye', ready: false },
  { key: 'default', label: '기본 스타일로 시작', hint: '바로 시작', icon: 'sliders', ready: true },
] as const

function NewProjectSheet({ busy, onClose, onCreate }: { busy: boolean; onClose: () => void; onCreate: (name: string) => void }) {
  const [name, setName] = useState('')
  return (
    <div className="k-scrim">
      <form
        className="k-modal"
        role="dialog"
        aria-modal="true"
        aria-label="새 프로젝트"
        onSubmit={(e) => {
          e.preventDefault()
          onCreate(name)
        }}
      >
        <h2>새 프로젝트</h2>
        <label className="k-label">
          <span>이름</span>
          <input className="k-input" aria-label="프로젝트 이름" value={name} placeholder="예: 새온 송금" autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="k-label">
          <span>스타일 기준을 가져오는 길</span>
          <ul className="k-pj-starts" aria-label="시작 방법">
            {START.map((s) => (
              <li key={s.key}>
                <button type="button" className={s.ready ? 'is-on' : 'is-soon'} disabled={!s.ready} aria-pressed={s.ready}>
                  <Icon name={s.icon} />
                  {s.label}
                  {s.ready ? <small>{s.hint}</small> : <i>준비 중</i>}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="k-modal-actions">
          <Button onClick={onClose}>취소</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            만들기
          </Button>
        </div>
      </form>
    </div>
  )
}

export function Hm() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [sheet, setSheet] = useState(false)
  const [menu, setMenu] = useState<string | null>(null)
  const [del, setDel] = useState<Project | null>(null)
  const [ren, setRen] = useState<Project | null>(null)
  const [busy, setBusy] = useState(false)
  const [full, setFull] = useState(false)
  const [tab, setTab] = useState<Tab>('all')
  const [q, setQ] = useState('')
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  const [keys, setKeys] = useState<Partial<Record<Provider, string>>>({})
  const search = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setRows(await loadRows())
    getKeys().then(setKeys).catch(() => {})
    navigator.storage?.estimate?.().then((e) => e.usage !== undefined && e.quota !== undefined && setUsage({ used: e.usage, quota: e.quota })).catch(() => {})
  }, [])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (!menu) return
    const off = () => setMenu(null)
    window.addEventListener('click', off)
    return () => window.removeEventListener('click', off)
  }, [menu])
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.key === '/' && !/INPUT|TEXTAREA/.test(t.tagName)) {
        e.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      if ((e as DOMException)?.name === 'QuotaExceededError') setFull(true)
      else throw e
    } finally {
      setBusy(false)
    }
  }
  const make = (name: string) =>
    guard(async () => {
      const p = await createProject(name)
      navigate(`/p/${p.id}`)
    })
  const startExample = () =>
    guard(async () => {
      const p = await createProject('예시 프로젝트')
      const w = await createExampleWork(p.id)
      navigate(`/w/${w.id}`)
    })

  const list = rows ?? []
  const first = rows !== null && list.length === 0
  const needle = q.trim().toLowerCase()
  const shown = list.filter((r) => (tab === 'all' || lastBaked(r)) && (!needle || r.project.name.toLowerCase().includes(needle)))
  const bakedCount = list.filter((r) => lastBaked(r)).length

  const sum = useMemo(() => {
    let works = 0
    let fired = 0
    let code = 0
    const recent: { v: Version; w: Work; p: Project }[] = []
    const going: { w: Work; p: Project; v: Version }[] = []
    for (const r of list) {
      works += r.works.length
      for (const w of r.works) {
        const vs = r.vs.get(w.id) ?? []
        for (const v of vs) {
          code += v.code.length
          if (v.source === 'fired') {
            fired++
            recent.push({ v, w, p: r.project })
          }
        }
        const cur = vs.find((v) => v.id === w.currentId)
        if (cur && cur.source !== 'fired') going.push({ w, p: r.project, v: cur })
      }
    }
    recent.sort((a, b) => b.v.createdAt - a.v.createdAt)
    going.sort((a, b) => b.w.updatedAt - a.w.updatedAt)
    return { works, fired, code, recent: recent.slice(0, 5), going: going.slice(0, 3) }
  }, [list])
  const other = usage ? Math.max(0, usage.used - sum.code) : 0
  const room = usage ? usage.quota - usage.used : 0

  const newCard = (
    <li className="k-pj-card is-new" aria-label="새 프로젝트 시작">
      <h3>
        <Icon name="plus" />
        새 프로젝트
      </h3>
      <p>프로젝트 하나가 스타일 기준 한 벌(색, 글자, 간격)을 가짐. 모든 작업대가 같은 기준을 씀.</p>
      <ul className="k-pj-starts" aria-label="시작 방법">
        {START.map((s) => (
          <li key={s.key}>
            <button type="button" className={s.ready ? '' : 'is-soon'} disabled={!s.ready || full} onClick={() => setSheet(true)}>
              <Icon name={s.icon} />
              {s.label}
              {s.ready ? <small>{s.hint}</small> : <i>준비 중</i>}
            </button>
          </li>
        ))}
      </ul>
      <Button small icon="flame" className="k-pj-ex" disabled={busy || full} onClick={startExample}>
        예시 시안으로 해 보기
      </Button>
    </li>
  )

  const card = (r: Row) => {
    const { project: p } = r
    const screens = r.works.filter((w) => w.bench === 'screen')
    const baked = lastBaked(r)
    const colors = styleOf(p).colors.slice(0, 5)
    const bakedCnt = r.works.filter((w) => firedOf(r.vs.get(w.id)).length > 0).length
    const slots = [0, 1, 2].map((i) => screens[i])
    return (
      <li key={p.id} className={`k-pj-card${menu === p.id ? ' is-menu' : ''}`}>
        <Link to={`/p/${p.id}`} className="k-pj-open" aria-label={`${p.name} 프로젝트 열기`}>
          <div className="k-pj-strip">
            {slots.map((w, i) => {
              const cur = w && curOf(w, r.vs)
              return (
                <div key={i} className="k-pj-cell">
                  {cur ? <Thumb lang={cur.lang} code={cur.code} scale={0.3} label={false} /> : <span className="k-pj-ghost">{i === screens.length ? '시안 없음' : ''}</span>}
                </div>
              )
            })}
          </div>
          <div className="k-pj-body">
            <div className="k-pj-top">
              <span className="k-pj-av">{[...p.name][0]}</span>
              <div>
                <b>{p.name}</b>
                <small>스타일 기준 {styleOf(p).name}</small>
              </div>
              <span className="k-pj-sw" aria-hidden>
                {colors.map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
              </span>
            </div>
            <div className="k-pj-bench">
              {BENCHES.map((b) => {
                const n = r.works.filter((w) => w.bench === b.key).length
                return (
                  <div key={b.key} className={b.ready ? '' : 'is-soon'}>
                    <span>
                      <Icon name={b.icon} size="s" />
                      {b.label}
                    </span>
                    {b.ready ? (
                      <b className="k-m">
                        {n}
                        <small>{b.key === 'screen' ? '시안' : '작업'}</small>
                      </b>
                    ) : (
                      <em>준비 중</em>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </Link>
        <div className="k-pj-foot">
          {baked ? (
            <>
              <span className="k-pj-baked">
                <Icon name="flame" size="s" />
                구움
              </span>
              <span className="k-pj-bn">{baked.work.name}</span>
              <b className="k-m">{baked.version.score}</b>
            </>
          ) : (
            <span className="k-pj-nobake">
              <Dot />
              아직 구운 것 없음
            </span>
          )}
          <span className="k-pj-when">
            {bakedCnt > 0 && <span className="k-m">{bakedCnt}개 구움 · </span>}
            {ago(r.last)}
          </span>
        </div>
        <button
          type="button"
          className={`k-hm-more k-pj-more${menu === p.id ? ' is-on' : ''}`}
          aria-label={`${p.name} 더보기`}
          aria-haspopup="menu"
          aria-expanded={menu === p.id}
          onClick={(e) => {
            e.stopPropagation()
            setMenu(menu === p.id ? null : p.id)
          }}
        >
          <i />
        </button>
        {menu === p.id && (
          <div className="k-hm-menu k-pj-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => setRen(p)}>
              이름 바꾸기
            </button>
            <hr />
            <button type="button" role="menuitem" className="is-del" onClick={() => setDel(p)}>
              삭제
            </button>
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="kiln-app k-hm">
      <div className="k-hm-body">
        <aside className="k-panel k-hm-left">
          <Link to="/" className="k-hm-brand">
            <Icon name="kiln" />
            Kiln
          </Link>
          <label className="k-hm-search">
            <Icon name="search" size="s" />
            <input ref={search} aria-label="프로젝트 찾기" placeholder="프로젝트 찾기" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (setQ(''), e.currentTarget.blur())} />
            <kbd className="k-kbd">/</kbd>
          </label>
          <nav className="k-hm-nav" aria-label="메뉴">
            <Link to="/" className="is-on" aria-current="page">
              <Icon name="folder" />
              프로젝트<span className="k-m">{list.length}</span>
            </Link>
            <Link to="/settings">
              <Icon name="sliders" />
              설정
            </Link>
          </nav>
          <div className="k-hm-grow" />
          <div className="k-hm-note">
            <div className="k-hm-nt">
              <Icon name="key" />
              키 보관
            </div>
            <p>키는 이 브라우저에만 저장. 킬른 서버로 보내지 않음.</p>
          </div>
        </aside>

        <main className="k-panel k-hm-center">
          <div className="k-hm-head">
            <h1>
              {first ? '시작하기' : '프로젝트'}
              {!first && <span className="k-m">{list.length}</span>}
            </h1>
            <Button variant="primary" icon="plus" disabled={full} onClick={() => setSheet(true)}>
              새 프로젝트
            </Button>
          </div>
          {full && (
            <div className="k-hm-notice" role="alert">
              <Icon name="alert" />
              <b>저장 공간 부족</b>
              <span>이 기기의 저장 공간이 가득 차서 새로 저장할 수 없음. 프로젝트를 지우거나 내보내기 필요.</span>
              <Link to="/settings" className="k-btn is-sm">
                설정
              </Link>
            </div>
          )}
          {rows === null ? null : first ? (
            <section className="k-pj-first" aria-label="처음 시작">
              <ul className="k-pj-grid is-one">{newCard}</ul>
              <ol className="k-pj-flow">
                <li>
                  <i className="k-m">1</i>
                  <b>가져오기</b>
                  <span>AI 가 만든 시안을 가져오면 바로 점수가 나옴.</span>
                </li>
                <li>
                  <i className="k-m">2</i>
                  <b>다듬기</b>
                  <span>안전한 것은 자동으로 고치고, 나머지는 AI 나 직접 고침.</span>
                </li>
                <li>
                  <i className="k-m">3</i>
                  <b>굽기</b>
                  <span>어긋남이 없으면 코드, 스타일 기준 파일, 보고서를 묶어 내려받음.</span>
                </li>
              </ol>
            </section>
          ) : (
            <>
              <div className="k-hm-tools">
                <div className="k-seg" role="tablist" aria-label="거르기">
                  {(
                    [
                      ['all', '전체', list.length],
                      ['baked', '구운 것이 있는 프로젝트', bakedCount],
                    ] as const
                  ).map(([k, label, n]) => (
                    <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
                      {label}
                      <b className="k-m">{n}</b>
                    </button>
                  ))}
                </div>
              </div>
              <div className="k-sec k-hm-sec">
                <Icon name="grid" size="s" />
                스타일 기준 한 벌과 작업대
              </div>
              <ul className="k-pj-grid" aria-label="프로젝트 목록">
                {shown.map(card)}
                {tab === 'all' && !needle && newCard}
              </ul>
              {shown.length === 0 && <p className="k-hm-none">맞는 프로젝트 없음</p>}
            </>
          )}
        </main>

        <aside className="k-hm-right" aria-label="요약">
          <div className="k-hm-rh">요약</div>
          <Panel title="이 기기에 저장됨" icon="save" className="k-hm-card2">
            <div className="k-hm-nums">
              <div>
                <span>프로젝트</span>
                <b className="k-m">
                  {list.length}
                  <small>개</small>
                </b>
              </div>
              <div>
                <span>작업</span>
                <b className="k-m">
                  {sum.works}
                  <small>개</small>
                </b>
              </div>
              <div>
                <span>구운 것</span>
                <b className="k-m">
                  {sum.fired}
                  <small>개</small>
                </b>
              </div>
            </div>
            {usage && (
              <div className="k-hm-use">
                <div className="k-hm-use-top">
                  <b className="k-m">{bytes(usage.used)}</b>
                  <span>사용 중</span>
                </div>
                <div className="k-hm-bar" role="img" aria-label={`사용 중 ${bytes(usage.used)}`}>
                  <i style={{ flex: sum.code || 0, background: '#e5e5e5' }} />
                  <i style={{ flex: other || 0, background: '#989898' }} />
                </div>
                <div className="k-hm-leg">
                  <div>
                    <i style={{ background: '#e5e5e5' }} />
                    코드<em className="k-m">{bytes(sum.code)}</em>
                  </div>
                  <div>
                    <i style={{ background: '#989898' }} />
                    그 밖<em className="k-m">{bytes(other)}</em>
                  </div>
                  <div>
                    <i className="is-room" />
                    남은 공간<em className="k-m">{room > usage.quota / 2 ? '넉넉함' : bytes(room)}</em>
                  </div>
                </div>
              </div>
            )}
          </Panel>
          <Panel title="최근 구운 것" icon="flame" count={sum.recent.length} className="k-hm-card2">
            {sum.recent.length === 0 ? (
              <p className="k-hm-empty">아직 구운 것 없음</p>
            ) : (
              <ul className="k-hm-rec">
                {sum.recent.map(({ v, w, p }) => (
                  <li key={v.id}>
                    <Link to={`/w/${w.id}?v=${v.id}`}>
                      <span className="k-hm-rn">{w.name}</span>
                      <span className="k-hm-rk">
                        {p.name}
                        <i>·</i>
                        <span>화면</span>
                        <i>·</i>
                        <span className="k-m">{ago(v.createdAt)}</span>
                      </span>
                      <span className={`k-hm-rp is-${sevOfScore(v.score)} k-m`}>
                        {v.score}
                        <small>점</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="이어서 하기" icon="clock" className="k-hm-card2">
            {sum.going.length === 0 ? (
              <p className="k-hm-empty">다듬는 중인 시안 없음</p>
            ) : (
              <ul className="k-hm-rec">
                {sum.going.map(({ w, p, v }) => (
                  <li key={w.id}>
                    <Link to={`/w/${w.id}`}>
                      <span className="k-hm-rn">{w.name}</span>
                      <span className="k-hm-rk">
                        {p.name}
                        <i>·</i>
                        <span className="k-m">{ago(w.updatedAt)}</span>
                      </span>
                      <span className={`k-hm-rp is-${sevOfScore(v.score)} k-m`}>
                        {v.score}
                        <small>점</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>

      <StatusBar
        right={
          <>
            <StatusItem dot={keys.anthropic ? 'ok' : undefined}>Claude {keys.anthropic ? '키 있음' : '키 없음'}</StatusItem>
            <StatusItem dot={keys.openai ? 'ok' : undefined}>GPT {keys.openai ? '키 있음' : '키 없음'}</StatusItem>
          </>
        }
      >
        <StatusItem icon="save">
          이 기기에 저장됨 {usage && <b className="k-m">{bytes(usage.used)}</b>}
        </StatusItem>
        <StatusSep />
        <StatusItem icon="folder">
          프로젝트 <b className="k-m">{list.length}</b>
        </StatusItem>
      </StatusBar>

      {sheet && <NewProjectSheet busy={busy} onClose={() => setSheet(false)} onCreate={make} />}
      {del && (
        <div className="k-scrim">
          <section className="k-modal" role="alertdialog" aria-modal="true" aria-label="프로젝트 삭제">
            <h2>프로젝트 삭제</h2>
            <p className="k-note">
              <b>{del.name}</b> 프로젝트와 안의 시안, 판을 모두 삭제.
              <br />
              이 기기에서 지워지고 되살릴 수 없음.
            </p>
            <div className="k-modal-actions">
              <Button onClick={() => setDel(null)}>취소</Button>
              <Button
                variant="danger"
                onClick={async () => {
                  await removeProject(del.id)
                  setDel(null)
                  await load()
                }}
              >
                삭제
              </Button>
            </div>
          </section>
        </div>
      )}
      {ren && (
        <div className="k-scrim">
          <form
            className="k-modal"
            role="dialog"
            aria-modal="true"
            aria-label="이름 바꾸기"
            onSubmit={async (e) => {
              e.preventDefault()
              const v = new FormData(e.currentTarget).get('name') as string
              if (v.trim()) await renameProject(ren, v.trim())
              setRen(null)
              await load()
            }}
          >
            <h2>이름 바꾸기</h2>
            <input name="name" className="k-input" aria-label="이름" defaultValue={ren.name} autoFocus />
            <div className="k-modal-actions">
              <Button onClick={() => setRen(null)}>취소</Button>
              <Button type="submit" variant="primary">
                바꾸기
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
