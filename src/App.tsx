import { usePath } from './router'
import { Home } from './Home'
import { IaBoard } from './design/IaBoard'
import { FlowBoard } from './design/FlowBoard'

export function App() {
  const path = usePath().replace(/\/+$/, '') || '/'
  if (path === '/design/ia') return <IaBoard />
  if (path === '/design/flow') return <FlowBoard />
  return <Home />
}
