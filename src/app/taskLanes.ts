// 일 맡기기의 레인 호출. 실제는 사용자 키로 api 에이전트를 부르고, 개발용 스위치가 켜져 있으면 가짜 시안을 돌려준다.
// 스위치(기본 꺼짐): 콘솔에서 localStorage.setItem('kiln:fake-lanes', '1'), 걸리는 시간은 'kiln:fake-ms'(기본 3000).
import { createApiAgent } from '../agent'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Provider } from '../store/db'
import type { Finding } from '../lint/analyze'
import type { MadeCode } from '../store/tasks'

const FAKE_KEY = 'kiln:fake-lanes'
const FAKE_MS = 'kiln:fake-ms'

const read = (k: string) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
export const fakeLanes = () => read(FAKE_KEY) === '1'

// 개발용 가짜 시안. Claude 쪽은 규칙을 지키고, GPT 쪽은 일부러 몇 군데 어긴다(되먹임 한 번에 고쳐진다)
const FAKE_CLEAN = `export default function Pace() {
  const bars = [40, 12, 56, 24, 48, 72, 8]
  return (
    <div style={{ background: "var(--surface-canvas)", color: "var(--text-default)", padding: "var(--space-4)", width: 390 }}>
      <p style={{ fontSize: "var(--text-sm)", color: "var(--text-muted)", margin: 0 }}>Weekly pace</p>
      <div className="tabular" style={{ fontSize: "var(--text-3xl)", fontWeight: 700, margin: "var(--space-3) 0" }}>5:48</div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "var(--space-2)", height: 80 }}>
        {bars.map((h, i) => (
          <div key={i} style={{ flex: 1, height: h, background: "var(--accent-default)", borderRadius: "var(--radius-2)" }} />
        ))}
      </div>
      <button type="button" style={{ marginTop: "var(--space-4)", width: "100%", minHeight: 44, border: 0, borderRadius: "var(--radius-3)", background: "var(--accent-default)", color: "var(--accent-on)", fontSize: "var(--text-base)" }}>Save</button>
    </div>
  )
}
`
const FAKE_ROUGH = FAKE_CLEAN.replace('"var(--surface-canvas)"', '"#0a0a0a"').replace('"var(--space-4)"', '"10px"').replace('minHeight: 44', 'minHeight: 32')

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const h = window.setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => (window.clearTimeout(h), reject(new Error('aborted'))))
  })

/** 레인 하나로 새 코드를 만든다. keys 는 저장된 키 */
export function makeWith(keys: Partial<Record<Provider, string>>) {
  return async (p: Provider, task: { prompt: string; refs: string[] }): Promise<MadeCode> => {
    if (fakeLanes()) {
      const ms = Number(read(FAKE_MS)) || 3000
      await sleep(p === 'openai' ? ms + 800 : ms)
      return { code: p === 'anthropic' ? FAKE_CLEAN : FAKE_ROUGH, model: `fake-${p}`, ms, tokens: 0 }
    }
    return createApiAgent(p, keys[p]!).make({ prompt: task.prompt, lang: 'react', rules: RULES, refs: task.refs })
  }
}

/** 남은 위반을 되먹여 레인 하나로 고친다. 가짜 레인은 깨끗한 시안을 돌려준다 */
export function fixWith(keys: Partial<Record<Provider, string>>) {
  return async (p: Provider, task: { prompt: string }, code: string, findings: Finding[]): Promise<MadeCode> => {
    if (fakeLanes()) {
      const ms = Number(read(FAKE_MS)) || 3000
      await sleep(ms)
      return { code: FAKE_CLEAN, model: `fake-${p}`, ms, tokens: 0 }
    }
    return createApiAgent(p, keys[p]!).fix({ code, lang: 'react', violations: findings, rules: RULES, extra: `처음 요청: ${task.prompt}` })
  }
}
