import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './design/tokens.css'
import './design/base.css'
import { App } from './App'
import { getLang, loadLang } from './i18n'
import { RootBoundary } from './RootBoundary'

// 쓰는 언어의 문구 사전만 받고 그린다(다른 언어는 바꿀 때 받는다). 받지 못하면 기본 언어(en)로 그린다. 영어도 못 받으면 문구 없이라도 그려 경계가 안내한다
try {
  await loadLang(getLang())
} catch {
  await loadLang('en').catch(() => {})
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootBoundary>
      <App />
    </RootBoundary>
  </StrictMode>,
)
