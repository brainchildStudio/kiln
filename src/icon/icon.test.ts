import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, test } from 'vitest'
import { defaultProfile, type ProjectProfile } from '../profile/model'
import { clearAll, getProject, getWork, saveProject, type Project } from '../store/db'
import { createWorkIcon, duplicateWorkIcon, iconWorks, loadIconDoc, saveIconDoc } from '../store/icon'
import { benchTarget } from '../store/bench3d'
import { styleOf } from '../store/projects'
import { DEFAULT_ACCENT } from '../studio/apply'
import { MARK_IDS } from '../studio/render/shapes'
import { autofixIcon, iconSignature, openChecks, runIconChecks, scoreOf } from './checks'
import { colorsJson, piecesOf, readmeOf } from './export'
import { ICON_SIZES, startIcon, validateIconBody } from './model'
import { colorsOf, glyphContrast, minVisiblePx, wordOf, markSvg, lockupH } from './render'

const profile = (over: Partial<ProjectProfile> = {}): ProjectProfile => ({ ...defaultProfile(), name: '달빛 베이커리', nameEn: 'Moonlight Bakery', accent: '#2563eb', ...over })

describe('아이콘 문서 검사', () => {
  test('시작 문서는 통과하고, 알 수 없는 칸과 범위 밖 값은 거절한다', () => {
    const b = startIcon()
    expect(validateIconBody(b)).toBeNull()
    expect(validateIconBody({ ...b, extra: 1 })).toMatch('알 수 없는')
    expect(validateIconBody({ ...b, accent: 'red' })).toMatch('주색')
    expect(validateIconBody({ ...b, glyph: 80 })).toMatch('마크 크기')
    expect(validateIconBody({ ...b, shape: 'star' })).toMatch('모양')
    expect(validateIconBody({ ...b, weight: 400 })).toMatch('굵기')
    expect(validateIconBody({ ...b, mark: 'A B' })).toMatch('마크')
    expect(validateIconBody({ ...b, word: 'x'.repeat(41) })).toMatch('로고 글자')
    expect(validateIconBody({ ...b, word: 'a\nb' })).toMatch('로고 글자')
    expect(validateIconBody({ ...b, sizes: [] })).toMatch('PNG 크기')
    expect(validateIconBody({ ...b, sizes: [7] })).toMatch('PNG 크기')
    expect(validateIconBody({ ...b, sizes: [32, 32] })).toMatch('PNG 크기')
    expect(validateIconBody(null)).toMatch('객체')
  })
})

describe('색과 글자는 프로젝트 프로필과 같은 값', () => {
  test('주색은 문서가 덮지 않으면 프로필 강조색, 프로필도 비면 앱 기본', () => {
    expect(colorsOf(profile()).primary).toBe('#2563eb')
    expect(colorsOf(profile({ accent: '' })).primary).toBe(DEFAULT_ACCENT)
    expect(colorsOf(profile(), '#ff6a00').primary).toBe('#ff6a00')
  })
  test('프로필 강조색은 styleOf 의 기준 색에도 들어 있다(따로 놀지 않음)', () => {
    const p: Project = { id: 'p', name: 'n', style: { kind: 'default' }, profile: profile(), createdAt: 1, updatedAt: 1 }
    expect(styleOf(p).tokensCss.toLowerCase()).toContain('#2563eb')
    expect(colorsOf(profile()).primary).toBe('#2563eb')
  })
  test('색 짝이면 보조색도 그 짝 것, 로고 글자는 적은 글 > 영문 이름 > 이름', () => {
    expect(colorsOf(profile()).secondary).toBe('#38bdf8')
    const b = startIcon()
    expect(wordOf(b, profile())).toBe('Moonlight Bakery')
    expect(wordOf(b, profile({ nameEn: '' }))).toBe('달빛 베이커리')
    expect(wordOf({ ...b, word: ' 달빛 ' }, profile())).toBe('달빛')
    expect(wordOf(b, profile({ name: '', nameEn: '' }))).toBe('')
  })
})

describe('아이콘 점검', () => {
  const palette = styleOf({ style: { kind: 'default' }, profile: profile() }).colors
  test('시작 문서는 색, 글자 점검을 통과한다', () => {
    const ck = runIconChecks(startIcon(), profile(), palette)
    expect(ck.find((c) => c.id === 'color')!.sev).toBe('ok')
    expect(ck.find((c) => c.id === 'word')!.sev).toBe('ok')
  })
  test('기준 밖 주색은 꼭 고칠 것이고 안전한 고침이 기준 색으로 되돌린다', () => {
    const b = { ...startIcon(), accent: '#123456' }
    const ck = runIconChecks(b, profile(), palette)
    expect(ck.find((c) => c.id === 'color')).toMatchObject({ sev: 'err', fixable: true })
    const fixed = autofixIcon(b, profile(), palette)
    expect(fixed.fixed).toBe(1)
    expect(fixed.body.accent).toBe('')
    expect(openChecks(runIconChecks(fixed.body, profile(), palette)).find((c) => c.id === 'color')).toBeUndefined()
    expect(autofixIcon(startIcon(), profile(), palette).fixed).toBe(0)
  })
  test('기준 안의 색은 통과, 프로필 이름이 모두 비면 로고 글자가 꼭 고칠 것', () => {
    const inside = { ...startIcon(), accent: palette[0] }
    expect(runIconChecks(inside, profile(), palette).find((c) => c.id === 'color')!.sev).toBe('ok')
    expect(runIconChecks(startIcon(), profile({ name: '', nameEn: '' }), palette).find((c) => c.id === 'word')!.sev).toBe('err')
  })
  test('작은 크기: 얇은 마크는 마크를 키우면 통과한다', () => {
    const thin = { ...startIcon(), mark: 'ring', glyph: 50 as const, sizes: [16] }
    expect(minVisiblePx(thin)).toBe(20)
    expect(runIconChecks(thin, profile(), palette).find((c) => c.id === 'small')).toMatchObject({ sev: 'warn', value: '20px 부터' })
    const big = { ...thin, glyph: 70 as const }
    expect(minVisiblePx(big)).toBe(15)
    expect(runIconChecks(big, profile(), palette).find((c) => c.id === 'small')!.sev).toBe('ok')
    expect(minVisiblePx({ mark: 'dot', glyph: 50 })).toBe(4)
  })
  test('밝은 바탕에서 옅은 주색은 살펴볼 것', () => {
    const ck = runIconChecks(startIcon(), profile({ accent: '#f5b800' }), palette)
    expect(ck.find((c) => c.id === 'light')!.sev).toBe('warn')
    expect(runIconChecks(startIcon(), profile({ accent: '#18181b' }), palette).find((c) => c.id === 'light')!.sev).toBe('ok')
    expect(glyphContrast({ bg: 'solid' }, colorsOf(profile()))).toBeGreaterThan(3)
  })
  test('점수는 꼭 고칠 것 -10, 살펴볼 것 -7(다른 작업대와 같음)', () => {
    const ck = runIconChecks({ ...startIcon(), accent: '#123456', glyph: 50, sizes: [16] }, profile({ name: '', nameEn: '' }), palette)
    expect(scoreOf(ck)).toBe(100 - 20 - 7)
  })
  test('굽기 표시는 문서나 프로필이 바뀌면 달라진다', () => {
    const a = iconSignature(startIcon(), profile())
    expect(iconSignature({ ...startIcon(), mark: 'dot' }, profile())).not.toBe(a)
    expect(iconSignature(startIcon(), profile({ accent: '#ff6a00' }))).not.toBe(a)
    expect(iconSignature(startIcon(), profile({ story: { ...profile().story, oneLiner: '다른 이야기' } }))).toBe(a)
  })
})

describe('그리기와 내보내기 목록', () => {
  const p = profile()
  test('모든 마크, 모양, 바탕이 SVG 로 그려지고 값이 그대로 들어간다', () => {
    const c = colorsOf(p)
    for (const mark of MARK_IDS) for (const shape of ['round', 'soft', 'square'] as const) for (const bg of ['solid', 'gradient'] as const) {
      const s = markSvg({ ...startIcon(), mark, shape, bg }, c)
      expect(s.startsWith('<svg')).toBe(true)
      expect(s).toContain(c.primary)
    }
    expect(markSvg({ ...startIcon(), bg: 'gradient' }, c)).toContain('linearGradient')
  })
  test('글은 이스케이프한다', () => {
    const l = lockupH(startIcon(), colorsOf(p), '<b>&"', 'color')
    expect(l.svg).toContain('&lt;b&gt;&amp;&quot;')
    expect(l.svg).not.toContain('<b>')
  })
  test('조각 목록: 고른 크기만큼 앱 아이콘, 로고 변형, 파비콘 SVG', () => {
    const b = { ...startIcon(), sizes: [16, 512] }
    const ps = piecesOf(b, p)
    expect(ps.filter((x) => x.file.startsWith('apps/icon-')).map((x) => [x.file, x.w, x.h])).toEqual([['apps/icon-16', 16, 16], ['apps/icon-512', 512, 512]])
    expect(ps.map((x) => x.file)).toEqual(expect.arrayContaining(['logo/mark', 'logo/mark-round', 'logo/lockup-horizontal', 'logo/lockup-vertical', 'logo/mono-black', 'logo/mono-white', 'apps/favicon']))
    expect(ps.find((x) => x.file === 'apps/favicon')).toMatchObject({ png: false, vector: true })
    expect(new Set(ps.map((x) => x.file)).size).toBe(ps.length)
    expect(ICON_SIZES).toContain(180)
  })
  test('안내문과 색 값은 주색, 글꼴을 담는다', () => {
    const c = colorsOf(p)
    expect(JSON.parse(colorsJson(c))).toEqual({ primary: '#2563eb', secondary: '#38bdf8', ink: c.ink, paper: c.paper })
    const t = readmeOf(startIcon(), p, c)
    expect(t).toContain('#2563EB')
    expect(t).toContain('프리텐다드')
    expect(t).toContain('Moonlight Bakery')
  })
})

describe('아이콘 저장', () => {
  beforeEach(async () => {
    await clearAll()
  })
  const proj: Project = { id: 'p1', name: '프로젝트', style: { kind: 'default' }, profile: profile(), createdAt: 1, updatedAt: 1 }
  test('작업을 만들면 시작 문서가 저장되고, 고쳐 저장한 값이 돌아오며, 복제는 굽기 표시를 비운다', async () => {
    await saveProject(proj)
    const w = await createWorkIcon('p1')
    expect(w.bench).toBe('icon')
    expect((await loadIconDoc(w.id))!.body).toEqual(startIcon())
    await saveIconDoc(w.id, { ...startIcon(), mark: 'bars', word: '달빛' }, 'sig')
    const rec = (await loadIconDoc(w.id))!
    expect(rec.body.mark).toBe('bars')
    expect(rec.firedSig).toBe('sig')
    await duplicateWorkIcon(w)
    const all = await iconWorks('p1')
    expect(all).toHaveLength(2)
    const copy = all.find((x) => x.id !== w.id)!
    expect((await loadIconDoc(copy.id))!).toMatchObject({ firedSig: null, body: { mark: 'bars' } })
    expect((await getProject('p1'))!.updatedAt).toBeGreaterThan(1)
  })
  test('위 바 「아이콘」 은 가장 최근 작업으로, 없으면 새로 만들어 건너간다', async () => {
    await saveProject(proj)
    const url = await benchTarget('p1', 'icon')
    expect(url).toMatch(/^\/w\//)
    const id = url!.slice(3)
    expect((await getWork(id))!.bench).toBe('icon')
    expect(await benchTarget('p1', 'icon')).toBe(url)
  })
  test('깨진 문서는 null', async () => {
    await saveProject(proj)
    const w = await createWorkIcon('p1')
    await saveIconDoc(w.id, { ...startIcon(), glyph: 99 } as never, null)
    expect(await loadIconDoc(w.id)).toBeNull()
  })
})
