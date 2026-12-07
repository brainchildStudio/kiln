import { describe, expect, test } from 'vitest'
import { parseRgb } from './measure'
import { sampleStyle } from './styleSample'

type Css = Record<string, string>
interface FakeEl {
  tagName: string
  css: Css
  rect: [number, number]
  text?: string
  parentElement: FakeEl | null
  childNodes: { nodeType: number; textContent: string }[]
  getBoundingClientRect(): { width: number; height: number }
}
const base: Css = { display: 'block', visibility: 'visible', backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', borderTopWidth: '0px', borderTopStyle: 'none', borderTopColor: 'rgb(0, 0, 0)', borderTopLeftRadius: '0px', fontSize: '16px', color: 'rgb(0, 0, 0)', paddingTop: '0px', paddingRight: '0px', paddingBottom: '0px', paddingLeft: '0px', marginTop: '0px', marginBottom: '0px', rowGap: 'normal', columnGap: 'normal' }
const el = (css: Css, rect: [number, number], parent: FakeEl | null = null, text = ''): FakeEl => ({
  tagName: 'DIV',
  css: { ...base, ...css },
  rect,
  parentElement: parent,
  childNodes: text ? [{ nodeType: 3, textContent: text }] : [],
  getBoundingClientRect: () => ({ width: rect[0], height: rect[1] }),
})
const run = (els: FakeEl[]) => {
  const view = { innerWidth: 1000, innerHeight: 1000, getComputedStyle: (e: FakeEl) => e.css }
  const doc = { defaultView: view, body: { querySelectorAll: () => els } }
  return sampleStyle(doc as unknown as Document, parseRgb)
}

describe('sampleStyle', () => {
  test('반투명 색은 바탕과 합친 색으로, 0.5 미만도 넣는다', () => {
    const page = el({ backgroundColor: 'rgb(255, 255, 255)' }, [1000, 1000])
    const veil = el({ backgroundColor: 'rgba(0, 0, 0, 0.2)' }, [100, 100], page)
    const out = run([page, veil])
    const c = out.colors.find((x) => x.weight === 100 * 100)!
    expect(c.rgb[0]).toBeCloseTo(204, 0)
  })
  test('그라데이션은 색 정지점을 작은 비중으로 넣는다', () => {
    const g = el({ backgroundImage: 'linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))' }, [200, 100])
    const out = run([g])
    expect(out.colors).toHaveLength(2)
    expect(out.colors[0].weight).toBeCloseTo((200 * 100 * 0.25) / 2)
  })
  test('짧은 변의 절반 이상인 모서리는 알약(999)', () => {
    const pill = el({ backgroundColor: 'rgb(10, 10, 10)', borderTopLeftRadius: '20px' }, [100, 40])
    const card = el({ backgroundColor: 'rgb(10, 10, 10)', borderTopLeftRadius: '8px' }, [100, 40])
    expect(run([pill, card]).radii).toEqual([999, 8])
  })
})
