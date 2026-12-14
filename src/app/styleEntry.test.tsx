import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, test } from 'vitest'
import { setLang } from '../i18n'
import { ko } from '../i18n/ko'
import { defaultDials } from '../profile/style'
import { styleOf } from '../store/projects'
import { IMPORT_SOURCES } from './benches'
import { ImportSheet } from './ImportSheet'
import { StyleTab } from './Sy'
import { StylePanel } from './workbench/LeftPanels'

// 앱 화면 소스 전부(테스트 제외). StyleTab 을 어디서 쓰는지 센다
const SOURCES = import.meta.glob<string>(['./*.tsx', './workbench/*.tsx', '!./*.test.tsx'], { eager: true, query: '?raw', import: 'default' })

afterEach(() => setLang('ko'))

const noop = () => {}
const sheet = (initial: Parameters<typeof ImportSheet>[0]['initial']) =>
  renderToStaticMarkup(<ImportSheet onClose={noop} onImport={noop} onImage={noop} busy={false} has={{ anthropic: false, openai: false }} initial={initial} />)

describe('가져오기 시트: 탭', () => {
  test('탭 목록의 선택 상태는 aria-selected 와 is-on 으로 하나만 표시한다', () => {
    for (const o of IMPORT_SOURCES) {
      const h = sheet(o.key)
      expect(h).toContain('role="tablist"')
      expect(h.match(/role="tab"/g)).toHaveLength(IMPORT_SOURCES.length)
      expect(h.match(/aria-selected="true"/g)).toHaveLength(1)
      expect(h).toMatch(new RegExp(`class="is-on"[^>]*id="im-tab-${o.key}"|id="im-tab-${o.key}"[^>]*class="is-on"`))
      expect(h).toContain(`aria-labelledby="im-tab-${o.key}"`)
    }
  })
  test('코드 탭 설명은 한 줄이고 파일 확장자 목록이 따로 더 나오지 않는다', () => {
    const h = sheet('code')
    expect(h).toContain('코드로 만든 시안(.tsx, .jsx, .html)')
    expect(h).not.toContain('중 하나')
  })
  test('Figma 탭은 「접속 키」 라벨과 Figma 공식 도움말 링크를 보인다', () => {
    const h = sheet('figma')
    expect(h).toContain('Figma 접속 키')
    expect(h).not.toContain('액세스 토큰')
    expect(h).toMatch(/<a href="https:\/\/help\.figma\.com\/[^"]+" target="_blank" rel="noopener noreferrer">접속 키 만드는 법<\/a>/)
  })
})

describe('스타일 다이얼과 내보내기', () => {
  const dials = defaultDials()
  const h = renderToStaticMarkup(<StyleTab dials={dials} onChange={noop} accent="" edited={false} saving={false} onReset={noop} onSave={noop} fixed={0} />)
  const [before, inside] = h.split('<details')
  test('라벨은 쉬운 말이고 코드 이름은 보조 글씨(k-sy-tag)로만 있다', () => {
    for (const label of ['포인트 색 각도', '간격 단위', '움직임 정도']) expect(before).toContain(`>${label}<`)
    for (const code of ['accent.hue', 'space.unit', 'motion.level']) expect(before).toContain(`<small class="k-m k-sy-tag">${code}</small>`)
  })
  test('내보내기 파일 이름은 「내보내기」 펼침 안에서만 보인다', () => {
    expect(inside).toContain('<summary>내보내기</summary>')
    for (const f of ['tokens.css', 'DESIGN.md', 'tailwind-theme.css']) {
      expect(before).not.toContain(f)
      expect(inside).toContain(f)
    }
    expect(before).not.toContain('kiln1')
    expect(inside).toContain('data-testid="sy-style-code"')
  })
  test('점수 요약은 없다(작업대에서 스타일을 고치지 않는다)', () => {
    expect(h).not.toContain('sy-score')
  })
})

describe('스타일 편집 진입은 스타일 화면 하나', () => {
  test('작업대 왼쪽 패널은 요약과 「편집」 링크만 둔다', () => {
    const style = styleOf(undefined)
    const h = renderToStaticMarkup(<StylePanel style={style} projectId="p1" previewCss={style.tokensCss} exceptions={0} pins onPins={noop} />)
    expect(h).toContain('href="/p/p1/style"')
    expect(h).toContain('>편집<')
    expect(h).not.toContain('type="range"')
  })
  test('다이얼 편집 부품 StyleTab 은 스타일 화면(Sb) 에서만 쓴다', () => {
    const users = Object.entries(SOURCES).filter(([, src]) => /<StyleTab\b/.test(src)).map(([f]) => f)
    expect(users).toEqual(['./Sb.tsx'])
  })
})

describe('화면 첫 줄의 개발 말', () => {
  test('ko 문구에 「액세스 토큰」 이 없다', () => {
    expect(Object.values(ko).filter((v) => v.includes('액세스 토큰'))).toEqual([])
  })
  test('「DESIGN.md」 는 내보내기 점검 문구(sy.check*) 에만 남는다', () => {
    const left = Object.entries(ko).filter(([, v]) => v.includes('DESIGN.md')).map(([k]) => k)
    expect(left.sort()).toEqual(['sy.checkBad', 'sy.checkOk'])
  })
})
