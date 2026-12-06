import { describe, expect, test } from 'vitest'
import { laneView } from './laneView'

const ORDER = ['anthropic', 'openai'] as const
const idle = { s: 'idle' }

describe('laneView', () => {
  test('새로 만든 판이 먼저, 순서는 Claude 다음 GPT', () => {
    const v = laneView([...ORDER], new Map([['openai', 'g2'], ['anthropic', 'c2']]), { anthropic: idle, openai: idle }, () => true)
    expect(v).toEqual(['c2', 'g2'])
  })
  test('지난번에 만든 다른 레인 판은 같이 보인다', () => {
    const v = laneView([...ORDER], new Map([['openai', 'g2']]), { anthropic: { s: 'done', versionId: 'c1' }, openai: { s: 'done', versionId: 'g1' } }, () => true)
    expect(v).toEqual(['c1', 'g2'])
  })
  test('지워진 판 id 는 보기에서 뺀다(빈 화면 방지)', () => {
    const v = laneView([...ORDER], new Map([['openai', 'g2']]), { anthropic: { s: 'done', versionId: 'gone' }, openai: idle }, (id) => id !== 'gone')
    expect(v).toEqual(['g2'])
  })
})
