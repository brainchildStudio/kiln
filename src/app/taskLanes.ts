// 일 맡기기의 레인 호출. 실제는 사용자 키로 api 에이전트를 부르고, 개발용 스위치가 켜져 있으면 가짜 시안을 돌려준다.
// 스위치(기본 꺼짐): 콘솔에서 localStorage.setItem('kiln:fake-lanes', '1'), 걸리는 시간은 'kiln:fake-ms'(기본 3000).
import { AgentError, createApiAgent, type StyleBrief } from '../agent'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Provider } from '../store/db'
import type { Finding } from '../lint/analyze'
import type { MadeCode } from '../store/tasks'
import type { ResolvedStyle } from '../store/projects'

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

// 개발용 가짜 시안(랜딩 캡처에도 씀). Claude 쪽은 규칙을 지키고, GPT 쪽은 일부러 몇 군데 어긴다(되먹임 한 번에 고쳐진다).
// 요청 문장에 한글이 있으면 한국어 문구로 그린다
const WORDS = {
  en: { title: 'Weekly pace', sub: 'Goal 25 km', pace: 'Avg pace', dist: 'Distance', runs: 'Runs', days: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], save: 'Save goal', left: '6.4 km to go' },
  ko: { title: '이번 주 페이스', sub: '목표 25km', pace: '평균 페이스', dist: '거리', runs: '달린 날', days: ['월', '화', '수', '목', '금', '토', '일'], save: '목표 저장', left: '남은 거리 6.4km' },
}
const fakeClean = (lang: 'en' | 'ko') => {
  const w = WORDS[lang]
  return `export default function Pace() {
  const bars = [40, 12, 56, 24, 48, 72, 8]
  const days = ${JSON.stringify(w.days)}
  const r = 52
  const c = 2 * Math.PI * r
  return (
    <div style={{ background: "var(--surface-shell)", color: "var(--text-on-shell)", padding: "var(--space-6)", width: 390, minHeight: 640, display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <div>
        <p style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>${w.title}</p>
        <p style={{ fontSize: "var(--text-sm)", color: "var(--text-on-shell-muted)", margin: 0 }}>${w.sub}</p>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-6)" }}>
        <svg width="128" height="128" viewBox="0 0 128 128" aria-hidden="true">
          <circle cx="64" cy="64" r={r} fill="none" stroke="var(--surface-shell-raised)" strokeWidth="12" />
          <circle cx="64" cy="64" r={r} fill="none" stroke="var(--accent-text)" strokeWidth="12" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * 0.26} transform="rotate(-90 64 64)" />
        </svg>
        <div>
          <div className="tabular" style={{ fontSize: "var(--text-3xl)", fontWeight: 700 }}>18.6</div>
          <p style={{ fontSize: "var(--text-sm)", color: "var(--text-on-shell-muted)", margin: 0 }}>${w.left}</p>
        </div>
      </div>
      <div style={{ display: "flex", gap: "var(--space-2)", background: "var(--surface-shell-raised)", borderRadius: "var(--radius-4)", padding: "var(--space-4)" }}>
        {[["${w.pace}", "5:48"], ["${w.dist}", "18.6"], ["${w.runs}", "4"]].map(([k, v]) => (
          <div key={k} style={{ flex: 1 }}>
            <p style={{ fontSize: "var(--text-xs)", color: "var(--text-on-shell-muted)", margin: 0 }}>{k}</p>
            <p className="tabular" style={{ fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>{v}</p>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "var(--space-2)", height: 96 }}>
        {bars.map((h, i) => (
          <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "var(--space-1)" }}>
            <div style={{ width: "100%", height: h, background: "var(--accent-text)", borderRadius: "var(--radius-2)" }} />
            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-on-shell-muted)" }}>{days[i]}</span>
          </div>
        ))}
      </div>
      <button type="button" style={{ marginTop: "auto", width: "100%", minHeight: 44, border: 0, borderRadius: "var(--radius-4)", background: "var(--text-on-shell)", color: "var(--surface-shell)", fontSize: "var(--text-base)", fontWeight: 700 }}>${w.save}</button>
    </div>
  )
}
`
}
const langOf = (prompt: string) => (/[가-힣]/.test(prompt) ? 'ko' : 'en')
const fakeRough = (lang: 'en' | 'ko') => fakeClean(lang).replace('"var(--surface-shell)"', '"#0a0a0a"').replace('"var(--space-4)"', '"10px"').replace('minHeight: 44', 'minHeight: 32').replace('fontSize: "var(--text-lg)", fontWeight: 700, margin: 0 }}>', 'fontSize: 17, fontWeight: 700, margin: 0 }}>').replace('color: "var(--text-on-shell-muted)", margin: 0 }}>', 'color: "#8a8a8a", margin: 0 }}>')

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new AgentError('aborted'))
    const h = window.setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => (window.clearTimeout(h), reject(new AgentError('aborted'))))
  })

/** 프로젝트 스타일 기준(토큰, 다이얼, 검사 설정의 간격과 글자 단계)을 에이전트에게 알릴 꼴로 */
export const briefOf = (style: ResolvedStyle): StyleBrief => ({
  tokensCss: style.tokensCss,
  dials: { ...style.dials },
  spaceStep: style.lintConfig?.spaceStep,
  typeScale: style.lintConfig?.typeScale,
  typeTokens: style.lintConfig?.typeTokens,
})

/** 레인 하나로 새 코드를 만든다. keys 는 저장된 키 */
export function makeWith(keys: Partial<Record<Provider, string>>, style: ResolvedStyle) {
  return async (p: Provider, task: { prompt: string; refs: string[] }, signal?: AbortSignal): Promise<MadeCode> => {
    if (fakeLanes()) {
      const ms = Number(read(FAKE_MS)) || 3000
      await sleep(p === 'openai' ? ms + 800 : ms, signal)
      return { code: p === 'anthropic' ? fakeClean(langOf(task.prompt)) : fakeRough(langOf(task.prompt)), model: `fake-${p}`, ms, tokens: 0 }
    }
    return createApiAgent(p, keys[p]!).make({ prompt: task.prompt, lang: 'react', rules: RULES, refs: task.refs, style: briefOf(style), signal })
  }
}

/** 남은 위반을 되먹여 레인 하나로 고친다. 가짜 레인은 깨끗한 시안을 돌려준다 */
export function fixWith(keys: Partial<Record<Provider, string>>, style: ResolvedStyle) {
  return async (p: Provider, task: { prompt: string }, code: string, findings: Finding[], signal?: AbortSignal): Promise<MadeCode> => {
    if (fakeLanes()) {
      const ms = Number(read(FAKE_MS)) || 3000
      await sleep(ms, signal)
      return { code: fakeClean(langOf(task.prompt)), model: `fake-${p}`, ms, tokens: 0 }
    }
    return createApiAgent(p, keys[p]!).fix({ code, lang: 'react', violations: findings, rules: RULES, extra: `처음 요청: ${task.prompt}`, style: briefOf(style), signal })
  }
}
