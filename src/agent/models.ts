// 레인이 쓰는 모델 이름은 여기 한 곳에서만 정한다.
export const ANTHROPIC_MODEL = 'claude-sonnet-5-5'
// gpt-5 는 OpenAI 가 2026-12-11 에 끈다. 문서의 권장 대체(Chat Completions, 이미지 입력 지원)로 바꿨고 실제 키 호출 확인은 남았다(12-09)
export const OPENAI_MODEL = 'gpt-6.2-sol'

export const MODEL_OF = { anthropic: ANTHROPIC_MODEL, openai: OPENAI_MODEL } as const
export const LANE_OF = { anthropic: 'Claude', openai: 'GPT' } as const
