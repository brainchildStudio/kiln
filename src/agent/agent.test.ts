import { describe, expect, test, vi } from 'vitest'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Finding } from '../lint/analyze'
import { createApiAgent } from './api'
import { ANTHROPIC_MODEL } from './models'
import { buildMakePrompt, buildPrompt, extractCode } from './prompt'
import { AgentError } from './types'

const finding: Finding = { n: 1, ruleId: RULES[0].id, severity: 'error', message: '색이 토큰이 아니에요', how: '', line: 3, col: 5, snippet: '<div className="bg-[#fff]">', fixable: false, el: null }
const input = { code: 'export default function A() { return <div className="bg-[#fff]" /> }', lang: 'react' as const, violations: [finding], rules: RULES }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

describe('프롬프트', () => {
  test('규칙, 위반, 코드, 덧붙일 말이 들어간다', () => {
    const p = buildPrompt({ ...input, extra: '버튼은 그대로' })
    expect(p).toContain(RULES[0].id)
    expect(p).toContain('3:5')
    expect(p).toContain(input.code)
    expect(p).toContain('덧붙일 말: 버튼은 그대로')
    expect(p).not.toContain(RULES[1].id)
  })
  test('덧붙일 말이 없으면 기본 문장만', () => {
    expect(buildPrompt(input)).not.toContain('덧붙일 말')
  })
})

describe('스타일 기준', () => {
  test('만들기와 고치기 프롬프트에 토큰, 다이얼, 검사 설정 값이 들어간다', () => {
    const style = { tokensCss: '/* 주석 */\n:root {\n  --space-1: 4px;\n  --accent-500: #00a061;\n}\n:root[data-theme="dark"] {\n  --accent-500: #111;\n}', dials: { hue: 150, radius: 8 }, spaceStep: 5, typeScale: [12, 14], typeTokens: { '12': '--text-xs' } }
    for (const p of [buildMakePrompt({ prompt: '화면', lang: 'react', rules: RULES, style }), buildPrompt({ ...input, style })]) {
      expect(p).toContain('--accent-500: #00a061')
      expect(p).not.toContain('#111')
      expect(p).not.toContain('/* 주석')
      expect(p).toContain('hue 150, radius 8')
      expect(p).toContain('5px 단위')
      expect(p).toContain('12, 14')
      expect(p).toContain('12px --text-xs')
    }
    expect(buildMakePrompt({ prompt: '화면', lang: 'react', rules: RULES })).not.toContain('스타일 기준')
  })
})

describe('코드 꺼내기', () => {
  test('코드 블록이 있으면 그 안', () => {
    expect(extractCode('고쳤어요\n```tsx\nexport const A = () => <div />\n```\n끝', 'react')).toBe('export const A = () => <div />')
  })
  test('블록이 여럿이면 가장 긴 것', () => {
    expect(extractCode('```\n<b/>\n```\n```html\n<div><p>긴 것</p></div>\n```', 'html')).toBe('<div><p>긴 것</p></div>')
  })
  test('닫는 펜스가 없어도 열린 뒤를 쓴다', () => {
    expect(extractCode('```html\n<p>hi</p>', 'html')).toBe('<p>hi</p>')
  })
  test('블록 없이 코드만 와도 받는다', () => {
    expect(extractCode('<main><h1>a</h1></main>', 'html')).toBe('<main><h1>a</h1></main>')
  })
  test('코드가 아니면 not-code', () => {
    for (const t of ['죄송하지만 고칠 수 없어요.', '```\n```', '```text\n그냥 글이에요\n```', '']) {
      expect(() => extractCode(t, 'react')).toThrowError(expect.objectContaining({ kind: 'not-code' }))
    }
  })
})

describe('Anthropic 어댑터', () => {
  test('헤더와 본문, 응답 해석', async () => {
    const f = vi.fn(async () => json({ content: [{ type: 'text', text: '```tsx\nexport const A = () => <div />\n```' }], usage: { input_tokens: 100, output_tokens: 40 } }))
    const onReceiving = vi.fn()
    const out = await createApiAgent('anthropic', 'sk-ant-x', f as never).fix({ ...input, onReceiving })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect((init.headers as Record<string, string>)['anthropic-dangerous-direct-browser-access']).toBe('true')
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('sk-ant-x')
    expect(JSON.parse(init.body as string).model).toBe(ANTHROPIC_MODEL)
    expect(out).toMatchObject({ code: 'export const A = () => <div />', model: ANTHROPIC_MODEL, tokens: 140 })
    expect(onReceiving).toHaveBeenCalledOnce()
  })
  test('오류 종류: 401 bad-key, 429 rate-limit, 400 bad-request, 5xx server, 코드 아님', async () => {
    const run = (res: () => Response) => createApiAgent('anthropic', 'k', (async () => res()) as never, 1).fix(input)
    await expect(run(() => json({}, 401))).rejects.toMatchObject({ kind: 'bad-key' })
    await expect(run(() => json({}, 403))).rejects.toMatchObject({ kind: 'bad-key' })
    await expect(run(() => json({}, 429))).rejects.toMatchObject({ kind: 'rate-limit' })
    for (const code of [400, 404, 413]) await expect(run(() => json({}, code))).rejects.toMatchObject({ kind: 'bad-request' })
    for (const code of [500, 503, 529]) await expect(run(() => json({}, code))).rejects.toMatchObject({ kind: 'server' })
    await expect(run(() => json({ content: [{ type: 'text', text: '못 고쳐요' }] }))).rejects.toBeInstanceOf(AgentError)
    await expect(createApiAgent('anthropic', 'k', (async () => Promise.reject(new TypeError('x'))) as never).fix(input)).rejects.toMatchObject({ kind: 'network' })
  })
  test('429, 529, 5xx 는 지수 백오프로 두 번까지 다시 하고, 그 뒤에 성공하면 받는다', async () => {
    const ok = () => json({ content: [{ type: 'text', text: '```tsx\nexport const A = () => <div />\n```' }] })
    const seq = [429, 529, 200]
    const f = vi.fn(async () => (seq.shift() === 200 ? ok() : json({}, seq.length === 1 ? 529 : 429)))
    const out = await createApiAgent('anthropic', 'k', f as never, 1).fix(input)
    expect(out.code).toContain('export const A')
    expect(f).toHaveBeenCalledTimes(3)
  })
  test('재시도는 두 번까지, 계속 실패하면 마지막 오류', async () => {
    const f = vi.fn(async () => json({}, 503))
    await expect(createApiAgent('anthropic', 'k', f as never, 1).fix(input)).rejects.toMatchObject({ kind: 'server' })
    expect(f).toHaveBeenCalledTimes(3)
  })
  test('키와 요청 문제는 다시 하지 않는다', async () => {
    for (const code of [401, 400, 404, 413]) {
      const f = vi.fn(async () => json({}, code))
      await expect(createApiAgent('anthropic', 'k', f as never, 1).fix(input)).rejects.toBeInstanceOf(AgentError)
      expect(f).toHaveBeenCalledTimes(1)
    }
  })
  test('대기 중에 멈추면 aborted', async () => {
    const ac = new AbortController()
    const f = vi.fn(async () => json({}, 429))
    const p = createApiAgent('anthropic', 'k', f as never, 60_000).fix({ ...input, signal: ac.signal })
    setTimeout(() => ac.abort(), 5)
    await expect(p).rejects.toMatchObject({ kind: 'aborted' })
    expect(f).toHaveBeenCalledTimes(1)
  })
  test('참고 이미지는 png, jpeg, gif, webp 만 보낸다', async () => {
    const f = vi.fn(async () => json({ content: [{ type: 'text', text: '```tsx\nexport const A = () => <div />\n```' }] }))
    const imgs = ['data:image/png;base64,AAAA', 'data:image/svg+xml;base64,BBBB', 'data:image/bmp;base64,CCCC', 'data:image/webp;base64,DDDD']
    await createApiAgent('anthropic', 'k', f as never).make({ prompt: '화면', lang: 'react', rules: RULES, refs: imgs })
    const body = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(body.messages[0].content.filter((c: { type: string }) => c.type === 'image').map((c: { source: { media_type: string } }) => c.source.media_type)).toEqual(['image/png', 'image/webp'])
  })
  test('상한에 걸려 끊기면 truncated', async () => {
    const f = async () => json({ content: [{ type: 'text', text: '```tsx\nexport const A = () => <div' }], stop_reason: 'max_tokens' })
    await expect(createApiAgent('anthropic', 'k', f as never).fix(input)).rejects.toMatchObject({ kind: 'truncated' })
  })
  test('멈추면 aborted', async () => {
    const ac = new AbortController()
    const f = (_u: string, init: RequestInit) => new Promise<Response>((_, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('a', 'AbortError'))))
    const p = createApiAgent('anthropic', 'k', f as never).fix({ ...input, signal: ac.signal })
    ac.abort()
    await expect(p).rejects.toMatchObject({ kind: 'aborted' })
  })
  test('연결 확인은 모델 목록', async () => {
    const f = vi.fn(async () => json({ data: [] }))
    await createApiAgent('anthropic', 'k', f as never).check()
    expect((f.mock.calls[0] as unknown as [string])[0]).toContain('/v1/models')
    await expect(createApiAgent('anthropic', 'k', (async () => json({}, 401)) as never).check()).rejects.toMatchObject({ kind: 'bad-key' })
  })
})

describe('OpenAI 어댑터', () => {
  test('Bearer 키, chat completions, 토큰 합계', async () => {
    const f = vi.fn(async () => json({ choices: [{ message: { content: '```html\n<p>hi</p>\n```' } }], usage: { total_tokens: 77 } }))
    const out = await createApiAgent('openai', 'sk-o', f as never).fix({ ...input, lang: 'html' })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.openai.com/v1/chat/completions')
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer sk-o')
    expect(out).toMatchObject({ code: '<p>hi</p>', tokens: 77 })
  })
  test('토큰 상한을 보내고, 길이로 끊기면 truncated', async () => {
    const f = vi.fn(async () => json({ choices: [{ message: { content: '```html\n<p>' }, finish_reason: 'length' }] }))
    await expect(createApiAgent('openai', 'k', f as never).fix(input)).rejects.toMatchObject({ kind: 'truncated' })
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string).max_completion_tokens).toBeGreaterThan(0)
  })
  test('429 는 rate-limit', async () => {
    await expect(createApiAgent('openai', 'k', (async () => json({}, 429)) as never, 1).fix(input)).rejects.toMatchObject({ kind: 'rate-limit' })
  })
})
