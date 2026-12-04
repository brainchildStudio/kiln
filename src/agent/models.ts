// 레인이 쓰는 모델 이름은 여기 한 곳에서만 정한다.
export const ANTHROPIC_MODEL = 'claude-sonnet-5-5'
// 실제 키 확인 때 정함: 아래 이름은 아직 확인하지 않은 임시값이에요. 키로 모델 목록(GET /v1/models)을 보고 맞춘다.
export const OPENAI_MODEL = 'gpt-5'

export const MODEL_OF = { anthropic: ANTHROPIC_MODEL, openai: OPENAI_MODEL } as const
export const LANE_OF = { anthropic: 'Claude', openai: 'GPT' } as const
