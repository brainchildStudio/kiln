import { describe, expect, it } from 'vitest'
import { analyze } from '../lint/analyze'
import { foundText, ruleWhy } from './words'
import { RULES } from '../lint/vendor/rules/rules'
import { parseSync } from 'oxc-parser'
import { host } from '../lint/vendor/tools/ds-lint/host.ts'
import example from '../lint/vendor/transfer-confirm.example.tsx?raw'

host.parse = parseSync as never

describe('검사기 문구를 디자이너 말로', () => {
  const cases: [string, string][] = [
    ['색 값 #bbbbbb 을 코드에 직접 썼어요', '스타일 기준에 없는 색 #bbbbbb'],
    ['글자 크기 11px 는 12px 미만이라 읽을 수 없어요', '글자 11px, 너무 작아 읽기 어려움(12px 이상 권장)'],
    ['글자 크기 15px 는 타입 단계(12, 14, 16)에 없어요', '글자 15px, 정해진 크기(12, 14, 16)에 없음'],
    ['간격 6px 는 4의 배수가 아니에요', '간격 6px, 4 단위에 맞지 않음'],
    ['간격 p-[10px](10px)는 4의 배수가 아니에요', '간격 10px, 4 단위에 맞지 않음'],
    ['버튼 문구 「송금하기」가 「~하기」 꼴이에요', '버튼 문구 「송금하기」, 「~하기」 대신 명사로 쓰기'],
    ['설명 문장 「도착합니다」이 해요체가 아니에요', '설명 문장 「도착합니다」, 말투가 해요체 아님'],
    ['긴 줄표(U+2014)를 썼어요', '긴 줄표 사용'],
    ['--accent 는 토큰 CSS 에 없는 이름이에요. 값이 비어서 색이나 크기가 사라질 수 있어요', '스타일 기준에 없는 이름 --accent, 색이나 크기가 비어 보일 수 있음'],
    ['누르는 요소 <button> 의 높이가 32px 예요 (44px 미만)', '누르는 곳 높이 32px, 44px 이상이어야 함'],
    ['Button(size=sm) 의 눈에 보이는 높이가 32px 예요 (44px 미만)', '누르는 곳 높이 32px, 44px 이상이어야 함'],
    ['글자가 없는 버튼 <button> 에 이름(aria-label)이 없어요', '글자 없는 버튼에 이름 달기'],
    ['입력 요소 <input> 에 이름이 없어요 (placeholder 는 이름이 아니에요)', '입력창에 이름 달기(안내 글자는 이름이 아님)'],
    ['글자 #bbbbbb 와 바탕 #ffffff 의 대비가 1.92:1 이에요 (밝은 모드, 기준 4.5:1)', '글자 #bbbbbb, 바탕 #ffffff의 대비 1.92:1, 읽기 어려움(밝은 모드, 4.5:1 이상이어야 함)'],
    ['바뀌는 숫자를 보여 주는 <span> 가 고정폭 숫자(tabular-nums)가 아니에요', '바뀌는 숫자의 폭이 고정되지 않음'],
  ]
  it.each(cases)('%s', (from, to) => expect(foundText(from)).toBe(to))
  it('모르는 꼴은 원문 그대로', () => expect(foundText('새 메시지')).toBe('새 메시지'))
  it('규칙마다 왜 지키나가 명사형', () => {
    for (const r of RULES) expect(ruleWhy(r)).not.toMatch(/요\.?$/)
  })
  it('예시 화면의 어긋남이 모두 바뀜', () => {
    const found = analyze('react', example).findings
    expect(found.length).toBeGreaterThan(5)
    const left = found.map((f) => foundText(f.message)).filter((t) => /요\)?$|요\./.test(t))
    expect(left).toEqual([])
  })
})
