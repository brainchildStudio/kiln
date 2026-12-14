// 기존 테스트는 한국어 문구를 기대한다. 언어는 여기서 ko 로 고정하고, 영어는 i18n.test.ts 가 따로 본다
import './i18n/all'
import { setLang } from './i18n'

setLang('ko')
