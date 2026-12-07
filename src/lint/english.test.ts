import { describe, expect, test } from 'vitest'
import { parseSync } from 'oxc-parser'
import { host } from './vendor/tools/ds-lint/host.ts'
import { analyze } from './analyze'
import example from './vendor/transfer-confirm.example.tsx?raw'
import { hasKoreanOutsideQuotes, howEn, messageEn } from './english'

host.parse = parseSync as never

// 규칙을 골고루 어기는 화면(누르는 크기, 대비, 이름 없는 버튼과 입력, 줄표, 없는 토큰, 하기 버튼, 말투, 숫자)
const BAD = `export default function Bad() {
  return (
    <div style={{ padding: 13, color: '#777', background: '#fff', fontSize: 15 }}>
      <p className="text-[#999] bg-white">설명 문장입니다 — 끝</p>
      <button className="h-8" onClick={() => {}}><svg /></button>
      <input placeholder="메모" />
      <button>저장하기</button>
      <span style={{ color: 'var(--no-such-token)' }}>12,000</span>
      <p>이 화면은 기록을 보여준다.</p>
    </div>
  )
}`

const all = [...analyze('react', example).findings, ...analyze('react', BAD).findings]

describe('검사기 문구 영어판', () => {
  test('예시와 일부러 어긴 화면의 메시지, 고칠 방법에 「」 밖 한국어가 남지 않는다', () => {
    expect(all.length).toBeGreaterThan(20)
    const left = all.flatMap((v) => [messageEn(v.message), howEn(v.how, v.ruleId)]).filter(hasKoreanOutsideQuotes)
    expect(left).toEqual([])
  })
  test('여러 규칙이 실제로 걸렸다(번역 표가 넓게 시험됨)', () => {
    const ids = new Set(all.map((v) => v.ruleId))
    for (const id of ['color/token-only', 'space/scale', 'type/scale', 'touch/min-44', 'a11y/label', 'copy/no-emdash', 'copy/button-noun']) expect(ids).toContain(id)
  })
  test('대표 문장', () => {
    expect(messageEn('색 값 #f4f4f4 을 코드에 직접 썼어요')).toBe('Color #f4f4f4 is not in the style')
    expect(howEn('var(--surface-sunken) 로 바꿔요 (#f4f4f4, 거리 0.00)')).toBe('Use var(--surface-sunken) (#f4f4f4, distance 0.00)')
    expect(howEn('12px 로 바꿔요')).toBe('Change to 12px')
    expect(howEn('14px(--text-sm) 로 바꿔요')).toBe('Change to 14px (--text-sm)')
    expect(howEn('「저장」으로 바꿔요')).toBe('Change to 「저장」')
    expect(howEn('모르는 문장', 'copy/haeyo')).toMatch(/^End the sentence/)
    expect(howEn('완전히 모르는 문장')).toBe('완전히 모르는 문장')
  })
})
