import type { ComponentType } from 'react'

// 와이어프레임 화면 등록. 화면마다 src/wire/<id>/index.tsx 가 { id, title, states, Page } 를 내보낸다.
// 주소는 /wire/<id>?state=<상태>. 상태 목록은 Flow 판 캡처(scripts)가 그대로 돈다.
export interface WireScreen {
  id: string
  title: string
  /** 상태 이름과 한 줄 설명. 첫 번째가 기본 */
  states: { key: string; label: string }[]
  Page: ComponentType<{ state: string }>
}

const mods = import.meta.glob<{ screen: WireScreen }>('./*/index.tsx', { eager: true })
export const WIRES: WireScreen[] = Object.values(mods)
  .map((m) => m.screen)
  .sort((a, b) => a.id.localeCompare(b.id))
