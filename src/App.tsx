import { lazy, Suspense, useEffect, useState } from 'react'
import { useLang } from './i18n'
import { navigate, usePath } from './router'
import { getWork } from './store/db'
import { Hm } from './app/Hm'
import { Pj } from './app/Pj'
import { Sb } from './app/Sb'
import { StoreBanner } from './app/Stale'
import { St } from './app/St'
import { Wk } from './app/Wk'

// 설계 판(/design)과 와이어(/wire)는 개발 서버에서만 연다. 운영 번들에는 들어가지 않는다
const DevRoutes = import.meta.env.DEV ? lazy(() => import('./DevRoutes')) : null

/** 화면 작업만 연다. 뺀 작업대의 옛 작업 주소는 프로젝트 첫 화면으로 보낸다 */
function WorkRoute({ id }: { id: string }) {
  const [ready, setReady] = useState(id === 'example')
  useEffect(() => {
    if (id === 'example') return
    let dead = false
    getWork(id).then((w) => {
      if (dead) return
      // 뺀 작업대(스튜디오, 3D, 아이콘)의 옛 작업은 열 화면이 없으니 프로젝트 첫 화면으로 보낸다
      if (w && w.bench !== 'screen') navigate(`/p/${w.projectId}`, true)
      else setReady(true)
    })
    return () => {
      dead = true
    }
  }, [id])
  if (!ready) return <div className="kiln-app" aria-busy="true" />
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
  if (DevRoutes && /^\/(design|wire)(\/|$)/.test(path))
    return (
      <Suspense fallback={null}>
        <DevRoutes path={path} />
      </Suspense>
    )
  return <Hm />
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
