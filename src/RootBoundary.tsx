import { Component, type ReactNode } from 'react'
import { t, type Key } from './i18n'

// 사전을 받지 못해 t 가 키를 그대로 돌려주는 때를 위한 영어 문구
const FALLBACK = { 'boot.title': "Couldn't load the screen", 'boot.body': 'Reloading usually opens it again', 'boot.reload': 'Reload' } as const

const text = (key: keyof typeof FALLBACK) => {
  const s = t(key as Key)
  return s === key ? FALLBACK[key] : s
}

/**
 * 맨 위 에러 경계. 그리는 중 던진 에러나 lazy 조각을 받지 못한 실패(새 배포로 옛 조각이 사라진 때 등)에서 흰 화면 대신 안내와 새로고침 버튼을 보인다.
 * 스타일 조각 자체가 실패했을 수 있어 앱 CSS 에 기대지 않고 인라인으로 그린다
 */
export class RootBoundary extends Component<{ children: ReactNode; onReload?: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', alignContent: 'center', gap: 12, padding: 24, textAlign: 'center', background: '#0f0f0f', color: '#f0f0f0', font: '15px/1.5 system-ui, sans-serif' }}>
        <p style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{text('boot.title')}</p>
        <p style={{ margin: 0, color: '#a8a8a8' }}>{text('boot.body')}</p>
        <button type="button" onClick={this.props.onReload ?? (() => location.reload())} style={{ height: 40, padding: '0 20px', borderRadius: 8, border: 0, background: '#f0f0f0', color: '#0f0f0f', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>
          {text('boot.reload')}
        </button>
      </div>
    )
  }
}
