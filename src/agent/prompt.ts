// 프롬프트를 만들고 응답에서 고친 코드만 꺼내는 순수 함수.
import type { Lang } from '../lint/analyze'
import { AgentError, type FixInput, type MakeInput } from './types'

export const SYSTEM =
  '당신은 화면 코드를 디자인 규칙에 맞게 고치는 도구예요. 위반 목록의 항목만 고치고, 그 밖의 동작과 문구는 바꾸지 않아요. 답은 고친 전체 코드 하나만 코드 블록으로 줘요. 설명은 쓰지 않아요.'

export const MAKE_SYSTEM =
  '당신은 한 문장 설명으로 화면 코드를 만드는 도구예요. 주어진 디자인 규칙을 지켜 쓰고, 답은 전체 코드 하나만 코드 블록으로 줘요. 설명은 쓰지 않아요.'

export const DEFAULT_REQUEST = '남은 위반 전부 고쳐 줘'

export function buildPrompt({ code, lang, violations, rules, extra }: Pick<FixInput, 'code' | 'lang' | 'violations' | 'rules' | 'extra'>): string {
  const used = rules.filter((r) => violations.some((v) => v.ruleId === r.id))
  const ruleText = used.map((r) => `- ${r.id} (${r.severity}): ${r.summary} / 고치는 법: ${r.how}`).join('\n')
  const vioText = violations.map((v) => `- ${v.line}:${v.col} ${v.ruleId}: ${v.message} / 해당 코드: ${v.snippet.replace(/\s+/g, ' ').slice(0, 120)}`).join('\n')
  const ask = extra?.trim() ? `${DEFAULT_REQUEST}\n덧붙일 말: ${extra.trim()}` : DEFAULT_REQUEST
  return [`요청: ${ask}`, `## 규칙\n${ruleText}`, `## 위반 목록 (줄:칸)\n${vioText}`, `## 코드 (${lang === 'react' ? 'React + Tailwind, work.tsx' : 'HTML, work.html'})`, '```' + (lang === 'react' ? 'tsx' : 'html') + '\n' + code + '\n```', '고친 전체 코드만 코드 블록 하나로 답해 주세요.'].join('\n\n')
}

const looksLikeCode = (s: string, lang: Lang) => (lang === 'react' ? /<[A-Za-z]/.test(s) && /\b(export|import|function|return|const)\b/.test(s) : /<\/?[a-z][\s\S]*>/i.test(s))

/** 응답에서 코드를 꺼낸다. 코드 블록이 있으면 가장 긴 것, 없으면 글 전체가 코드처럼 보일 때만. 아니면 `not-code` */
export function extractCode(text: string, lang: Lang): string {
  const blocks = [...text.matchAll(/```[\w-]*[ \t]*\n([\s\S]*?)(?:\n```|$)/g)].map((m) => m[1].trim()).filter(Boolean)
  const best = blocks.sort((a, b) => b.length - a.length)[0] ?? (text.includes('```') ? '' : text.trim())
  if (!best || !looksLikeCode(best, lang)) throw new AgentError('not-code', '응답이 코드가 아님')
  return best
}

export function buildMakePrompt({ prompt, lang, rules, refs }: Pick<MakeInput, 'prompt' | 'lang' | 'rules' | 'refs'>): string {
  const ruleText = rules.map((r) => `- ${r.id} (${r.severity}): ${r.summary} / 지키는 법: ${r.how}`).join('\n')
  const file = lang === 'react' ? 'React + Tailwind, work.tsx. export default 함수 컴포넌트 하나' : 'HTML, work.html'
  const ref = refs?.length ? `\n참고 이미지 ${refs.length}장을 함께 보내요. 분위기와 구성만 참고하고 그대로 베끼지 않아요.` : ''
  return [`요청: ${prompt.trim()}${ref}`, `## 규칙\n${ruleText}`, `## 형식\n${file}. 처음부터 규칙을 지켜 써요.`, '전체 코드만 코드 블록 하나로 답해 주세요.'].join('\n\n')
}
