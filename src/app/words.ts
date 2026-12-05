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

// 규칙마다 「왜 지키나」 한 줄. 검사기 원문은 해요체에 개발 용어가 섞여 있어 화면에서는 이 말로 보여 준다
const WHY: Record<string, string> = {
  'color/token-only': '코드에 박힌 색은 다크 모드와 테마를 바꿀 때 혼자 남음',
  'token/exists': '없는 이름은 오류 없이 빈 값이 되어 색이나 크기가 사라짐',
  'type/scale': '크기가 제각각이면 위계가 흐려짐',
  'space/scale': '4px 격자를 벗어난 간격은 화면이 쌓일수록 줄이 어긋남',
  'touch/min-44': '작은 버튼은 잘못 눌리기 쉬움',
  'contrast/aa': '연한 글자는 밝은 곳에서 읽히지 않음',
  'number/tabular': '숫자 폭이 제각각이면 값이 바뀔 때 글자가 좌우로 흔들림',
  'copy/button-noun': '버튼은 짧을수록 빨리 읽힘',
  'copy/haeyo': '한 말투로 맞추면 한 사람이 쓴 화면처럼 읽힘',
  'copy/hapsyo': '한 말투로 맞추면 한 사람이 쓴 화면처럼 읽힘',
  'copy/no-emdash': '긴 줄표는 기계가 쓴 글처럼 보이게 함',
  'a11y/label': '이름이 없으면 화면 낭독기가 「버튼」이라고만 읽음',
}

export const ruleWhy = (r: Pick<Rule, 'id' | 'why'>) => WHY[r.id] ?? r.why.split(/(?<=[.요])\s/)[0]

// 어긋남 한 줄. 검사기 메시지 꼴을 알아보고 명사형 디자이너 말로 바꾼다. 모르는 꼴은 원문 그대로
const FOUND: [RegExp, string][] = [
  [/^색 값 (.+) 을 코드에 직접 썼어요$/, '기준에 없는 색 $1'],
  [/^글자 크기 ([\d.]+)px 는 ([\d.]+)px 미만이라 읽을 수 없어요$/, '글자 크기 $1px, $2px 미만이라 읽기 어려움'],
  [/^글자 크기 ([\d.]+)px 는 타입 단계\((.+)\)에 없어요$/, '글자 크기 $1px, 정해진 단계($2) 밖'],
  [/^간격 (?:\S+\()?([\d.]+)px\)? ?는 (\d+)의 배수가 아니에요$/, '간격 $1px, $2의 배수 아님'],
  [/^버튼 문구 「(.+)」가 「~하기」 꼴이에요$/, '버튼 문구 「$1」, 「~하기」 꼴'],
  [/^설명 문장 「(.+)」이 (해요체|합쇼체)가 아니에요$/, '설명 문장 「$1」, $2 아님'],
  [/^긴 줄표\(U\+2014\)를 썼어요$/, '긴 줄표 사용'],
  [/^(\S+) 는 토큰 CSS 에 없는 이름이에요.*$/, '기준에 없는 이름 $1. 색이나 크기가 비어 사라질 수 있음'],
  [/^.*의 (?:눈에 보이는 )?높이가 ([\d.]+)px 예요 \(44px 미만\)$/, '누르는 곳 높이 $1px, 44px 미만'],
  [/^글자가 없는 버튼 .*이 없어요$/, '글자 없는 버튼에 이름 없음'],
  [/^입력 요소 .* 이름이 없어요.*$/, '입력창에 이름 없음(안내 글자는 이름이 아님)'],
  [/^글자 (.+) 와 바탕 (.+) 의 대비가 ([\d.]+):1 이에요 \((어두운|밝은) 모드, 기준 4\.5:1\)$/, '글자 $1, 바탕 $2 대비 $3:1. 기준 4.5:1 미만($4 모드)'],
  [/^바뀌는 숫자를 보여 주는 .*가 아니에요$/, '바뀌는 숫자의 폭이 고정되지 않음'],
]

export function foundText(message: string): string {
  const hit = FOUND.find(([re]) => re.test(message))
  return hit ? message.replace(hit[0], hit[1]) : message
}
