// 플러그인 본체(code.ts)와 패널(ui.ts) 사이의 메시지
import type { FNode } from '../profile/figmaSamples'

export type ToUi =
  | { type: 'style'; code: string }
  | { type: 'reading'; id: number; names: string[] }
  | { type: 'selection'; id: number; names: string[]; roots: FNode[] }
  | { type: 'selected'; count: number }

export type ToMain = { type: 'ready' } | { type: 'refresh' } | { type: 'save-style'; code: string } | { type: 'select'; ids: string[] } | { type: 'notify'; text: string }
