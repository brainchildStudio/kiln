import { useState } from 'react'
import {
  CODE,
  RULE_BY_ID,
  RULE_LIST,
  STAGE,
  VERSION_DEFS,
  VIOLATIONS,
  AUTO_COUNT,
  resolve,
  type Resolved,
  type Scene,
  type Tab,
  type VId,
} from './data'

export const WORK_NAME = '송금 확인 화면'
const STEPS = ['가져오기', '다듬기', '굽기']

/* ---------- WK-TB 툴바 ---------- */
export function Toolbar({ scene, cur }: { scene: Scene; cur: Resolved }) {
  const fired = scene.step === 3
  const canFire = !scene.scoring && cur.open.length === 0 && !fired
  return (
    <header className="wk-tb">
      <button className="wk-btn is-ghost">홈</button>
      <span className="wk-sep" />
      <span className="wk-name">{WORK_NAME}</span>
      <ol className="wk-steps" aria-label="단계">
        {STEPS.map((s, i) => {
          const done = i < scene.step
          const now = i === scene.step || (scene.step === 3 && i === 2)
          return (
            <li key={s} className={`${done || (fired && i === 2) ? 'is-done' : ''} ${now ? 'is-now' : ''}`}>
              <i />
              {s}
            </li>
          )
        })}
      </ol>
      <span className="wk-grow" />
      {scene.scoring ? (
        <span className="wk-badge is-wait">점수 계산 중</span>
      ) : (
        <span className="wk-badge">
          <b className="tab">{cur.score}</b>점<em>오류 {cur.errors}</em>
          <em>경고 {cur.warns}</em>
        </span>
      )}
      <span className="wk-firewrap">
        <button className={`wk-btn is-primary ${canFire ? '' : 'is-off'}`} disabled={!canFire}>
          {fired ? '굽기 완료' : '굽기'}
        </button>
        {scene.fireTip && <span className="wk-tip">위반 {cur.open.length}개 남음</span>}
      </span>
    </header>
  )
}

/* ---------- WK-L 왼쪽 ---------- */
const Lock = () => (
  <svg width="10" height="11" viewBox="0 0 10 11" aria-label="잠금">
    <rect x="1" y="5" width="8" height="5.5" rx="1" fill="currentColor" />
    <path d="M3 5V3.5a2 2 0 014 0V5" fill="none" stroke="currentColor" strokeWidth="1.2" />
  </svg>
)

export function Left({ scene }: { scene: Scene }) {
  return (
    <aside className="wk-left">
      <section>
        <h2 className="wk-h">
          판 <span className="wk-h-aside">{scene.versions.length}</span>
        </h2>
        <ul className="wk-vlist">
          {scene.versions.map((id) => {
            const r = resolve(id, scene.exceptions ?? [])
            const on = scene.view.includes(id)
            return (
              <li key={id} className={`${scene.current === id ? 'is-cur' : ''}`} style={{ paddingLeft: 12 + r.def.depth * 12 }}>
                <span className={`wk-src is-${id}`}>{r.def.tag}</span>
                <span className="wk-vname">{r.def.name}</span>
                {id === 'fired' && <Lock />}
                {on && scene.view.length > 1 && <span className="wk-onc" title="캔버스에 보임" />}
                <span className="wk-vscore tab">{scene.scoring ? '...' : r.score}</span>
              </li>
            )
          })}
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
  )
}

/* ---------- WK-R 오른쪽 ---------- */
export function Right({ scene, cur, tab, setTab }: { scene: Scene; cur: Resolved; tab: Tab; setTab: (t: Tab) => void }) {
  const tabs: [Tab, string][] = [
    ['check', '검사'],
    ['ai', 'AI'],
    ['code', '코드'],
  ]
  return (
    <aside className="wk-right">
      <div className="wk-tabs" role="tablist">
        {tabs.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      <div className="wk-rbody">
        {tab === 'check' && <Check scene={scene} cur={cur} />}
        {tab === 'ai' && <Ai scene={scene} />}
        {tab === 'code' && <Code scene={scene} cur={cur} />}
      </div>
    </aside>
  )
}

function Check({ scene, cur }: { scene: Scene; cur: Resolved }) {
  const [openG, setOpenG] = useState<string | undefined>(scene.openGroup ?? cur.open[0]?.rule)
  const autoLeft = cur.def.id === 'orig' ? AUTO_COUNT : 0
  const ro = !!scene.readOnly
  if (scene.scoring) {
    return (
      <div className="wk-skel" aria-busy="true">
        <div className="wk-sum">
          <span className="wk-muted">검사 중</span>
        </div>
        {Array.from({ length: 9 }).map((_, i) => (
          <i key={i} style={{ width: `${88 - ((i * 13) % 40)}%` }} />
        ))}
      </div>
    )
  }
  const groups = RULE_LIST.map((r) => ({ r, items: cur.open.filter((v) => v.rule === r.id) })).filter((g) => g.items.length)
  return (
    <>
      <div className="wk-sum">
        <div className="wk-score tab">{cur.score}</div>
        <dl>
          <div>
            <dt>오류</dt>
            <dd className="tab">{cur.errors}</dd>
          </div>
          <div>
            <dt>경고</dt>
            <dd className="tab">{cur.warns}</dd>
          </div>
          <div>
            <dt>예외</dt>
            <dd className="tab">{cur.excepted.length}</dd>
          </div>
        </dl>
      </div>
      {!ro &&
        (autoLeft > 0 ? (
          <button className="wk-btn is-block is-accent">안전한 것 자동 고침({autoLeft}개)</button>
        ) : (
          <p className="wk-note">자동으로 고칠 것 없음</p>
        ))}
      {cur.open.length === 0 ? (
        <div className="wk-zero">
          <b>위반 0</b>
          <span>{ro ? '구운 판은 고칠 수 없어요. 고치려면 「여기서 새 판」을 눌러요.' : '굽기를 켤 수 있어요.'}</span>
        </div>
      ) : (
        <ul className="wk-groups">
          {groups.map(({ r, items }) => {
            const on = openG === r.id
            return (
              <li key={r.id}>
                <button className="wk-ghead" aria-expanded={on} onClick={() => setOpenG(on ? undefined : r.id)}>
                  <span className={`wk-caret ${on ? 'is-open' : ''}`} />
                  <span className={`wk-sev is-${r.sev}`} />
                  <span className="wk-gtitle">{r.title}</span>
                  <span className="wk-gcount tab">{items.length}</span>
                </button>
                {on && (
                  <>
                    <p className="wk-why">{r.why}</p>
                    <ul>
                      {items.map((v) => (
                        <li key={v.n} className={`wk-vrow ${scene.focusPin === v.n ? 'is-focus' : ''}`}>
                          <span className={`wk-num ${r.sev === 'error' ? 'is-err' : 'is-warn'} tab`}>{v.n}</span>
                          <span className="wk-found">{v.found}</span>
                          {v.cand && <span className="wk-cand">{v.cand}</span>}
                          {!ro && <button className="wk-more" aria-label="더보기">⋯</button>}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {cur.excepted.length > 0 && (
        <section className="wk-ex">
          <h3 className="wk-h">예외 {cur.excepted.length}</h3>
          {cur.excepted.map((v) => (
            <div key={v.n} className="wk-exrow">
              <div className="wk-exline">
                <span className="wk-num is-warn tab">{v.n}</span>
                <span className="wk-gtitle">{RULE_BY_ID[v.rule].title}</span>
                {!ro && <button className="wk-btn is-ghost is-sm">예외 풀기</button>}
              </div>
              <p className="wk-why">사유 법적 고지 원문이라 그대로 둠</p>
            </div>
          ))}
        </section>
      )}
    </>
  )
}

function Lane({ name, children, status }: { name: string; children: React.ReactNode; status?: string }) {
  return (
    <div className="wk-lane">
      <div className="wk-lane-head">
        <b>{name}</b>
        <span className="wk-muted">기본 모델</span>
        {status && <span className="wk-keyst">{status}</span>}
      </div>
      {children}
    </div>
  )
}

function Ai({ scene }: { scene: Scene }) {
  if (scene.aiKeys === 'none') {
    return (
      <>
        <Lane name="Claude" status="키 없음">
          <p className="wk-note">키를 넣으면 AI 가 나머지를 고쳐요</p>
        </Lane>
        <Lane name="GPT" status="키 없음">
          <p className="wk-note">키를 넣으면 AI 가 나머지를 고쳐요</p>
        </Lane>
        <button className="wk-btn is-block is-accent">키 넣기</button>
        <p className="wk-note">키 없이도 자동 고침과 직접 고침으로 굽기까지 갈 수 있어요</p>
        <label className="wk-field is-off">
          <span>요청</span>
          <div className="wk-input">남은 위반 전부 고쳐 줘</div>
        </label>
      </>
    )
  }
  const lane = scene.lane ?? 'idle'
  const cl = resolve('claude', [])
  const gp = resolve('gpt', [])
  return (
    <>
      <Lane name="Claude" status="키 됨">
        {lane === 'running' && <Progress at={2} />}
        {(lane === 'done' || lane === 'failed') && (
          <div className="wk-result">
            <span className="tab"><b>{cl.score}</b>점</span>
            <span className="wk-muted">남은 {cl.open.length} · {VERSION_DEFS.claude.time}</span>
            <button className="wk-btn is-sm">이 판으로</button>
          </div>
        )}
      </Lane>
      <Lane name="GPT" status="키 됨">
        {lane === 'running' && <Progress at={1} />}
        {lane === 'done' && (
          <div className="wk-result">
            <span className="tab"><b>{gp.score}</b>점</span>
            <span className="wk-muted">남은 {gp.open.length} · {VERSION_DEFS.gpt.time}</span>
            <button className="wk-btn is-sm">이 판으로</button>
          </div>
        )}
        {lane === 'failed' && (
          <div className="wk-fail">
            <span>한도를 넘었어요</span>
            <button className="wk-btn is-sm">다시</button>
          </div>
        )}
      </Lane>
      <label className="wk-field">
        <span>요청</span>
        <div className="wk-input">남은 위반 전부 고쳐 줘</div>
      </label>
      <label className="wk-field">
        <span>덧붙일 말</span>
        <div className="wk-input is-empty">선택</div>
      </label>
      {lane === 'running' ? (
        <button className="wk-btn is-block">멈추기</button>
      ) : (
        <button className="wk-btn is-block is-accent">두 레인에 맡기기</button>
      )}
    </>
  )
}

function Progress({ at }: { at: number }) {
  const s = ['보내는 중', '받는 중', '검사 중']
  return (
    <ol className="wk-prog">
      {s.map((l, i) => (
        <li key={l} className={i < at ? 'is-done' : i === at ? 'is-now' : ''}>
          <i />
          {l}
        </li>
      ))}
    </ol>
  )
}

function Code({ scene, cur }: { scene: Scene; cur: Resolved }) {
  const mode = scene.code ?? 'view'
  const stage = STAGE[cur.def.id]
  const lines: { k: 'ctx' | 'del' | 'add'; s: string }[] = []
  CODE.forEach((c) => {
    if (c.t === 'ctx') return lines.push({ k: 'ctx', s: c.s })
    if (mode === 'diff') {
      if (c.stage <= stage) {
        lines.push({ k: 'del', s: c.del })
        lines.push({ k: 'add', s: c.add })
      } else lines.push({ k: 'ctx', s: c.del })
    } else lines.push({ k: 'ctx', s: stage >= c.stage ? c.add : c.del })
  })
  const caret = mode === 'edit' ? lines.findIndex((l) => l.s.includes('min-h-11')) : -1
  return (
    <>
      <div className="wk-codebar">
        {mode === 'diff' ? (
          <div className="wk-seg">
            <button className="is-on">원본과 비교</button>
            <button>두 판 비교</button>
          </div>
        ) : (
          <span className="wk-muted">{cur.def.name}</span>
        )}
        <span className="wk-grow" />
        <button className="wk-btn is-sm">복사</button>
      </div>
      <pre className={`wk-code ${mode === 'edit' ? 'is-edit' : ''}`}>
        {lines.map((l, i) => (
          <div key={i} className={`wk-cl is-${l.k} ${i === caret ? 'is-caret' : ''}`}>
            <span className="wk-ln">{i + 1}</span>
            <span className="wk-mark">{l.k === 'del' ? '-' : l.k === 'add' ? '+' : ' '}</span>
            {l.s}
          </div>
        ))}
      </pre>
      {mode === 'edit' ? (
        <p className="wk-note">고치고 1초 뒤 「직접 고침」 판에 저장하고 다시 검사해요</p>
      ) : (
        <p className="wk-note">코드는 발췌예요. 고치면 「직접 고침」 판이 생겨요</p>
      )}
    </>
  )
}

/* ---------- 시트 ---------- */
export function SheetEx({ pin }: { pin: number }) {
  const v = VIOLATIONS.find((x) => x.n === pin)!
  return (
    <div className="wk-scrim">
      <div className="wk-sheet" role="dialog" aria-label="예외 사유">
        <h2>예외 사유</h2>
        <div className="wk-sheet-target">
          <span className="wk-num is-warn tab">{v.n}</span>
          <span>{RULE_BY_ID[v.rule].title}</span>
          <span className="wk-muted">{v.found}</span>
        </div>
        <label className="wk-field">
          <span>사유</span>
          <div className="wk-input is-typed">법적 고지 원문이라 그대로 둠</div>
        </label>
        <label className="wk-check">
          <i />
          같은 규칙 전부 적용
        </label>
        <div className="wk-sheet-actions">
          <button className="wk-btn">취소</button>
          <button className="wk-btn is-primary">예외로 두기</button>
        </div>
      </div>
    </div>
  )
}

export function SheetFire({ cur }: { cur: Resolved }) {
  return (
    <div className="wk-scrim">
      <div className="wk-sheet" role="dialog" aria-label="굽기">
        <h2>굽기</h2>
        <dl className="wk-facts">
          <div>
            <dt>판</dt>
            <dd>{cur.def.name}</dd>
          </div>
          <div>
            <dt>점수</dt>
            <dd className="tab">{cur.score}</dd>
          </div>
          <div>
            <dt>위반</dt>
            <dd className="tab">{cur.open.length}</dd>
          </div>
          <div>
            <dt>예외</dt>
            <dd className="tab">{cur.excepted.length}</dd>
          </div>
        </dl>
        {cur.excepted.map((v) => (
          <p key={v.n} className="wk-exrow wk-why">
            {v.n} {RULE_BY_ID[v.rule].title} · 사유 법적 고지 원문이라 그대로 둠
          </p>
        ))}
        <ul className="wk-bundle">
          {['코드 파일', '토큰 CSS', '점수 보고서(md)'].map((b) => (
            <li key={b}>
              <label className="wk-check is-on">
                <i />
                {b}
              </label>
            </li>
          ))}
        </ul>
        <p className="wk-note">예외가 있으면 사유 목록이 보고서에 들어가요</p>
        <div className="wk-sheet-actions">
          <button className="wk-btn">취소</button>
          <button className="wk-btn is-primary">내려받기(zip)</button>
        </div>
        <p className="wk-muted wk-fname">{WORK_NAME}-kiln.zip</p>
      </div>
    </div>
  )
}

export type { VId }
