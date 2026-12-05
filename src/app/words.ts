// 화면에 보이는 지킬 것 이름. 검사기(vendor)의 규칙 제목은 개발자 말이라 디자이너 말로 바꿔 보여 준다.
// 없는 id 는 원래 제목을 그대로 쓴다.
import type { Rule } from '../lint/vendor/rules/rules.ts'

const TITLE: Record<string, string> = {
  'color/token-only': '기준에 없는 색 쓰지 않기',
  'token/exists': '기준에 없는 이름 쓰지 않기',
  'type/scale': '글자 크기는 정해진 단계만',
  'space/scale': '간격은 4의 배수 단계만',
  'touch/min-44': '누르는 곳은 44px 이상',
  'contrast/aa': '글자와 배경 대비 4.5:1',
  'number/tabular': '바뀌는 숫자는 폭 고정',
  'copy/button-noun': '버튼 문구는 명사형',
  'copy/haeyo': '설명 문장은 해요체',
  'copy/hapsyo': '설명 문장은 합쇼체',
  'copy/no-emdash': '긴 줄표 쓰지 않기',
  'a11y/label': '아이콘 버튼과 입력창에 이름 달기',
}

export const ruleTitle = (r: Pick<Rule, 'id' | 'title'>) => TITLE[r.id] ?? r.title
