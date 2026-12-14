import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './design/tokens.css'
import './design/base.css'
import { App } from './App'
import { getLang, loadLang } from './i18n'

// 쓰는 언어의 문구 사전만 받고 그린다(다른 언어는 바꿀 때 받는다)
await loadLang(getLang())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
