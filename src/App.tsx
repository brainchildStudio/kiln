import { usePath } from './router'
import { Home } from './Home'
import { Hm } from './app/Hm'
import { Pj } from './app/Pj'
import { St } from './app/St'
import { Wk } from './app/Wk'
import { IaBoard } from './design/IaBoard'
import { FlowBoard } from './design/FlowBoard'
import { WIRES } from './wire/registry'

export function App() {
  const path = usePath().replace(/\/+$/, '') || '/'
  if (path === '/') return <Hm />
  const project = path.match(/^\/p\/([\w-]+)$/)
  if (project) return <Pj key={project[1]} id={project[1]} />
  const work = path.match(/^\/w\/([\w-]+)$/)
  if (work) return <Wk key={work[1]} id={work[1]} />
  if (path === '/settings') return <St />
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
