// 화면에 보이는 지킬 것 이름. 검사기(vendor)의 규칙 제목은 개발자 말이라 디자이너 말로 바꿔 보여 준다.
// 없는 id 는 원래 제목을 그대로 쓴다.
import { t, type Key } from '../i18n'
import type { Rule } from '../lint/vendor/rules/rules.ts'
import { foundWith } from '../lint/english'

const RULE_IDS = new Set(['color/token-only', 'token/exists', 'type/scale', 'space/scale', 'touch/min-44', 'contrast/aa', 'number/tabular', 'copy/button-noun', 'copy/haeyo', 'copy/hapsyo', 'copy/no-emdash', 'a11y/label'])

export const ruleTitle = (r: Pick<Rule, 'id' | 'title'>) => (RULE_IDS.has(r.id) ? t(`rule.${r.id}.title` as Key) : r.title)

// 규칙마다 「왜 지키나」 한 줄. 검사기 원문은 해요체에 개발 용어가 섞여 있어 화면에서는 이 말로 보여 준다
export const ruleWhy = (r: Pick<Rule, 'id' | 'why'>) => (RULE_IDS.has(r.id) ? t(`rule.${r.id}.why` as Key) : r.why.split(/(?<=[.요])\s/)[0])

// 어긋남 한 줄. 검사기 메시지 꼴을 알아보고 지금 언어의 사전 문장으로 바꾼다(표는 lint/english.ts, 패키지와 공용)
export const foundText = (message: string): string => foundWith(message, (k) => t(k))
