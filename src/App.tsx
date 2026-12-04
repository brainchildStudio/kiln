import { usePath } from './router'
import { Home } from './Home'
import { IaBoard } from './design/IaBoard'
import { FlowBoard } from './design/FlowBoard'
import { WIRES } from './wire/registry'

export function App() {
  const path = usePath().replace(/\/+$/, '') || '/'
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
