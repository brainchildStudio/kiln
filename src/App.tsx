import { lazy, Suspense, useEffect, useState } from 'react'
import { useLang } from './i18n'
import { usePath } from './router'
import { getWork } from './store/db'
import { Home } from './Home'
import { Hm } from './app/Hm'
import { Pj } from './app/Pj'
import { Sb } from './app/Sb'
import { StoreBanner } from './app/Stale'
import { St } from './app/St'
import { Wk } from './app/Wk'
import { IaBoard } from './design/IaBoard'
import { FlowBoard } from './design/FlowBoard'
import { WIRES } from './wire/registry'

// 3D 작업대는 three, 스튜디오와 아이콘은 그림 변환이 무거워 필요할 때만 불러온다
const Wk3 = lazy(() => import('./app/Wk3').then((m) => ({ default: m.Wk3 })))
const Ws = lazy(() => import('./app/Ws').then((m) => ({ default: m.Ws })))
const Wi = lazy(() => import('./app/Wi').then((m) => ({ default: m.Wi })))

/** 작업의 작업대 종류에 따라 화면을 고른다 */
function WorkRoute({ id }: { id: string }) {
  const [bench, setBench] = useState<string | null>(id === 'example' ? 'screen' : null)
  useEffect(() => {
    if (id === 'example') return
    let dead = false
    getWork(id).then((w) => !dead && setBench(w?.bench ?? 'screen'))
    return () => {
      dead = true
    }
  }, [id])
  if (!bench) return <div className="kiln-app" aria-busy="true" />
  if (bench === '3d') {
    return (
      <Suspense fallback={<div className="kiln-app" aria-busy="true" />}>
        <Wk3 id={id} />
      </Suspense>
    )
  }
  if (bench === 'studio') {
    return (
      <Suspense fallback={<div className="kiln-app" aria-busy="true" />}>
        <Ws id={id} />
      </Suspense>
    )
  }
  if (bench === 'icon') {
    return (
      <Suspense fallback={<div className="kiln-app" aria-busy="true" />}>
        <Wi id={id} />
      </Suspense>
    )
  }
  return <Wk id={id} />
}

function Routes() {
  const path = usePath().replace(/\/+$/, '') || '/'
  if (path === '/') return <Hm />
  const project = path.match(/^\/p\/([\w-]+)$/)
  if (project) return <Pj key={project[1]} id={project[1]} />
  const style = path.match(/^\/p\/([\w-]+)\/style$/)
  if (style) return <Sb key={style[1]} id={style[1]} />
  const work = path.match(/^\/w\/([\w-]+)$/)
  if (work) return <WorkRoute key={work[1]} id={work[1]} />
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

export function App() {
  useLang() // 언어가 바뀌면 아래 화면 전체를 다시 그린다
  return (
    <>
      <StoreBanner />
      <Routes />
    </>
  )
}
