import { usePath } from './router'
import { Home } from './Home'
import { Hm } from './app/Hm'
import { Wk } from './app/Wk'
import { IaBoard } from './design/IaBoard'
import { FlowBoard } from './design/FlowBoard'
import { WIRES } from './wire/registry'

export function App() {
  const path = usePath().replace(/\/+$/, '') || '/'
  if (path === '/') return <Hm />
  const work = path.match(/^\/w\/([\w-]+)$/)
  if (work) return <Wk key={work[1]} id={work[1]} />
  if (path === '/settings') {
    // ST 설정은 이번 단계에서 와이어 그대로 둔다
    const st = WIRES.find((w) => w.id === 'st')!
    return <st.Page state="none" />
  }
  if (path === '/design') return <Home />
  if (path === '/design/ia') return <IaBoard />
  if (path === '/design/flow') return <FlowBoard />
  const wire = path.match(/^\/wire\/([\w-]+)$/)
  if (wire) {
    const s = WIRES.find((w) => w.id === wire[1])
    if (s) {
      const state = new URLSearchParams(window.location.search).get('state') ?? s.states[0]?.key ?? ''
      return <s.Page state={state} />
    }
  }
  return <Home />
}
