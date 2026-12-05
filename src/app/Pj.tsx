import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, navigate } from '../router'
import { getKeys, getWork, removeWork, type Project, type Provider, type Work } from '../store/db'
import { openFindings } from '../store/exceptions'
import { renameProject, stepsOf, styleOf } from '../store/projects'
import { renameWork } from '../store/works'
import { createWork3d, duplicateWork3d } from '../store/bench3d'
import { createWorkStudio, duplicateWorkStudio } from '../store/studio'
import { createWorkIcon, duplicateWorkIcon } from '../store/icon'
import { PRINT_KINDS, PRINT_KIND_LABEL } from '../studio/model'
import { BENCHES, benchOf } from './benches'
import { curOf, duplicateWork, firedOf, loadRows, type Row } from './Hm'
import { importInto } from './example'
import { ImportSheet, type ImportInput } from './ImportSheet'
import { Icon } from './icons'
import { Button, Dot, Panel, StatusBar, StatusItem, StatusSep, sevOfScore } from './kit'
import { Thumb } from './Thumb'
import { ruleTitle } from './words'
import { ago } from './time'
import './theme.css'
import './kit.css'
import './hm.css'
import './pj.css'

const SHOW_RULES = 4

/** 프로젝트 화면 왼쪽 메뉴. 개요와 스타일 기준 화면이 같이 쓴다 */
export function PjRail({ p, active }: { p: Pick<Project, 'id' | 'name'>; active: 'overview' | 'style' }) {
  return (
    <aside className="k-panel k-hm-left">
      <Link to="/" className="k-hm-brand">
        <Icon name="kiln" />
        Kiln
      </Link>
      <Link to="/" className="k-pj-back">
        <Icon name="chevR" size="s" />
        모든 프로젝트
      </Link>
      <div className="k-pj-switch">
        <span className="k-pj-av">{[...p.name][0]}</span>
        <div>
          <b>{p.name}</b>
          <small>스타일 기준 한 벌</small>
        </div>
      </div>
      <nav className="k-hm-nav" aria-label="프로젝트 메뉴">
        <Link to={`/p/${p.id}`} className={active === 'overview' ? 'is-on' : ''} aria-current={active === 'overview' ? 'page' : undefined}>
          <Icon name="home" />
          개요
        </Link>
        <Link to={`/p/${p.id}/style`} className={active === 'style' ? 'is-on' : ''} aria-current={active === 'style' ? 'page' : undefined}>
          <Icon name="layers" />
          스타일 기준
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
  )
}

export function Pj({ id }: { id: string }) {
  const [row, setRow] = useState<Row | null>(null)
  const [missing, setMissing] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)
  const [menu, setMenu] = useState<string | null>(null)
  const [renP, setRenP] = useState(false)
  const [renW, setRenW] = useState<Work | null>(null)
  const [delW, setDelW] = useState<Work | null>(null)
  const [moreRules, setMoreRules] = useState(false)
  const [keys, setKeys] = useState<Partial<Record<Provider, string>>>({})

  const load = useCallback(async () => {
    const r = (await loadRows()).find((x) => x.project.id === id)
    if (r) setRow(r)
    else setMissing(true)
    getKeys().then(setKeys).catch(() => {})
  }, [id])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (!menu) return
    const off = () => setMenu(null)
    window.addEventListener('click', off)
    return () => window.removeEventListener('click', off)
  }, [menu])

  const style = useMemo(() => styleOf(row?.project), [row?.project])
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
  if (!row) return <div className="kiln-app k-hm" aria-busy="true" />

  const { project: p, works } = row
  const screens = works.filter((w) => w.bench === 'screen')
  const bakedWorks = works.filter((w) => firedOf(row.vs.get(w.id)).length > 0)
  const works3d = works.filter((w) => w.bench === '3d')
  const worksStudio = works.filter((w) => w.bench === 'studio')
  const worksIcon = works.filter((w) => w.bench === 'icon')
  const latest = screens[0]
  const doImport = async (i: ImportInput) => {
    setBusy(true)
    try {
      const w = await importInto(p.id, i)
      navigate(`/w/${w.id}`)
    } finally {
      setBusy(false)
    }
  }
  const recent = [...works].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8)
  const rules = moreRules ? style.rules : style.rules.slice(0, SHOW_RULES)

  return (
    <div className="kiln-app k-hm">
      <div className="k-hm-body">
        <PjRail p={p} active="overview" />

        <main className="k-panel k-hm-center">
          <div className="k-hm-head">
            <h1>
              {p.name}
              <span>프로젝트</span>
            </h1>
            <Button small className="k-pj-rn" onClick={() => setRenP(true)}>
              이름 바꾸기
            </Button>
          </div>
          <div className="k-sec k-hm-sec">
            <Icon name="grid" size="s" />
            작업대 고르기
            <span className="k-pj-secr">같은 스타일 기준을 모두 씀</span>
          </div>
          <div className="k-pj-benches">
            {BENCHES.map((b) =>
              b.key === '3d' ? (
                <section key={b.key} className="k-pj-bench-card is-live" aria-label={`${b.label} 작업대`}>
                  <div className="k-pj-bt">
                    <span className="k-pj-gl">
                      <Icon name={b.icon} />
                    </span>
                    <h3>{b.label}</h3>
                    <span className="k-pj-chip is-ok">
                      <Dot sev="ok" />
                      사용 가능
                    </span>
                  </div>
                  <p>{b.blurb}</p>
                  <div className="k-pj-imp" aria-label="가져올 수 있는 것">
                    <span className="k-pj-chip is-soon">이미지로 3D 만들기</span>
                    <span className="k-pj-chip">3D 파일</span>
                    <span className="k-pj-chip is-soon">생성기 결과</span>
                  </div>
                  <div className="k-pj-bf">
                    <span className="k-pj-stat">
                      <b className="k-m">{works3d.length}</b>작업
                    </span>
                    <Button
                      small
                      icon="plus"
                      onClick={async () => {
                        navigate(`/w/${(await createWork3d(p.id)).id}`)
                      }}
                    >
                      새 3D 작업
                    </Button>
                    <Button small variant="primary" disabled={!works3d[0]} onClick={() => works3d[0] && navigate(`/w/${works3d[0].id}`)}>
                      열기
                    </Button>
                  </div>
                </section>
              ) : b.key === 'studio' ? (
                <section key={b.key} className="k-pj-bench-card is-live" aria-label={`${b.label} 작업대`}>
                  <div className="k-pj-bt">
                    <span className="k-pj-gl">
                      <Icon name={b.icon} />
                    </span>
                    <h3>{b.label}</h3>
                    <span className="k-pj-chip is-ok">
                      <Dot sev="ok" />
                      사용 가능
                    </span>
                  </div>
                  <p>{b.blurb}</p>
                  <div className="k-pj-imp" aria-label="만들 수 있는 것">
                    <span className="k-pj-chip">SNS 카드</span>
                    {PRINT_KINDS.map((k) => (
                      <span key={k} className="k-pj-chip">
                        {PRINT_KIND_LABEL[k]}
                      </span>
                    ))}
                  </div>
                  <div className="k-pj-bf">
                    <span className="k-pj-stat">
                      <b className="k-m">{worksStudio.length}</b>작업
                    </span>
                    <Button
                      small
                      icon="plus"
                      data-testid="new-studio"
                      onClick={async () => {
                        navigate(`/w/${(await createWorkStudio(p.id, 'sns')).id}`)
                      }}
                    >
                      새 SNS 카드
                    </Button>
                    <Button small variant="primary" disabled={!worksStudio[0]} onClick={() => worksStudio[0] && navigate(`/w/${worksStudio[0].id}`)}>
                      열기
                    </Button>
                  </div>
                </section>
              ) : b.key === 'icon' ? (
                <section key={b.key} className="k-pj-bench-card is-live" aria-label={`${b.label} 작업대`}>
                  <div className="k-pj-bt">
                    <span className="k-pj-gl">
                      <Icon name={b.icon} />
                    </span>
                    <h3>{b.label}</h3>
                    <span className="k-pj-chip is-ok">
                      <Dot sev="ok" />
                      사용 가능
                    </span>
                  </div>
                  <p>{b.blurb}</p>
                  <div className="k-pj-imp" aria-label="만들 수 있는 것">
                    <span className="k-pj-chip">마크</span>
                    <span className="k-pj-chip">로고 변형</span>
                    <span className="k-pj-chip">앱 아이콘</span>
                    <span className="k-pj-chip">파비콘</span>
                  </div>
                  <div className="k-pj-bf">
                    <span className="k-pj-stat">
                      <b className="k-m">{worksIcon.length}</b>작업
                    </span>
                    <Button
                      small
                      icon="plus"
                      data-testid="new-icon"
                      onClick={async () => {
                        navigate(`/w/${(await createWorkIcon(p.id)).id}`)
                      }}
                    >
                      새 아이콘 묶음
                    </Button>
                    <Button small variant="primary" disabled={!worksIcon[0]} onClick={() => worksIcon[0] && navigate(`/w/${worksIcon[0].id}`)}>
                      열기
                    </Button>
                  </div>
                </section>
              ) : b.ready ? (
                <section key={b.key} className="k-pj-bench-card is-live" aria-label={`${b.label} 작업대`}>
                  <div className="k-pj-bt">
                    <span className="k-pj-gl">
                      <Icon name={b.icon} />
                    </span>
                    <h3>{b.label}</h3>
                    <span className="k-pj-chip is-ok">
                      <Dot sev="ok" />
                      사용 가능
                    </span>
                  </div>
                  <p>{b.blurb}</p>
                  <div className="k-pj-imp" aria-label="가져올 수 있는 것">
                    <span className="k-pj-chip is-soon">이미지</span>
                    <span className="k-pj-chip is-soon">Figma 프레임</span>
                    <span className="k-pj-chip is-soon">생성기 결과</span>
                    <span className="k-pj-chip">코드 붙여넣기</span>
                  </div>
                  <div className="k-pj-mini" aria-hidden>
                    {screens.slice(0, 2).map((w) => {
                      const cur = curOf(w, row.vs)
                      return cur ? (
                        <div key={w.id} className="k-pj-mcell">
                          <Thumb lang={cur.lang} code={cur.code} scale={0.26} label={false} />
                        </div>
                      ) : null
                    })}
                  </div>
                  <div className="k-pj-bf">
                    <span className="k-pj-stat">
                      <b className="k-m">{screens.length}</b>시안
                    </span>
                    <span className="k-pj-stat">
                      <b className="k-m">{bakedWorks.length}</b>구움
                    </span>
                    <Button small onClick={() => setSheet(true)}>
                      시안 가져오기
                    </Button>
                    <Button small variant="primary" disabled={!latest} onClick={() => latest && navigate(`/w/${latest.id}`)}>
                      열기
                    </Button>
                  </div>
                </section>
              ) : (
                <section key={b.key} className="k-pj-bench-card is-soon" aria-label={`${b.label} 작업대, 준비 중`}>
                  <div className="k-pj-bt">
                    <span className="k-pj-gl">
                      <Icon name={b.icon} />
                    </span>
                    <h3>{b.label}</h3>
                    <span className="k-pj-chip is-soon">준비 중</span>
                  </div>
                  <p>{b.blurb}</p>
                  <div className="k-pj-imp">
                    <small>기준에서 받아 쓸 것</small>
                    {b.uses.map((u) => (
                      <span key={u} className="k-pj-chip">
                        {u}
                      </span>
                    ))}
                  </div>
                  <div className="k-pj-bf">
                    <span className="k-pj-nobake">아직 자리만 있음</span>
                    <Button small disabled>
                      열기
                    </Button>
                  </div>
                </section>
              ),
            )}
          </div>
          <div className="k-sec k-hm-sec">
            <Icon name="clock" size="s" />
            최근 작업
            <span className="k-pj-secr k-m">{works.length}</span>
          </div>
          {recent.length === 0 ? (
            <div className="k-pj-list is-empty">
              <p>아직 시안 없음. 화면 작업대에서 첫 시안을 가져오기.</p>
              <Button small variant="primary" icon="plus" onClick={() => setSheet(true)}>
                시안 가져오기
              </Button>
            </div>
          ) : (
            <ul className="k-pj-list" aria-label="최근 작업">
              {recent.map((w) => {
                const cur = curOf(w, row.vs)
                const fired = cur?.source === 'fired'
                return (
                  <li key={w.id} className={menu === w.id ? 'is-menu' : ''}>
                    <Link to={`/w/${w.id}`} className="k-pj-li">
                      <span className="k-pj-th">
                        <Icon name={benchOf(w.bench).icon} />
                      </span>
                      <span className="k-pj-n">
                        {w.name}
                        <small>{benchOf(w.bench).label}</small>
                      </span>
                      {fired ? (
                        <span className="k-pj-chip is-fire">
                          <Icon name="flame" size="xs" />
                          구움
                        </span>
                      ) : (
                        <span className="k-pj-chip">다듬기</span>
                      )}
                      {cur && (
                        <span className={`k-pj-p is-${sevOfScore(cur.score)} k-m`} title={`어긋남 ${openFindings(cur).length}`}>
                          {cur.score}
                          <small>점</small>
                        </span>
                      )}
                      <span className="k-pj-t">{ago(w.updatedAt)}</span>
                    </Link>
                    <button
                      type="button"
                      className={`k-hm-more k-pj-wmore${menu === w.id ? ' is-on' : ''}`}
                      aria-label={`${w.name} 더보기`}
                      aria-haspopup="menu"
                      aria-expanded={menu === w.id}
                      onClick={(e) => {
                        e.stopPropagation()
                        setMenu(menu === w.id ? null : w.id)
                      }}
                    >
                      <i />
                    </button>
                    {menu === w.id && (
                      <div className="k-hm-menu k-pj-wmenu" role="menu">
                        <button type="button" role="menuitem" onClick={() => setRenW(w)}>
                          이름 바꾸기
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={async () => {
                            await (w.bench === '3d' ? duplicateWork3d(w) : w.bench === 'studio' ? duplicateWorkStudio(w) : w.bench === 'icon' ? duplicateWorkIcon(w) : duplicateWork(w))
                            await load()
                          }}
                        >
                          복제
                        </button>
                        <hr />
                        <button type="button" role="menuitem" className="is-del" onClick={() => setDelW(w)}>
                          삭제
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </main>

        <aside className="k-hm-right" aria-label="스타일 기준">
          <div className="k-hm-rh">
            스타일 기준
            <span className="k-pj-rhs">{style.name}</span>
            <Link to={`/p/${p.id}/style`} className="k-btn is-sm k-pj-open">
              열기
            </Link>
          </div>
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
          <Panel title="지킬 것" icon="checks" count={`${style.rules.length}개 켜짐`} className="k-hm-card2">
            <ul className="k-pj-rules">
              {rules.map((r) => (
                <li key={r.id}>
                  <Dot sev="ok" />
                  <span>{ruleTitle(r)}</span>
                </li>
              ))}
            </ul>
            {style.rules.length > SHOW_RULES && (
              <button type="button" className="k-pj-fold" onClick={() => setMoreRules(!moreRules)} aria-expanded={moreRules}>
                <Icon name={moreRules ? 'minus' : 'plus'} size="s" />
                {moreRules ? '접기' : `외 ${style.rules.length - SHOW_RULES}개 보기`}
              </button>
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
        <StatusItem icon="check">이 기기에 저장됨</StatusItem>
        <StatusSep />
        <StatusItem icon="folder">{p.name}</StatusItem>
      </StatusBar>

      {sheet && <ImportSheet busy={busy} onClose={() => setSheet(false)} onImport={doImport} />}
      {renP && (
        <div className="k-scrim">
          <form
            className="k-modal"
            role="dialog"
            aria-modal="true"
            aria-label="프로젝트 이름 바꾸기"
            onSubmit={async (e) => {
              e.preventDefault()
              const v = new FormData(e.currentTarget).get('name') as string
              if (v.trim()) await renameProject(p, v.trim())
              setRenP(false)
              await load()
            }}
          >
            <h2>프로젝트 이름 바꾸기</h2>
            <input name="name" className="k-input" aria-label="이름" defaultValue={p.name} autoFocus />
            <div className="k-modal-actions">
              <Button onClick={() => setRenP(false)}>취소</Button>
              <Button type="submit" variant="primary">
                바꾸기
              </Button>
            </div>
          </form>
        </div>
      )}
      {renW && (
        <div className="k-scrim">
          <form
            className="k-modal"
            role="dialog"
            aria-modal="true"
            aria-label="이름 바꾸기"
            onSubmit={async (e) => {
              e.preventDefault()
              const v = new FormData(e.currentTarget).get('name') as string
              if (v.trim()) await renameWork((await getWork(renW.id)) ?? renW, v.trim())
              setRenW(null)
              await load()
            }}
          >
            <h2>이름 바꾸기</h2>
            <input name="name" className="k-input" aria-label="이름" defaultValue={renW.name} autoFocus />
            <div className="k-modal-actions">
              <Button onClick={() => setRenW(null)}>취소</Button>
              <Button type="submit" variant="primary">
                바꾸기
              </Button>
            </div>
          </form>
        </div>
      )}
      {delW && (
        <div className="k-scrim">
          <section className="k-modal" role="alertdialog" aria-modal="true" aria-label="작업 삭제">
            <h2>작업 삭제</h2>
            <p className="k-note">
              <b>{delW.name}</b> 작업을 삭제.
              <br />
              이 기기에서 지워지고 되살릴 수 없음.
            </p>
            <div className="k-modal-actions">
              <Button onClick={() => setDelW(null)}>취소</Button>
              <Button
                variant="danger"
                onClick={async () => {
                  await removeWork(delW.id)
                  setDelW(null)
                  await load()
                }}
              >
                삭제
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
