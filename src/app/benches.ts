import { t } from '../i18n'
import type { Bench } from '../store/db'
import type { IconName } from './icons'

export interface BenchInfo {
  key: Bench
  label: string
  icon: IconName
  /** 지금 열 수 있는지. false 면 점선 「준비 중」 */
  ready: boolean
  blurb: string
  /** 스타일 기준에서 받아 쓸 것 */
  uses: string[]
}

// 문구는 언어가 바뀔 때 따라가도록 getter 로 둔다
export const BENCHES: BenchInfo[] = [
  { key: 'screen', get label() { return t('bench.screen') }, icon: 'phone', ready: true, get blurb() { return t('bench.screen.blurb') }, uses: [] },
]

export interface ImportSource {
  key: 'image' | 'url' | 'figma' | 'generator' | 'code'
  label: string
  icon: IconName
  ready: boolean
}

/** 시안 가져오기 순서: 이미지, Figma, 생성기 결과가 앞, 코드 붙여넣기가 뒤. 지금은 생성기 결과와 코드 붙여넣기가 동작 */
export const IMPORT_SOURCES: ImportSource[] = [
  { key: 'image', get label() { return t('src.image') }, icon: 'eye', ready: true },
  { key: 'url', get label() { return t('src.url') }, icon: 'link', ready: true },
  { key: 'figma', get label() { return t('src.figma') }, icon: 'link', ready: false },
  { key: 'generator', get label() { return t('src.generator') }, icon: 'stack', ready: true },
  { key: 'code', get label() { return t('src.code') }, icon: 'download', ready: true },
]

export const benchOf = (key: Bench) => BENCHES.find((b) => b.key === key)!
