import { useState } from 'react'
import type { WireScreen } from '../registry'
import { SCENES, STATES, resolve, type Scene, type Tab, type VId } from './data'
import { Left, Right, SheetEx, SheetFire, Toolbar } from './Parts'
import { Preview } from './Preview'
import './wk.css'

type W = 390 | 768 | 1280
const WIDTHS: W[] = [390, 768, 1280]
const CANVAS_W = 900 - 64
const GAP = 40

function Canvas({ scene }: { scene: Scene }) {
  const [pins, setPins] = useState(true)
  const [widths, setWidths] = useState<Partial<Record<VId, W>>>({})
  const wOf = (id: VId) => widths[id] ?? 390
  const running = scene.lane === 'running'
  const n = scene.view.length + (running ? 2 : 0)
  const total = scene.view.reduce((s, id) => s + wOf(id), 0) + (running ? 780 : 0) + GAP * (n - 1)
  const zoom = Math.min(1, CANVAS_W / total)
  const side = scene.view.length > 1
  return (
    <main className="wk-canvas" aria-label="캔버스">
      <div className="wk-float">
        <button className={`wk-btn is-sm ${pins ? 'is-on' : ''}`} aria-pressed={pins} onClick={() => setPins(!pins)}>
          핀
        </button>
        <span className="wk-muted">{Math.round(zoom * 100)}%</span>
      </div>
      <div className="wk-frames" style={{ zoom, gap: GAP }}>
        {scene.view.map((id) => {
          const r = resolve(id, scene.exceptions ?? [])
          const ro = id === 'fired'
          const w = wOf(id)
          return (
            <section key={id} className="wk-frame-wrap" style={{ width: w }}>
              <div className="wk-fhead">
                <b>{r.def.name}</b>
                <span className="wk-muted tab">{scene.scoring ? '...' : `${r.score}점`}</span>
                {r.def.time && <span className="wk-muted">{r.def.time}</span>}
                {ro && <span className="wk-chip">읽기 전용</span>}
                <span className="wk-grow" />
                {side && <button className="wk-btn is-sm">이 판으로</button>}
                {ro && <button className="wk-btn is-sm">여기서 새 판</button>}
                <span className="wk-seg is-sm" role="group" aria-label="폭">
                  {WIDTHS.map((x) => (
                    <button key={x} className={w === x ? 'is-on' : ''} onClick={() => setWidths({ ...widths, [id]: x })}>
                      {x}
                    </button>
                  ))}
                </span>
              </div>
              <div className="wk-frame">
                {scene.previewError ? (
                  <div className="wk-perr">
                    <b>미리보기 오류</b>
                    <p>JSX 요소가 닫히지 않았어요 (14행)</p>
                    <button className="wk-btn is-sm">코드 보기</button>
                  </div>
                ) : scene.scoring ? (
                  <div className="wk-perr is-wait">
                    <p>그리는 중</p>
                  </div>
                ) : (
                  <Preview open={r.open} pins={pins} focus={scene.focusPin} />
                )}
              </div>
            </section>
          )
        })}
        {running && (
          <>
            {(['Claude', 'GPT'] as const).map((n) => (
              <section key={n} className="wk-frame-wrap is-ghost" style={{ width: 390 }}>
                <div className="wk-fhead">
                  <b>{n}</b>
                  <span className="wk-muted">진행 중</span>
                </div>
                <div className="wk-frame is-slot">
                  <p>고친 판이 여기에 떨어져요</p>
                </div>
              </section>
            ))}
          </>
        )}
      </div>
    </main>
  )
}

function Wk({ scene }: { scene: Scene }) {
  const [tab, setTab] = useState<Tab>(scene.tab)
  const cur = resolve(scene.current, scene.exceptions ?? [])
  return (
    <div className="wk">
      <Toolbar scene={scene} cur={cur} />
      <div className="wk-body">
        <Left scene={scene} />
        <Canvas scene={scene} />
        <Right scene={scene} cur={cur} tab={tab} setTab={setTab} />
      </div>
      {scene.sheet === 'ex' && <SheetEx pin={scene.focusPin ?? 0} />}
      {scene.sheet === 'fire' && <SheetFire cur={cur} />}
    </div>
  )
}

function Page({ state }: { state: string }) {
  const scene = SCENES.find((s) => s.key === state) ?? SCENES[0]
  return <Wk key={scene.key} scene={scene} />
}

export const screen: WireScreen = { id: 'wk', title: 'WK 작업', states: STATES, Page }
