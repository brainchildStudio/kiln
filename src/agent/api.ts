// `api` 구현: 브라우저에서 사용자 키로 직접 부른다. SDK 없이 fetch 만 쓴다.
import { t } from '../i18n'
import { MODEL_OF } from './models'
import { buildMakePrompt, buildPrompt, extractCode, MAKE_SYSTEM, SYSTEM } from './prompt'
import { AgentError, type Agent, type FixInput, type FixOutput, type MakeInput, type Provider } from './types'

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
    if (init.signal?.aborted || (e as Error)?.name === 'AbortError') throw new AgentError('aborted', '멈춤')
    throw new AgentError('network', '연결하지 못함')
  }
  onReceiving?.()
  if (!res.ok) throw new AgentError(toKind(res.status), `응답 ${res.status}`)
  try {
    return await res.json()
  } catch (e) {
    if (init.signal?.aborted || (e as Error)?.name === 'AbortError') throw new AgentError('aborted', '멈춤')
    throw new AgentError('network', '응답을 읽지 못함')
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
  /** 한 번 묻고 글과 토큰 수를 받는다. images 는 data URL */
  const ask = async (system: string, prompt: string, images: string[], input: { signal?: AbortSignal; onReceiving?: () => void }) => {
    let text = ''
    let tokens = 0
    if (provider === 'anthropic') {
      const parts = images.flatMap((u) => {
        const m = u.match(/^data:(image\/[\w+.-]+);base64,(.+)$/)
        return m ? [{ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } }] : []
      })
      const body = { model, max_tokens: MAX_TOKENS, system, messages: [{ role: 'user', content: [...parts, { type: 'text', text: prompt }] }] }
      const r = (await call(f, 'https://api.anthropic.com/v1/messages', { method: 'POST', headers: anthropicHeaders(key), body: JSON.stringify(body), signal: input.signal }, input.onReceiving)) as {
        content?: { type: string; text?: string }[]
        stop_reason?: string
        usage?: { input_tokens?: number; output_tokens?: number }
      }
      // 상한에 걸려 끊긴 응답은 코드가 반쪽이라 판으로 만들지 않는다
      if (r.stop_reason === 'max_tokens') throw new AgentError('truncated', '응답이 끊김')
      text = (r.content ?? []).map((c) => (c.type === 'text' ? (c.text ?? '') : '')).join('')
      tokens = (r.usage?.input_tokens ?? 0) + (r.usage?.output_tokens ?? 0)
    } else {
      const content = images.length ? [...images.map((u) => ({ type: 'image_url', image_url: { url: u } })), { type: 'text', text: prompt }] : prompt
      // 추론 모델은 max_tokens 대신 max_completion_tokens 를 받는다(추론 토큰 포함)
      const body = { model, max_completion_tokens: MAX_TOKENS, messages: [{ role: 'system', content: system }, { role: 'user', content }] }
      const r = (await call(f, 'https://api.openai.com/v1/chat/completions', { method: 'POST', headers: openaiHeaders(key), body: JSON.stringify(body), signal: input.signal }, input.onReceiving)) as {
        choices?: { message?: { content?: string | null }; finish_reason?: string }[]
        usage?: { total_tokens?: number }
      }
      if (r.choices?.[0]?.finish_reason === 'length') throw new AgentError('truncated', '응답이 끊김')
      text = r.choices?.[0]?.message?.content ?? ''
      tokens = r.usage?.total_tokens ?? 0
    }
    return { text, tokens }
  }
  const fix = async (input: FixInput): Promise<FixOutput> => {
    const t0 = performance.now()
    const { text, tokens } = await ask(SYSTEM, buildPrompt(input), [], input)
    return { code: extractCode(text, input.lang), model, ms: Math.round(performance.now() - t0), tokens }
  }
  const make = async (input: MakeInput): Promise<FixOutput> => {
    const t0 = performance.now()
    const { text, tokens } = await ask(MAKE_SYSTEM, buildMakePrompt(input), input.refs ?? [], input)
    return { code: extractCode(text, input.lang), model, ms: Math.round(performance.now() - t0), tokens }
  }
  const check = async (signal?: AbortSignal) => {
    if (provider === 'anthropic') await call(f, 'https://api.anthropic.com/v1/models?limit=1', { headers: anthropicHeaders(key), signal })
    else await call(f, 'https://api.openai.com/v1/models', { headers: openaiHeaders(key), signal })
  }
  return { provider, model, fix, make, check }
}

/** 오류 종류를 사용자 한 줄로 */
export function errorLine(kind: AgentError['kind']): string {
  switch (kind) {
    case 'bad-key':
      return t('err.badKey')
    case 'limit':
      return t('err.limit')
    case 'truncated':
      return t('err.truncated')
    case 'not-code':
      return t('err.notCode')
    case 'aborted':
      return t('err.aborted')
    default:
      return t('err.network')
  }
}
