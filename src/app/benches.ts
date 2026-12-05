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

export const BENCHES: BenchInfo[] = [
  { key: 'screen', label: '화면', icon: 'phone', ready: true, blurb: 'AI 가 만든 화면 시안을 스타일 기준에 맞게 고치고 확정하기', uses: [] },
  { key: '3d', label: '3D', icon: 'cube', ready: true, blurb: '캐릭터와 3D 아이콘을 기준 각도, 조명, 배경에 맞춰 이미지로 내보내기', uses: ['색', '배경'] },
  { key: 'icon', label: '아이콘', icon: 'shapes', ready: true, blurb: '마크와 로고 글자, 색을 스타일 기준에 맞춰 앱 아이콘과 로고 묶음으로 내보내기', uses: ['색', '글자'] },
  { key: 'studio', label: '스튜디오', icon: 'layout', ready: true, blurb: 'SNS 카드와 명함, 메뉴판, 전단, 소개서 덱을 프로필과 같은 색으로 만들어 내보내기', uses: ['색', '글자'] },
]

export interface ImportSource {
  key: 'image' | 'figma' | 'generator' | 'code'
  label: string
  icon: IconName
  ready: boolean
}

/** 시안 가져오기 순서: 이미지, Figma, 생성기 결과가 앞, 코드 붙여넣기가 뒤. 지금은 코드 붙여넣기만 동작 */
export const IMPORT_SOURCES: ImportSource[] = [
  { key: 'image', label: '이미지', icon: 'eye', ready: false },
  { key: 'figma', label: 'Figma 프레임', icon: 'link', ready: false },
  { key: 'generator', label: '생성기 결과', icon: 'stack', ready: false },
  { key: 'code', label: '코드 붙여넣기', icon: 'download', ready: true },
]

export const benchOf = (key: Bench) => BENCHES.find((b) => b.key === key)!
