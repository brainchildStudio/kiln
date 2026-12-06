// 에이전트 어댑터. 화면은 어느 구현인지 모른다.
// 지금은 `api`(웹, 사용자 키)만 있다. `local-cli`(앱에서 로컬 Claude Code · Codex 를 부르는 브리지)는 앱 단계에서 같은 인터페이스로 붙인다.
import type { Finding, Lang } from '../lint/analyze'
import type { Rule } from '../lint/vendor/rules/rules.ts'
import type { Provider } from '../store/db'

export type { Provider }

export interface FixInput {
  code: string
  lang: Lang
  violations: Finding[]
  rules: Rule[]
  /** 사용자가 덧붙인 말(선택) */
  extra?: string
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
  signal?: AbortSignal
  onReceiving?: () => void
}

export interface FixOutput {
  code: string
  model: string
  ms: number
  tokens: number
}

export type AgentErrorKind = 'bad-key' | 'limit' | 'not-code' | 'truncated' | 'network' | 'aborted'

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
  /** 가장 싼 호출(모델 목록)로 키가 먹히는지 본다. 실패는 AgentError */
  check(signal?: AbortSignal): Promise<void>
}
