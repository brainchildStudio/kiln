import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'

// 가벼운 경로 라우터. 주소는 pathname, 이동은 history.pushState
const NAV = 'kiln:navigate'

export function usePath(): string {
  const [path, setPath] = useState(() => window.location.pathname)
  useEffect(() => {
    const on = () => setPath(window.location.pathname)
    window.addEventListener('popstate', on)
    window.addEventListener(NAV, on)
    return () => {
      window.removeEventListener('popstate', on)
      window.removeEventListener(NAV, on)
    }
  }, [])
  return path
}

export function Link({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    window.history.pushState({}, '', to)
    window.dispatchEvent(new Event(NAV))
    window.scrollTo(0, 0)
  }
  return (
    <a href={to} className={className} onClick={onClick}>
      {children}
    </a>
  )
}

export function navigate(to: string, replace = false, state: object = {}) {
  window.history[replace ? 'replaceState' : 'pushState'](state, '', to)
  window.dispatchEvent(new Event(NAV))
  window.scrollTo(0, 0)
}
