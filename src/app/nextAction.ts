// 작업대 「지금 할 일」 바가 보여 줄 단계. 단계가 바뀔 때마다 바의 문구와 버튼이 달라진다.
import { t } from '../i18n'

export type NextKind =
  /** 점검이나 자동 고침 계산 중 */
  | 'wait'
  /** 코드를 읽지 못함 */
  | 'broken'
  /** 스타일을 고치는 중이라 저장이나 되돌리기가 먼저 */
  | 'hold'
  /** 안전한 자동 고침이 있음 */
  | 'fix'
  /** 자동으로 못 고치는 곳이 남음 */
  | 'rest'
  /** 어긋남 0, 굽기 가능 */
  | 'fire'
  /** 이미 구운 판 */
  | 'done'

export interface NextIn {
  fired: boolean
  edited: boolean
  parsed: boolean
  parseErr: boolean
  /** 남은 어긋남(예외로 둔 것은 뺀 수) */
  open: number
  /** 안전한 자동 고침 개수 */
  fixable: number
  /** 자동 고침 계산이나 적용 중 */
  fixBusy: boolean
}

export interface Next {
  kind: NextKind
  open: number
  fixable: number
}

export function nextAction(i: NextIn): Next {
  const base = { open: i.open, fixable: i.fixable }
  if (i.fired) return { kind: 'done', ...base }
  if (i.edited) return { kind: 'hold', ...base }
  if (!i.parsed) return { kind: 'wait', ...base }
  if (i.parseErr) return { kind: 'broken', ...base }
  if (i.open === 0) return { kind: 'fire', ...base }
  if (i.fixable > 0) return { kind: 'fix', ...base }
  if (i.fixBusy) return { kind: 'wait', ...base }
  return { kind: 'rest', ...base }
}

/** 굽기가 막힌 이유. 막히지 않았으면 null. 화면에 글자로 늘 보인다 */
export function blockedWhy(n: Next): string | null {
  switch (n.kind) {
    case 'hold':
      return t('sy.fireHold')
    case 'wait':
      return t('wk.checking')
    case 'broken':
      return t('nb.parseWhy')
    case 'fix':
    case 'rest':
      return t('wk.fireWhy', { n: n.open })
    default:
      return null
  }
}
