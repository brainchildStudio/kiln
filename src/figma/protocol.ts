// 플러그인 본체(code.ts)와 패널(ui.ts) 사이의 메시지
import type { FNode } from '../profile/figmaSamples'

export type ToUi =
  | { type: 'style'; code: string }
  | { type: 'reading'; id: number; names: string[] }
  | { type: 'selection'; id: number; names: string[]; roots: FNode[] }
  | { type: 'selected'; count: number }
  | { type: 'fixed'; changed: number; skipped: number }

/** 고치기 한 건: 이 레이어들에서 from 값을 to 로. 색은 원래 색(헥스) 목록, 나머지는 px */
export type FixItem = { kind: 'color'; ids: string[]; from: string[]; to: string } | { kind: 'radius' | 'font' | 'space'; ids: string[]; from: number; to: number }

export type ToMain = { type: 'ready' } | { type: 'refresh' } | { type: 'save-style'; code: string } | { type: 'select'; ids: string[] } | { type: 'notify'; text: string } | { type: 'fix'; items: FixItem[]; done: string }
