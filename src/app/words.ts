// 화면에 보이는 지킬 것 이름. 검사기(vendor)의 규칙 제목은 개발자 말이라 디자이너 말로 바꿔 보여 준다.
// 없는 id 는 원래 제목을 그대로 쓴다.
import { t, type Key } from '../i18n'
import type { Rule } from '../lint/vendor/rules/rules.ts'

const RULE_IDS = new Set(['color/token-only', 'token/exists', 'type/scale', 'space/scale', 'touch/min-44', 'contrast/aa', 'number/tabular', 'copy/button-noun', 'copy/haeyo', 'copy/hapsyo', 'copy/no-emdash', 'a11y/label'])

export const ruleTitle = (r: Pick<Rule, 'id' | 'title'>) => (RULE_IDS.has(r.id) ? t(`rule.${r.id}.title` as Key) : r.title)

// 규칙마다 「왜 지키나」 한 줄. 검사기 원문은 해요체에 개발 용어가 섞여 있어 화면에서는 이 말로 보여 준다
export const ruleWhy = (r: Pick<Rule, 'id' | 'why'>) => (RULE_IDS.has(r.id) ? t(`rule.${r.id}.why` as Key) : r.why.split(/(?<=[.요])\s/)[0])

// 어긋남 한 줄. 검사기(vendor) 메시지 꼴을 알아보고 사전의 문장으로 바꾼다. 모르는 꼴은 원문 그대로
const FOUND: [RegExp, Key][] = [
  [/^색 값 (.+) 을 코드에 직접 썼어요$/, 'found.0'],
  [/^글자 크기 ([\d.]+)px 는 ([\d.]+)px 미만이라 읽을 수 없어요$/, 'found.1'],
  [/^글자 크기 ([\d.]+)px 는 타입 단계\((.+)\)에 없어요$/, 'found.2'],
  [/^간격 (?:\S+\()?([\d.]+)px\)? ?는 (\d+)의 배수가 아니에요$/, 'found.3'],
  [/^버튼 문구 「(.+)」가 「~하기」 꼴이에요$/, 'found.4'],
  [/^설명 문장 「(.+)」이 (해요체|합쇼체)가 아니에요$/, 'found.5'],
  [/^긴 줄표\(U\+2014\)를 썼어요$/, 'found.6'],
  [/^(\S+) 는 토큰 CSS 에 없는 이름이에요.*$/, 'found.7'],
  [/^.*의 (?:눈에 보이는 )?높이가 ([\d.]+)px 예요 \(44px 미만\)$/, 'found.8'],
  [/^글자가 없는 버튼 .*이 없어요$/, 'found.9'],
  [/^입력 요소 .* 이름이 없어요.*$/, 'found.10'],
  [/^글자 (.+) 와 바탕 (.+) 의 대비가 ([\d.]+):1 이에요 \((어두운|밝은) 모드, 기준 4\.5:1\)$/, 'found.11'],
  [/^바뀌는 숫자를 보여 주는 .*가 아니에요$/, 'found.12'],
]

// 메시지에서 뽑은 말 중 사전을 거쳐야 하는 것
const ARG: Record<string, Key> = { 어두운: 'words.dark', 밝은: 'words.light', 해요체: 'words.haeyo', 합쇼체: 'words.hapsyo' }

export function foundText(message: string): string {
  const hit = FOUND.find(([re]) => re.test(message))
  if (!hit) return message
  const tpl = t(hit[1])
  return message.replace(hit[0], (...m: string[]) => tpl.replace(/\$(\d)/g, (_, i: string) => (ARG[m[+i]] ? t(ARG[m[+i]]) : m[+i])))
}
