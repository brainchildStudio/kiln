import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'

// 가벼운 경로 라우터. 주소는 pathname, 이동은 history.pushState
const NAV = 'kiln:navigate'

// 떠나기 전 확인: 저장 안 한 변경이 있는 화면이 문구를 걸어 두면, 앱 안 이동과 탭 닫기 때 묻는다
let leaveMessage: string | null = null
const mayLeave = () => !leaveMessage || window.confirm(leaveMessage)

/** active 인 동안 다른 화면으로 가거나 탭을 닫으려 하면 message 로 확인한다 */
export function useLeaveGuard(active: boolean, message: string) {
  useEffect(() => {
    if (!active) return
    leaveMessage = message
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onUnload)
    return () => {
      if (leaveMessage === message) leaveMessage = null
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [active, message])
}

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

export function Link({ to, className, children, 'aria-label': ariaLabel, 'aria-current': ariaCurrent }: { to: string; className?: string; children: ReactNode; 'aria-label'?: string; 'aria-current'?: 'page' }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    if (!mayLeave()) return
    leaveMessage = null
    window.history.pushState({}, '', to)
    window.dispatchEvent(new Event(NAV))
    window.scrollTo(0, 0)
  }
  return (
    <a href={to} className={className} aria-label={ariaLabel} aria-current={ariaCurrent} onClick={onClick}>
      {children}
    </a>
  )
}

export function navigate(to: string, replace = false, state: object = {}) {
  if (!mayLeave()) return
  leaveMessage = null
  window.history[replace ? 'replaceState' : 'pushState'](state, '', to)
  window.dispatchEvent(new Event(NAV))
  window.scrollTo(0, 0)
}
