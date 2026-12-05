import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, test } from 'vitest'
import { defaultProfile, type ProjectProfile } from '../profile/model'
import { styleOf } from '../store/projects'
import { clearAll, getProject, saveProject, type Project } from '../store/db'
import { createWorkStudio, duplicateWorkStudio, loadStudioDoc, saveStudioDoc } from '../store/studio'
import { DEFAULT_ACCENT, accentOf, followSns, printProfileOf, snsExportIdx, snsSourceOf, startCards, teamInfoOf } from './apply'
import { autofixStudio, openChecks, runStudioChecks, scoreOf } from './checks'
import { SNS_FIELDS, SNS_LIMITS, startDoc, validateDocBody, type SnsBody } from './model'
import { fileSlug } from './apply'
import { exportBlock, sheetsOf } from './sheets'
import { tokensCssFor } from '../profile/tokens'

const profile = (over: Partial<ProjectProfile> = {}): ProjectProfile => ({
  ...defaultProfile(),
  name: '달빛 베이커리',
  nameEn: 'Moonlight Bakery',
  tagline: '매일 새벽에 굽는 빵',
  web: 'moonlight.example',
  accent: '#2563eb',
  members: [{ name: '김하나', role: '대표', phone: '', email: 'a@moonlight.example', showOnCard: true }],
  offers: [{ name: '소금빵', price: '3,500', desc: '' }],
  ...over,
})

describe('스튜디오 문서 검사', () => {
  test('시작 문서는 모두 통과한다', () => {
    for (const k of ['sns', 'card', 'menu', 'flyer', 'deck'] as const) {
      const d = startDoc(k)
      expect(validateDocBody(d.kind, d.body), k).toBeNull()
    }
  })
  test('알 수 없는 칸, 범위 밖 값, 종류에 없는 안과 크기를 거절한다', () => {
    const sns = startDoc('sns').body as SnsBody
    expect(validateDocBody('sns', { ...sns, extra: 1 })).toMatch('알 수 없는')
    expect(validateDocBody('sns', { ...sns, accent: 'red' })).toMatch('강조색')
    expect(validateDocBody('sns', { ...sns, cards: [] })).toMatch('카드는')
    expect(validateDocBody('sns', { ...sns, cards: [{ ...sns.cards[0], lines: ['x'.repeat(SNS_LIMITS.lineChars + 1)] }] })).toMatch('줄마다')
    expect(validateDocBody('sns', { ...sns, cards: [{ ...sns.cards[0], lines: ['a', 'b'] }] })).toMatch('줄 이하')
    const card = startDoc('card').body
    expect(validateDocBody('print', { ...card, size: 'a3' })).toMatch('종이 크기')
    expect(validateDocBody('print', { ...card, style: 'c' })).toMatch('안')
    expect(validateDocBody('print', { ...card, news: { kicker: '', headline: '', period: '', note: '' } })).toMatch('전단')
    expect(validateDocBody('print', null)).toMatch('객체')
  })
})

describe('프로필에서 뽑기', () => {
  test('강조색은 문서가 덮은 색, 프로필, 앱 기본 순서', () => {
    expect(accentOf(profile(), '#00a061')).toBe('#00a061')
    expect(accentOf(profile())).toBe('#2563eb')
    expect(accentOf(profile({ accent: '' }))).toBe(DEFAULT_ACCENT)
  })
  test('앱 기본 강조색은 기본 토큰 CSS 의 값과 같다', () => {
    expect(styleOf({ style: { kind: 'default' }, profile: undefined }).colors).toContain(DEFAULT_ACCENT)
    expect(tokensCssFor('')).toContain(DEFAULT_ACCENT)
  })
  test('시작 카드는 프로필 글, 따름 묶음은 지금 프로필로 덮이고 직접 고친 묶음은 그대로', () => {
    const p = profile({ story: { ...defaultProfile().story, oneLiner: '빵으로 아침을 바꿈' } })
    const cards = startCards(snsSourceOf(p))
    expect(cards).toHaveLength(6)
    expect(cards[0].lines[0]).toBe('빵으로 아침을 바꿈')
    expect(cards[5].lines).toEqual(['moonlight.example', ''])
    for (const c of cards) expect(c.lines).toHaveLength(SNS_FIELDS[c.kind].length)
    const body: SnsBody = { follow: true, accent: '', cards }
    const next = profile({ name: '새 이름', story: { ...p.story, oneLiner: '다른 한 줄' } })
    expect(followSns(body, next).cards[0].lines[0]).toBe('다른 한 줄')
    expect(followSns({ ...body, follow: false }, next).cards[0].lines[0]).toBe('빵으로 아침을 바꿈')
    // 따라도 문제 카드 같은 나머지는 건드리지 않는다
    expect(followSns(body, next).cards[1]).toEqual(cards[1])
  })
  test('이름이 비면 중립 이름, 영문 이름이 비면 이름', () => {
    expect(teamInfoOf(defaultProfile()).name).toBe('내 브랜드')
    expect(teamInfoOf(profile({ nameEn: '' })).nameEn).toBe('달빛 베이커리')
    expect(fileSlug('Moonlight Bakery!')).toBe('moonlight-bakery')
    expect(fileSlug('')).toBe('brand')
  })
  test('글이 전부 빈 카드는 내보내지 않는다', () => {
    const cards = startCards(snsSourceOf(defaultProfile()))
    // 표지는 한 줄이 비면 이름이 들어가 비지 않는다
    expect(snsExportIdx(cards)).toEqual([0])
    cards[1].lines[0] = '불편함'
    expect(snsExportIdx(cards)).toEqual([0, 1])
  })
})

describe('인쇄물 종이', () => {
  test('명함은 보이기를 켠 사람마다 앞뒤, 덱은 열 장, 메뉴 많으면 두 쪽', () => {
    const p = profile()
    expect(sheetsOf(startDoc('card').body as never, p).sheets).toHaveLength(2)
    expect(sheetsOf(startDoc('deck').body as never, p).sheets).toHaveLength(10)
    const many = profile({ offers: Array.from({ length: 30 }, (_, i) => ({ name: `메뉴 ${i}`, price: '1,000', desc: '' })) })
    expect(sheetsOf(startDoc('menu').body as never, many).sheets).toHaveLength(2)
  })
  test('본문이 없으면 내보내기를 막는다', () => {
    const empty = defaultProfile()
    expect(exportBlock(startDoc('card').body as never, printProfileOf(empty))).toMatch('명함')
    expect(exportBlock(startDoc('menu').body as never, printProfileOf(empty))).toMatch('메뉴')
    expect(exportBlock(startDoc('flyer').body as never, printProfileOf(empty))).toMatch('큰 글')
    expect(exportBlock(startDoc('deck').body as never, printProfileOf(empty))).toMatch('내보낼 장')
  })
})

describe('스튜디오 점검', () => {
  const palette = styleOf({ style: { kind: 'default' }, profile: profile() }).colors
  const fit = { out: 0, cut: 0, minPt: 9 }
  test('기준 안 색과 채운 글이면 100점', () => {
    const doc = { kind: 'sns' as const, body: { ...(startDoc('sns').body as SnsBody), cards: startCards(snsSourceOf(profile())).map((c) => ({ ...c, lines: c.lines.map((l, i) => l || `글 ${i}`) })) } }
    const checks = runStudioChecks(doc, profile(), palette, fit)
    expect(scoreOf(checks)).toBe(100)
    expect(openChecks(checks)).toEqual([])
  })
  test('기준 밖 색은 꼭 고칠 것, 안전하게 되돌린다', () => {
    const d = startDoc('card')
    const bad = { ...d, body: { ...d.body, accent: '#123456' } } as typeof d
    const checks = runStudioChecks(bad, profile(), palette, fit)
    expect(checks.find((c) => c.id === 'color')!.sev).toBe('err')
    const fixed = autofixStudio(bad, profile(), palette)
    expect(fixed.fixed).toBe(1)
    expect(fixed.doc.body.accent).toBe('')
  })
  test('빈 칸은 꼭 고칠 것, 글자 넘침은 살펴볼 것, 못 쟀으면 아직', () => {
    const empty = runStudioChecks(startDoc('sns'), defaultProfile(), palette, fit)
    expect(empty.find((c) => c.id === 'empty')!.sev).toBe('err')
    const full = profile()
    const d = startDoc('card')
    const over = runStudioChecks(d, full, palette, { out: 2, cut: 1, minPt: 9 })
    expect(over.find((c) => c.id === 'overflow')).toMatchObject({ sev: 'warn', value: '3곳' })
    expect(runStudioChecks(d, full, palette, null).find((c) => c.id === 'overflow')!.value).toBe('재는 중')
  })
})

describe('스튜디오 작업 저장', () => {
  beforeEach(async () => {
    await clearAll()
  })
  test('SNS 작업은 프로필 글로 채워 만들고, 저장한 문서를 다시 읽고, 복제는 굽기 표시를 비운다', async () => {
    const pj: Project = { id: 'p1', name: '달빛', style: { kind: 'default' }, profile: profile(), createdAt: 1, updatedAt: 2 }
    await saveProject(pj)
    const w = await createWorkStudio('p1', 'sns')
    expect(w.bench).toBe('studio')
    const rec = (await loadStudioDoc(w.id))!
    expect(rec.doc.kind).toBe('sns')
    expect((rec.doc.body as SnsBody).cards[5].lines[0]).toBe('moonlight.example')
    await saveStudioDoc(w.id, rec.doc, 'sig')
    expect((await loadStudioDoc(w.id))!.firedSig).toBe('sig')
    await duplicateWorkStudio(w)
    const card = await createWorkStudio('p1', 'card')
    expect((await loadStudioDoc(card.id))!.doc.kind).toBe('print')
    expect((await getProject('p1'))!.profile).toEqual(pj.profile)
  })
})
