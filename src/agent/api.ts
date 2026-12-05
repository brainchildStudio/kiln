// `api` 구현: 브라우저에서 사용자 키로 직접 부른다. SDK 없이 fetch 만 쓴다.
import { MODEL_OF } from './models'
import { buildPrompt, extractCode, SYSTEM } from './prompt'
import { AgentError, type Agent, type FixInput, type Provider } from './types'

type Fetch = typeof fetch

const MAX_TOKENS = 16000

function toKind(status: number): 'bad-key' | 'limit' | 'network' {
  if (status === 401 || status === 403) return 'bad-key'
  if (status === 429) return 'limit'
  return 'network'
}

async function call(f: Fetch, url: string, init: RequestInit, onReceiving?: () => void): Promise<unknown> {
  let res: Response
  try {
    res = await f(url, init)
  } catch (e) {
    if (init.signal?.aborted || (e as Error)?.name === 'AbortError') throw new AgentError('aborted', '멈췄어요')
    throw new AgentError('network', '연결하지 못했어요')
  }
  onReceiving?.()
  if (!res.ok) throw new AgentError(toKind(res.status), `응답 ${res.status}`)
  try {
    return await res.json()
  } catch (e) {
    if (init.signal?.aborted || (e as Error)?.name === 'AbortError') throw new AgentError('aborted', '멈췄어요')
    throw new AgentError('network', '응답을 읽지 못했어요')
  }
}

const anthropicHeaders = (key: string) => ({
  'x-api-key': key,
  'anthropic-version': '2023-06-01',
  'anthropic-dangerous-direct-browser-access': 'true',
  'content-type': 'application/json',
})
const openaiHeaders = (key: string) => ({ authorization: `Bearer ${key}`, 'content-type': 'application/json' })

export function createApiAgent(provider: Provider, key: string, f: Fetch = (...a) => fetch(...a)): Agent {
  const model = MODEL_OF[provider]
  const fix = async (input: FixInput) => {
    const t0 = performance.now()
    const prompt = buildPrompt(input)
    let text = ''
    let tokens = 0
    if (provider === 'anthropic') {
      const body = { model, max_tokens: MAX_TOKENS, system: SYSTEM, messages: [{ role: 'user', content: prompt }] }
      const r = (await call(f, 'https://api.anthropic.com/v1/messages', { method: 'POST', headers: anthropicHeaders(key), body: JSON.stringify(body), signal: input.signal }, input.onReceiving)) as {
        content?: { type: string; text?: string }[]
        stop_reason?: string
        usage?: { input_tokens?: number; output_tokens?: number }
      }
      // 상한에 걸려 끊긴 응답은 코드가 반쪽이라 판으로 만들지 않는다
      if (r.stop_reason === 'max_tokens') throw new AgentError('truncated', '응답이 끊겼어요')
      text = (r.content ?? []).map((c) => (c.type === 'text' ? (c.text ?? '') : '')).join('')
      tokens = (r.usage?.input_tokens ?? 0) + (r.usage?.output_tokens ?? 0)
    } else {
      // 추론 모델은 max_tokens 대신 max_completion_tokens 를 받는다(추론 토큰 포함)
      const body = { model, max_completion_tokens: MAX_TOKENS, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }] }
      const r = (await call(f, 'https://api.openai.com/v1/chat/completions', { method: 'POST', headers: openaiHeaders(key), body: JSON.stringify(body), signal: input.signal }, input.onReceiving)) as {
        choices?: { message?: { content?: string | null }; finish_reason?: string }[]
        usage?: { total_tokens?: number }
      }
      if (r.choices?.[0]?.finish_reason === 'length') throw new AgentError('truncated', '응답이 끊겼어요')
      text = r.choices?.[0]?.message?.content ?? ''
      tokens = r.usage?.total_tokens ?? 0
    }
    return { code: extractCode(text, input.lang), model, ms: Math.round(performance.now() - t0), tokens }
  }
  const check = async (signal?: AbortSignal) => {
    if (provider === 'anthropic') await call(f, 'https://api.anthropic.com/v1/models?limit=1', { headers: anthropicHeaders(key), signal })
    else await call(f, 'https://api.openai.com/v1/models', { headers: openaiHeaders(key), signal })
  }
  return { provider, model, fix, check }
}

/** 오류 종류를 사용자 한 줄로 */
export function errorLine(kind: AgentError['kind']): string {
  switch (kind) {
    case 'bad-key':
      return '키가 맞지 않아요. 다시 확인해 주세요.'
    case 'limit':
      return '한도를 넘었어요. 잠시 뒤에 다시 해 주세요.'
    case 'truncated':
      return '응답이 길어 중간에 끊겼어요. 판을 만들지 않았어요.'
    case 'not-code':
      return '응답이 코드가 아니에요. 판을 만들지 않았어요.'
    case 'aborted':
      return '멈췄어요'
    default:
      return '연결하지 못했어요. 네트워크를 확인해 주세요.'
  }
}
