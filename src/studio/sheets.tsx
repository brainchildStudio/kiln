// 인쇄물 한 건을 종이 한 장씩(명함 앞, 뒤, 메뉴판 쪽, 전단, 덱 장)으로 나눠 그린다. 미리보기, PNG, 인쇄가 같은 코드를 쓴다.
// 팀 스튜디오(d13e689)의 builder/print/sheets.tsx, model.ts 의 내려받기 조건을 옮겼다. 글은 프로젝트 프로필에서, 안과 크기와 소식은 문서에서 온다.
import type { ReactNode } from 'react'
import type { ProjectProfile } from '../profile/model'
import { accentOf, fileSlug, printProfileOf } from './apply'
import { EMPTY_NEWS, type PrintBody } from './model'
import { CardABack, CardAFront, CardBBack, CardBFront } from './render/print/card'
import { DeckA, DeckB } from './render/print/deck'
import { withExample } from './render/print/examples'
import { FlyerB, PosterB } from './render/print/flyer'
import { MenuB } from './render/print/menu'
import { SheetMode } from './render/print/sheet-mode'
import { PAPER, SLIDE, lookOf, menuBPages, mm, type Look, type Paper, type PrintProfile } from './render/print/units'

/** 종이 한 장. w, h, bleed 는 그린 판의 px(재단 크기, 재단 여백), k 는 그 판을 키우는 배율(A3 메뉴판은 A4 판의 141%) */
export type SheetItem = { key: string; label: string; w: number; h: number; bleed: number; k: number; node: ReactNode; /** 덱에서 프로필이 비어 예시로 채운 장(화면에서만 옅게, 내보내기에서는 뺀다) */ example?: boolean }

const A3_OVER_A4 = PAPER.a3.w / PAPER.a4.w
const px = (p: Paper) => ({ w: mm(p.w), h: mm(p.h), bleed: mm(p.bleed) })
const MM = 25.4 / 96
/** 인쇄 쪽 크기(mm): 재단 여백까지 더한 크기 */
export const pageMm = (s: SheetItem) => ({ w: Math.round((s.w + s.bleed * 2) * s.k * MM * 100) / 100, h: Math.round((s.h + s.bleed * 2) * s.k * MM * 100) / 100 })

/** 덱 표지에 적는 날짜: 이번 달 */
export const deckDate = (now = new Date()) => `${now.getFullYear()}년 ${now.getMonth() + 1}월`

/** 명함에 넣을 사람(명함에 보이기를 켜 둔 이) */
export const cardPeople = (p: PrintProfile) => p.members.filter((m) => m.showOnCard && m.name.trim())

/** 덱이 어느 장을 채웠는지: 장 번호(1부터) -> 비어 있나. 표지는 한 줄 이야기, 팀 장은 사람, 나머지는 이야기 칸 */
export function deckEmpty(p: PrintProfile): boolean[] {
  const s = p.story
  const has = (l: string[]) => l.some((x) => x.trim())
  const filled = [has([s.oneLiner]), has(s.problem), has(s.solution), has(s.market), has(s.businessModel), s.competition.filter((x) => x.trim()).length >= 2, has(s.traction), has(s.roadmap), p.members.some((m) => m.name.trim()), has(s.ask)]
  return filled.map((f) => !f)
}

/** 내보내기를 막는 이유(없으면 null). 빈 종이가 그대로 나가지 않게 종류마다 본문이 있는지 본다 */
export function exportBlock(body: PrintBody, p: PrintProfile): string | null {
  if (body.print === 'card') return p.members.some((m) => m.showOnCard && m.name.trim()) ? null : '명함에 넣을 사람 없음. 프로필의 사람에서 「명함에 보이기」 켜기.'
  if (body.print === 'menu') return p.offers.some((o) => o.name.trim()) ? null : '메뉴 비어 있음. 프로필의 메뉴·서비스 채우기.'
  if (body.print === 'flyer') return (body.news?.headline ?? '').trim() ? null : '전단의 큰 글 비어 있음. 오른쪽 「소식」의 큰 글 적기.'
  return deckEmpty(p).every(Boolean) ? '내보낼 장 없음. 프로필의 이야기 채우기.' : null
}

export const printSlug = (nameEn: string, kind: string) => `${fileSlug(nameEn)}-${kind}`

export function sheetsOf(body: PrintBody, raw: ProjectProfile, now = new Date()): { sheets: SheetItem[]; look: Look; profile: PrintProfile } {
  const profile = printProfileOf(raw, accentOf(raw, body.accent))
  const look = lookOf(profile, body.mark)
  const a = body.style === 'a'
  const out: SheetItem[] = []
  if (body.print === 'card') {
    const p = px(PAPER.card)
    const [Front, Back] = a ? [CardAFront, CardABack] : [CardBFront, CardBBack]
    for (const [i, person] of cardPeople(profile).entries()) {
      out.push({ key: `${i}-front`, label: `${person.name} 앞`, ...p, k: 1, node: <Front profile={profile} look={look} person={person} /> })
      out.push({ key: `${i}-back`, label: `${person.name} 뒤`, ...p, k: 1, node: <Back profile={profile} look={look} person={person} /> })
    }
  } else if (body.print === 'menu') {
    const big = body.size === 'a3'
    const paper: Paper = big ? { ...PAPER.a4, bleed: PAPER.a4.bleed / A3_OVER_A4 } : PAPER.a4
    const pages = menuBPages(profile.offers.length)
    for (let page = 1; page <= pages; page++) {
      out.push({ key: `p${page}`, label: pages > 1 ? `${page}쪽` : '메뉴판', ...px(paper), k: big ? A3_OVER_A4 : 1, node: <MenuB profile={profile} look={look} paper={paper} page={page as 1 | 2} /> })
    }
  } else if (body.print === 'flyer') {
    const news = body.news ?? EMPTY_NEWS
    const paper = PAPER[body.size]
    const props = { profile, look, news }
    const node = body.size === 'a4' ? <FlyerB {...props} /> : <PosterB {...props} paper={paper} />
    out.push({ key: 'sheet', label: body.size === 'a4' ? '전단' : '포스터', ...px(paper), k: 1, node })
  } else {
    const empty = deckEmpty(profile)
    const Deck = a ? DeckA : DeckB
    const date = deckDate(now)
    for (let n = 1; n <= empty.length; n++) {
      const example = empty[n - 1]
      const p = example ? withExample(profile, n) : profile
      out.push({ key: `s${n}`, label: `${n}장`, w: SLIDE.w, h: SLIDE.h, bleed: 0, k: 1, example, node: <Deck profile={p} look={look} date={date} n={n} /> })
    }
  }
  return { sheets: out, look, profile }
}

/** 내보낼 종이: 예시 장은 뺀다. 뺀 수도 같이 */
export function exportable(sheets: SheetItem[]): { items: SheetItem[]; dropped: number } {
  const items = sheets.filter((s) => !s.example)
  return { items, dropped: sheets.length - items.length }
}

/** 종이 한 장을 보이는 크기(k 배)로 그린다. mode: view 는 화면 미리보기(재단한 모습과 그림자, 가이드를 켜면 재단선), crop 은 재단한 크기(PNG), bleed 는 재단 여백까지(인쇄) */
export function Boxed({ item, mode }: { item: SheetItem; mode: 'view' | 'crop' | 'bleed' }) {
  const extra = mode === 'crop' ? 0 : item.bleed * 2
  const w = item.w + extra
  const h = item.h + extra
  return (
    <SheetMode.Provider value={mode === 'view' ? undefined : mode}>
      <div style={{ width: w * item.k, height: h * item.k, overflow: 'hidden', position: 'relative', flexShrink: 0 }}>
        <div style={{ width: w, height: h, transform: item.k === 1 ? undefined : `scale(${item.k})`, transformOrigin: '0 0' }}>{item.node}</div>
      </div>
    </SheetMode.Provider>
  )
}
