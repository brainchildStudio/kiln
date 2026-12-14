import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLang } from './i18n'
import { navigate, usePath } from './router'
import { needsConfirm, parseDeepLink, type DeepLink } from './app/deeplink'
import { DeepLinkConfirm } from './app/DeepLinkConfirm'
import { t } from './i18n'
import { getWork } from './store/db'
import { Hm } from './app/Hm'
import { StoreBanner } from './app/Stale'

// 화면 경로는 처음 열 때 받는다(홈만 첫 번들에 둔다)
const Pj = lazy(() => import('./app/Pj').then((m) => ({ default: m.Pj })))
const Pl = lazy(() => import('./app/Pl').then((m) => ({ default: m.Pl })))
const Sb = lazy(() => import('./app/Sb').then((m) => ({ default: m.Sb })))
const St = lazy(() => import('./app/St').then((m) => ({ default: m.St })))
const Wk = lazy(() => import('./app/Wk').then((m) => ({ default: m.Wk })))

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
  if (path === '/projects') return <Pl />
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

/** 주소줄로 들어온 시작: 기본 스타일 프로젝트를 만들고 주소를 가져오거나 붙여넣기 시트를 연다. 끝나면 주소의 쿼리는 사라진다. 주소 가져오기는 확인을 한 번 거친 뒤에 시작한다 */
function DeepLinkRun({ link, onDone }: { link: DeepLink; onDone: () => void }) {
  const ran = useRef(false)
  const [ok, setOk] = useState(!needsConfirm(link))
  useEffect(() => {
    if (!ok || ran.current) return
    ran.current = true
    ;(async () => {
      try {
        const { startFromInput } = await import('./app/startFromInput')
        const r = await startFromInput(link)
        navigate(r.to, true, r.entry ? { entry: r.entry } : {})
      } catch {
        navigate('/', true)
      }
    })().finally(onDone)
  }, [link, ok, onDone])
  if (!ok && link.kind === 'url') {
    return (
      <DeepLinkConfirm
        url={link.url}
        onConfirm={() => setOk(true)}
        onCancel={() => {
          navigate('/', true)
          onDone()
        }}
      />
    )
  }
  return (
    <div className="kiln-app" aria-busy="true" role="status">
      {link.kind === 'url' && t('im.urlFetching')}
    </div>
  )
}

export function App() {
  useLang() // 언어가 바뀌면 아래 화면 전체를 다시 그린다
  const [link, setLink] = useState(() => ((window.location.pathname.replace(/\/+$/, '') || '/') === '/' ? parseDeepLink(window.location.search) : null))
  if (link) return <DeepLinkRun link={link} onDone={() => setLink(null)} />
  return (
    <>
      <StoreBanner />
      <Suspense fallback={<div className="kiln-app" aria-busy="true" />}>
        <Routes />
      </Suspense>
    </>
  )
}
