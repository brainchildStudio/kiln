import { Home } from './Home'
import { IaBoard } from './design/IaBoard'
import { FlowBoard } from './design/FlowBoard'
import { WIRES } from './wire/registry'

/** 개발 서버 전용 주소: 설계 판과 와이어. App.tsx 가 import.meta.env.DEV 일 때만 불러온다 */
export default function DevRoutes({ path }: { path: string }) {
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
