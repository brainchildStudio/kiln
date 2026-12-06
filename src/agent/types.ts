// 에이전트 어댑터. 화면은 어느 구현인지 모른다.
// 지금은 `api`(웹, 사용자 키)만 있다. `local-cli`(앱에서 로컬 Claude Code · Codex 를 부르는 브리지)는 앱 단계에서 같은 인터페이스로 붙인다.
import type { Finding, Lang } from '../lint/analyze'
import type { Rule } from '../lint/vendor/rules/rules.ts'
import type { Provider } from '../store/db'

export type { Provider }

/** 에이전트에게 알려 줄 프로젝트 스타일 기준. 토큰 CSS, 다이얼 값, 검사 설정에서 온 단계 값 */
export interface StyleBrief {
  tokensCss: string
  /** 다이얼 값(색상, 모서리, 글자, 간격 단위, 모션, 대비 고침) */
  dials?: Record<string, string | number | boolean>
  /** 프로젝트 검사 설정에서 온 간격 단위(px)와 글자 단계(px), 단계별 토큰 이름 */
  spaceStep?: number
  typeScale?: number[]
  typeTokens?: Record<string, string>
}

/** 참고 이미지로 받는 형식(두 서비스가 모두 받는 것) */
export const REF_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

export interface FixInput {
  code: string
  lang: Lang
  violations: Finding[]
  rules: Rule[]
  /** 사용자가 덧붙인 말(선택) */
  extra?: string
  style?: StyleBrief
  signal?: AbortSignal
  /** 응답이 오기 시작하면 불린다(진행 칸의 「받는 중」) */
  onReceiving?: () => void
}

export interface MakeInput {
  /** 사용자가 쓴 한 문장 */
  prompt: string
  lang: Lang
  rules: Rule[]
  /** 참고 이미지(data URL) */
  refs?: string[]
  style?: StyleBrief
  signal?: AbortSignal
  onReceiving?: () => void
}

export interface FixOutput {
  code: string
  model: string
  ms: number
  tokens: number
}

/** bad-key 키 문제(401, 403), rate-limit 429, bad-request 요청이 거절됨(400, 404, 413), server 서버 쪽(5xx, 529), network 연결 실패 */
export type AgentErrorKind = 'bad-key' | 'rate-limit' | 'bad-request' | 'server' | 'not-code' | 'truncated' | 'network' | 'aborted'

export class AgentError extends Error {
  kind: AgentErrorKind
  constructor(kind: AgentErrorKind, message?: string) {
    super(message ?? kind)
    this.name = 'AgentError'
    this.kind = kind
  }
}

export interface Agent {
  provider: Provider
  model: string
  fix(input: FixInput): Promise<FixOutput>
  /** 한 문장에서 새 화면 코드를 만든다(일 맡기기) */
  make(input: MakeInput): Promise<FixOutput>
  /** 한 번 묻고 글만 받는다. images 는 data URL(선택). 그림에서 값을 읽는 데 쓴다 */
  ask(system: string, prompt: string, images: string[], input?: { signal?: AbortSignal }): Promise<{ text: string; tokens: number }>
  /** 가장 싼 호출(모델 목록)로 키가 먹히는지 본다. 실패는 AgentError */
  check(signal?: AbortSignal): Promise<void>
}
