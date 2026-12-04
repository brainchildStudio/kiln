import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, navigate } from '../router'
import { analyzeCode } from '../lint/client'
import example from '../lint/vendor/transfer-confirm.example.tsx?raw'
import { buildPreview } from '../preview/srcdoc'
import { getKeys, getWork, listVersions, listWorks, newId, removeWork, save, type Provider, type Version, type Work } from '../store/db'
import { openFindings } from '../store/exceptions'
import { createWork, renameWork } from '../store/works'
import { Icon } from './icons'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, sevOfScore } from './kit'
import { ImportSheet, type ImportInput } from './ImportSheet'
import { ago } from './time'
import './theme.css'
import './kit.css'
import './hm.css'

export const EXAMPLE_NAME = '송금 확인 화면'
export const EXAMPLE_VIOLATIONS = 42

interface Row {
  work: Work
  vs: Version[]
  cur: Version | undefined
}
type Tab = 'all' | '가져오기' | '다듬기' | '굽기'
const TABS: Tab[] = ['all', '가져오기', '다듬기', '굽기']
const SRC: Record<Version['source'], string> = { original: '원본', autofix: '자동 고침', 'lane:claude': 'AI 고침', 'lane:gpt': 'AI 고침', manual: '직접 고침', fired: '구운 판' }

const stageOf = (v: Version | undefined): Exclude<Tab, 'all'> => (!v || v.source === 'original' ? '가져오기' : v.source === 'fired' ? '굽기' : '다듬기')
const bytes = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

export async function createExampleWork(): Promise<Work> {
  const analysis = await analyzeCode('react', example)
  const { work } = await createWork({ name: `${EXAMPLE_NAME} (예시 복사)`, lang: 'react', code: example, analysis, example: true })
  return work
}

async function duplicate(work: Work) {
  const vs = await listVersions(work.id)
  const id = newId()
  const map = new Map(vs.map((v) => [v.id, newId()]))
  const copies = vs.map((v) => ({ ...v, id: map.get(v.id)!, workId: id, parentId: v.parentId ? map.get(v.parentId)! : null }))
  const now = Date.now()
  await save({ ...work, id, name: `${work.name} (복제)`, currentId: map.get(work.currentId)!, createdAt: now, updatedAt: now }, copies)
}

// 실제 작업 코드로 만든 미리보기. 보일 때 한 번만 만들고, 못 만들면 언어 표시만 남긴다. 샌드박스 iframe 은 클릭을 받지 않는다
function Thumb({ lang, code, scale = 0.5 }: { lang: 'react' | 'html'; code: string; scale?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  const [doc, setDoc] = useState<string | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el || seen) return
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setSeen(true), { rootMargin: '120px' })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  useEffect(() => {
    if (!seen) return
    let dead = false
    analyzeCode(lang, code)
      .then((a) => buildPreview(lang, a))
      .then((b) => !dead && b.ok && setDoc(b.srcdoc))
      .catch(() => {})
    return () => {
      dead = true
    }
  }, [seen, lang, code])
  return (
    <div ref={box} className="k-hm-thumb" style={{ ['--s' as string]: scale }}>
      <span className="k-hm-lang k-m">{lang === 'html' ? 'HTML' : 'React'}</span>
      {doc && (
        <div className="k-hm-ph">
          <iframe title="" aria-hidden tabIndex={-1} sandbox="allow-scripts" srcDoc={doc} />
        </div>
      )}
    </div>
  )
}

const ScorePill = ({ score }: { score: number | undefined }) =>
  score === undefined ? null : (
    <span className={`k-hm-score is-${sevOfScore(score)}`}>
      <Dot sev={sevOfScore(score)} />
      <b className="k-m">{score}</b>
      <small>점</small>
    </span>
  )

export function Hm() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [sheet, setSheet] = useState<'im' | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const [del, setDel] = useState<Work | null>(null)
  const [ren, setRen] = useState<Work | null>(null)
  const [busy, setBusy] = useState(false)
  const [full, setFull] = useState(false)
  const [tab, setTab] = useState<Tab>('all')
  const [q, setQ] = useState('')
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  const [keys, setKeys] = useState<Partial<Record<Provider, string>>>({})
  const search = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const works = await listWorks()
    const all = await Promise.all(works.map((w) => listVersions(w.id)))
    setRows(works.map((work, i) => ({ work, vs: all[i], cur: all[i].find((v) => v.id === work.currentId) })))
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
  const startExample = () =>
    guard(async () => {
      navigate(`/w/${(await createExampleWork()).id}`)
    })
  const doImport = (i: ImportInput) =>
    guard(async () => {
      const analysis = await analyzeCode(i.lang, i.code)
      const { work } = await createWork({ ...i, analysis })
      navigate(`/w/${work.id}`)
    })

  const works = rows ?? []
  const first = rows !== null && works.length === 0
  const counts = useMemo(() => {
    const c: Record<Tab, number> = { all: works.length, 가져오기: 0, 다듬기: 0, 굽기: 0 }
    for (const r of works) c[stageOf(r.cur)]++
    return c
  }, [works])
  const needle = q.trim().toLowerCase()
  const shown = works.filter((r) => (tab === 'all' || stageOf(r.cur) === tab) && (!needle || r.work.name.toLowerCase().includes(needle)))
  const showExample = tab === 'all' && (!needle || EXAMPLE_NAME.includes(needle))

  const sum = useMemo(() => {
    const dist = { ok: 0, warn: 0, err: 0 }
    let open = 0
    let fired = 0
    let code = 0
    for (const r of works) {
      if (r.cur) {
        dist[sevOfScore(r.cur.score)]++
        open += openFindings(r.cur).length
      }
      for (const v of r.vs) {
        if (v.source === 'fired') fired++
        code += v.code.length
      }
    }
    const recent = works
      .flatMap((r) => r.vs.map((v) => ({ v, name: r.work.name, id: r.work.id })))
      .sort((a, b) => b.v.createdAt - a.v.createdAt)
      .slice(0, 5)
    return { dist, open, fired, code, recent }
  }, [works])
  const other = usage ? Math.max(0, usage.used - sum.code) : 0
  const room = usage ? usage.quota - usage.used : 0

  const card = (r: Row) => {
    const { work, cur } = r
    const to = `/w/${work.id}`
    const stage = stageOf(cur)
    return (
      <li key={work.id} className={`k-hm-card${menu === work.id ? ' is-menu' : ''}`}>
        <Link to={to} className="k-hm-open">
          {cur ? <Thumb lang={cur.lang} code={cur.code} /> : <div className="k-hm-thumb" />}
          <span className="k-hm-name k-hm-pill">{work.name}</span>
          <ScorePill score={cur?.score} />
        </Link>
        <div className="k-hm-foot">
          {stage === '굽기' ? (
            <span className="k-hm-baked">
              <Icon name="flame" size="s" />
              구움
            </span>
          ) : (
            <span>{stage}</span>
          )}
          <i className="k-hm-sep">·</i>
          <span>
            남은 위반 <b className="k-m">{cur ? openFindings(cur).length : '-'}</b>
          </span>
          <span className="k-hm-when">{ago(work.updatedAt)}</span>
          <button
            type="button"
            className={`k-hm-more${menu === work.id ? ' is-on' : ''}`}
            aria-label={`${work.name} 더보기`}
            aria-haspopup="menu"
            aria-expanded={menu === work.id}
            onClick={(e) => {
              e.stopPropagation()
              setMenu(menu === work.id ? null : work.id)
            }}
          >
            <i />
          </button>
        </div>
        {menu === work.id && (
          <div className="k-hm-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => setRen(work)}>
              이름 바꾸기
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() =>
                guard(async () => {
                  await duplicate(work)
                  await load()
                })
              }
            >
              복제
            </button>
            <hr />
            <button type="button" role="menuitem" className="is-del" onClick={() => setDel(work)}>
              삭제
            </button>
          </div>
        )}
      </li>
    )
  }

  const exampleCard = (
    <li className="k-hm-card is-example" aria-label="예시 작업">
      <div className="k-hm-open">
        <Thumb lang="react" code={example} />
        <span className="k-hm-name k-hm-pill">
          <i className="k-hm-tag k-m">예시</i>
          {EXAMPLE_NAME}
        </span>
        <ScorePill score={0} />
      </div>
      <div className="k-hm-foot">
        <span>
          위반 <b className="k-m">{EXAMPLE_VIOLATIONS}</b>
        </span>
        <i className="k-hm-sep">·</i>
        <span>React + Tailwind</span>
        <Button small icon="flame" className="k-hm-go" disabled={busy || full} onClick={startExample}>
          예시로 해 보기
        </Button>
      </div>
    </li>
  )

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
            <input ref={search} aria-label="작업 찾기" placeholder="작업 찾기" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (setQ(''), e.currentTarget.blur())} />
            <kbd className="k-kbd">/</kbd>
          </label>
          <nav className="k-hm-nav" aria-label="메뉴">
            <Link to="/" className="is-on" aria-current="page">
              <Icon name="layers" />
              작업<span className="k-m">{works.length}</span>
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
            <p>키는 이 브라우저에만 저장돼요. 킬른 서버로 보내지 않아요.</p>
          </div>
        </aside>

        <main className="k-panel k-hm-center">
          <div className="k-hm-head">
            <h1>
              {first ? '시작하기' : '작업'}
              {!first && <span className="k-m">{works.length}</span>}
            </h1>
            <Button variant="primary" icon="plus" disabled={full} onClick={() => setSheet('im')}>
              새 작업
            </Button>
          </div>
          {full && (
            <div className="k-hm-notice" role="alert">
              <Icon name="alert" />
              <b>저장 공간 부족</b>
              <span>이 기기의 저장 공간이 가득 차서 새 작업을 저장할 수 없어요. 작업을 지우거나 내보내 주세요.</span>
              <Link to="/settings" className="k-btn is-sm">
                설정
              </Link>
            </div>
          )}
          {rows === null ? null : first ? (
            <section className="k-hm-hero" aria-label="예시 작업">
              <div className="k-hm-hero-view">
                <Thumb lang="react" code={example} scale={0.62} />
              </div>
              <div className="k-hm-hero-body">
                <span className="k-chip is-solid">예시</span>
                <h2>{EXAMPLE_NAME}</h2>
                <p>규칙을 일부러 어긴 화면이에요. 키 없이도 가져오기부터 굽기까지 끝까지 해 볼 수 있어요.</p>
                <dl className="k-facts k-hm-facts">
                  <div>
                    <dt>위반</dt>
                    <dd className="k-m">{EXAMPLE_VIOLATIONS}</dd>
                  </div>
                  <div>
                    <dt>종류</dt>
                    <dd>React + Tailwind</dd>
                  </div>
                </dl>
                <Button variant="primary" icon="flame" disabled={busy || full} onClick={startExample}>
                  예시로 해 보기
                </Button>
                <ol className="k-hm-steps">
                  <li>
                    <i className="k-m">1</i>
                    <b>가져오기</b>
                    <span>AI 가 만든 코드를 붙여 넣으면 바로 점수가 나와요.</span>
                  </li>
                  <li>
                    <i className="k-m">2</i>
                    <b>다듬기</b>
                    <span>안전한 것은 자동으로 고치고, 나머지는 AI 나 직접 고쳐요.</span>
                  </li>
                  <li>
                    <i className="k-m">3</i>
                    <b>굽기</b>
                    <span>위반이 없으면 코드, 토큰, 보고서를 묶어 내려받아요.</span>
                  </li>
                </ol>
              </div>
            </section>
          ) : (
            <>
              <div className="k-hm-tools">
                <div className="k-seg" role="tablist" aria-label="단계로 거르기">
                  {TABS.map((t) => (
                    <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'is-on' : ''} onClick={() => setTab(t)}>
                      {t === 'all' ? '전체' : t}
                      <b className="k-m">{counts[t]}</b>
                    </button>
                  ))}
                </div>
              </div>
              <div className="k-sec k-hm-sec">
                <Icon name="grid" size="s" />
                작업 목록
              </div>
              <ul className="k-hm-grid" aria-label="작업 목록">
                {showExample && exampleCard}
                {shown.map(card)}
              </ul>
              {shown.length === 0 && !showExample && <p className="k-hm-none">맞는 작업이 없어요</p>}
            </>
          )}
        </main>

        <aside className="k-hm-right" aria-label="요약">
          <div className="k-hm-rh">요약</div>
          <Panel title="이 기기에 저장됨" icon="save" className="k-hm-card2">
            <div className="k-hm-nums">
              <div>
                <span>작업</span>
                <b className="k-m">
                  {works.length}
                  <small>개</small>
                </b>
              </div>
              <div>
                <span>구운 판</span>
                <b className="k-m">
                  {sum.fired}
                  <small>개</small>
                </b>
              </div>
              <div>
                <span>남은 위반</span>
                <b className={`k-m${sum.open ? ' is-err' : ''}`}>{sum.open}</b>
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
          <Panel title="최근 판" icon="code" count={sum.recent.length} className="k-hm-card2">
            {sum.recent.length === 0 ? (
              <p className="k-hm-empty">아직 판이 없어요</p>
            ) : (
              <ul className="k-hm-rec">
                {sum.recent.map(({ v, name, id }) => (
                  <li key={v.id}>
                    <Link to={`/w/${id}`}>
                      <span className="k-hm-rn">{name}</span>
                      <span className="k-hm-rk">
                        {SRC[v.source]}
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
          <Panel title="점수 분포" icon="filter" className="k-hm-card2">
            <ul className="k-hm-rec is-dist">
              {(
                [
                  ['ok', '100점 (굽기 가능)'],
                  ['warn', '70~99점'],
                  ['err', '69점 이하'],
                ] as const
              ).map(([s, label]) => (
                <li key={s}>
                  <Dot sev={s} />
                  <span className="k-hm-rn">{label}</span>
                  <span className="k-m">{sum.dist[s]}</span>
                </li>
              ))}
            </ul>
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
        <StatusItem icon="layers">
          작업 <b className="k-m">{works.length}</b>
        </StatusItem>
      </StatusBar>

      {sheet === 'im' && <ImportSheet busy={busy} onClose={() => setSheet(null)} onImport={doImport} />}
      {del && (
        <div className="k-scrim">
          <section className="k-modal" role="alertdialog" aria-modal="true" aria-label="작업 삭제">
            <h2>작업 삭제</h2>
            <p className="k-note">
              <b>{del.name}</b> 작업을 삭제해요.
              <br />
              이 기기에서 지워지고 되살릴 수 없어요.
            </p>
            <div className="k-modal-actions">
              <Button onClick={() => setDel(null)}>취소</Button>
              <Button
                variant="danger"
                onClick={async () => {
                  await removeWork(del.id)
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
              if (v.trim()) await renameWork((await getWork(ren.id)) ?? ren, v.trim())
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
