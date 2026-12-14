import { Component, type ReactNode } from 'react'
import { t } from '../i18n'
import { Icon } from './icons'

// 미리보기를 그리다 터진 오류를 여기서 멈춰 앱 나머지가 내려가지 않게 한다
export class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="k-perr" role="alert">
        <b>
          <Icon name="alert" size="s" />
          {t('frame.crash')}
        </b>
        <p>{t('frame.crashNote')}</p>
      </div>
    )
  }
}
