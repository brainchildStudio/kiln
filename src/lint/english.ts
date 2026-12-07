// 검사기(vendor) 문구를 영어로. 검사기는 다른 프로젝트 사본이라 한국어 문구를 고치지 않고 꼴을 알아봐 바꾼다.
// 앱 화면(words.ts)과 CLI·MCP 패키지가 같은 표를 쓴다. React 와 언어 상태에 기대지 않는다(패키지에서도 돈다).
// 모르는 꼴은 원문 그대로 둔다. 「」 안은 사용자의 코드에서 온 글이라 옮기지 않는다.
import { en } from '../i18n/en'
import type { Key } from '../i18n'

/** 어긋남 한 줄의 꼴과 사전 키(앱 화면과 공용). $1 $2 는 사전 문장에서 채운다 */
export const FOUND: [RegExp, Key][] = [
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

/** 메시지에서 뽑은 말 중 사전을 거쳐야 하는 것 */
export const FOUND_ARG: Record<string, Key> = { 어두운: 'words.dark', 밝은: 'words.light', 해요체: 'words.haeyo', 합쇼체: 'words.hapsyo' }

/** 어긋남 한 줄을 주어진 사전으로. 사전 찾기(lookup)를 받아 앱(언어 상태)과 패키지(영어 고정)가 함께 쓴다 */
export function foundWith(message: string, lookup: (k: Key) => string): string {
  const hit = FOUND.find(([re]) => re.test(message))
  if (!hit) return message
  const tpl = lookup(hit[1])
  return message.replace(hit[0], (...m: string[]) => tpl.replace(/\$(\d)/g, (_, i: string) => (FOUND_ARG[m[+i]] ? lookup(FOUND_ARG[m[+i]]) : m[+i])))
}

const EN = en as Record<Key, string>
export const messageEn = (message: string) => foundWith(message, (k) => EN[k])

type HowRule = [RegExp, (m: RegExpExecArray) => string]
const DECOR = '`// ds-decor: reason`'

/** 고칠 방법(how) 문구. 화면에는 나오지 않고 CLI·MCP 가 낸다 */
const HOW: HowRule[] = [
  [/^(.+) 로 바꿔요 \((.+), 거리 ([\d.]+)\)$/, (m) => `Use ${m[1]} (${m[2]}, distance ${m[3]})`],
  [/^알파가 있는 색은 토큰으로 바로 옮길 수 없어요/, () => `A color with alpha can't map straight to a token. Use the shadow or scrim tokens (\`--shadow-*\`, \`--scrim\`), or mark decoration with ${DECOR}.`],
  [/^쓰임에 맞는 토큰을 골라 `var\(--\.\.\.\)` 로 바꿔요\.?$/, () => 'Pick the token that fits the use and write `var(--...)`.'],
  [/^가장 가까운 토큰 (\S+?)\((.+?)\)도 색이 많이 달라요/, (m) => `The nearest token ${m[1]} (${m[2]}) is still far off. If this color is new, add a token first; otherwise pick the token that fits the use.`],
  [/^(\S+?)\((.+?)\) 로 바꾸거나, 장식이면/, (m) => `Use ${m[1]} (${m[2]}), or mark decoration with ${DECOR}.`],
  [/^(-?[\d.]+)px(?:\((.+)\))? 로 바꿔요$/, (m) => `Change to ${m[1]}px${m[2] ? ` (${m[2]})` : ''}`],
  [/^「(.+)」으로 바꿔요$/, (m) => `Change to 「${m[1]}」`],
  [/^동작을 명사로 줄여요\. 예: 「(.+)」$/, (m) => `Shorten the action to a noun, e.g. 「${m[1]}」`],
  [/^쉼표, 하이픈, 괄호로 바꿔요$/, () => 'Use a comma, hyphen or parentheses instead'],
  [/^이름이 가장 가까운 토큰은 var\((.+?)\) 예요/, (m) => `The closest token name is var(${m[1]}). Check it fits the use, then switch.`],
  [/^토큰 CSS 에 있는 이름으로 바꿔요$/, () => 'Use a name that exists in the token CSS'],
  [/^(\S+) 를 var\(--touch-min\)\(44px\) 이상으로 올리거나/, (m) => `Raise ${m[1]} to var(--touch-min) (44px) or more, or keep the visible size and extend the hit area with ::after`],
  [/^높이를 `min-h-11` 로 올리거나/, () => 'Raise the height with `min-h-11`, or keep the visible size and widen only the hit area with `hit-44`'],
  [/^`hit-44` 를 className 에 더해/, () => 'Add `hit-44` to className to widen the hit area to 44px'],
  [/^버튼이 하는 일을 명사로 `aria-label` 에 적어요/, () => 'Name what the button does in `aria-label`, e.g. aria-label="Copy link"'],
  [/^`aria-label` 을 달거나 <label htmlFor> 와 `id` 로 이어요/, () => 'Add `aria-label`, or connect a <label htmlFor> to the input `id`, e.g. aria-label="Memo"'],
  [/^글자를 (.+) 쯤으로 바꾸거나 토큰\(--text-muted 등\)을 써요$/, (m) => `Change the text to about ${m[1]}, or use a token such as --text-muted`],
  [/^`tabular` 클래스를 더해요$/, () => 'Add the `tabular` class'],
]

/** 말투 규칙(한국어 문장 끝)은 고칠 말이 한국어라 규칙마다 영어 설명으로 */
const HOW_BY_RULE: Record<string, string> = {
  'copy/haeyo': 'End the sentence in the polite 해요 form (for example ~해요, ~예요)',
  'copy/hapsyo': 'End the sentence in the formal 합니다 form (for example ~합니다, ~입니다)',
}

export function howEn(how: string, ruleId?: string): string {
  if (!how) return how
  for (const [re, make] of HOW) {
    const m = re.exec(how)
    if (m) return make(m)
  }
  return (ruleId && HOW_BY_RULE[ruleId]) || how
}

/** 「」 밖에 한글이 남았는지(시험용) */
export const hasKoreanOutsideQuotes = (s: string) => /[가-힣]/.test(s.replace(/「[^」]*」/g, '').replace(/"[^"]*"/g, '').replace(/해요|합니다|~해요, ~예요|~합니다, ~입니다/g, ''))
