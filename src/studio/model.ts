import { t } from '../i18n'
// 스튜디오 작업대의 문서 모양: SNS 카드 묶음, 인쇄물(명함, 메뉴판, 전단·포스터, 소개서 덱) 한 건.
// 팀 스튜디오(d13e689)의 builder/sns/model.ts, builder/print/model.ts 를 킬른에 맞게 줄였다.
// 줄인 것: 「이 작업물만 다르게」 로 굳혀 담는 글 값(own, kept)은 없다(글은 늘 프로젝트 프로필에서 온다, 색만 문서마다 덮을 수 있음),
// 사진 자리(shots)와 사진 쪽 안(메뉴판 사진형, 전단 사진형), 로고 심볼 샘플 id(도형 마크 id 로 바꿈), 글꼴 짝(Pretendard 하나), 브랜드 킷 연결.
// 저장 검사도 읽으니 React, DOM 을 쓰지 않는다(백업 검사가 이 파일을 읽는다).
import { DECK_COUNT_FIXED, type PaperId } from './render/print/units'

export type { PaperId }

// ---- SNS 카드 ----------------------------------------------------------------------------------------------------
export const SNS_KINDS = ['cover', 'problem', 'solve', 'done', 'people', 'contact'] as const
export type SnsCardKind = (typeof SNS_KINDS)[number]
export const SNS_BGS = ['accent', 'tint', 'white', 'dark'] as const
export type SnsBg = (typeof SNS_BGS)[number]
/** 프로필을 따를 때 글이 프로필에서 오는 카드 종류 */
export const SNS_PROFILE_KINDS: readonly SnsCardKind[] = ['cover', 'contact', 'people']

export type SnsCardData = { id: string; kind: SnsCardKind; lines: string[]; bg: SnsBg }
export type SnsBody = {
  /** true 면 표지, 안내, 사람들 카드의 글을 지금 프로필에서 다시 뽑는다. 그 카드의 글을 직접 고치면 false 로 바뀐다 */
  follow: boolean
  /** 이 문서만의 강조색. 빈 글이면 프로젝트 기준 색 */
  accent: string
  cards: SnsCardData[]
}

export const SNS_LIMITS = { cards: 10, lines: 8, lineChars: 200 }

/** 종류별 글 칸 이름. lines 는 이 길이로 맞춰 둔다 */
export const SNS_FIELDS: Record<SnsCardKind, string[]> = {
  get cover() { return [t('smf.title')] },
  get problem() { return [t('smf.title'), t('smf.desc', { n: 1 }), t('smf.desc', { n: 2 })] },
  get solve() { return [1, 2, 3].map((n) => t('smf.solve', { n })) },
  get done() { return [1, 2, 3].map((n) => t('smf.did', { n })) },
  get people() { return [t('smf.title')] },
  get contact() { return [1, 2].map((n) => t('smf.contact', { n })) },
}
export const SNS_KIND_LABEL: Record<SnsCardKind, string> = { get cover() { return t('smk.cover') }, get problem() { return t('smk.problem') }, get solve() { return t('smk.solve') }, get done() { return t('smk.done') }, get people() { return t('smk.people') }, get contact() { return t('smk.contact') } }
export const SNS_BG_LABEL: Record<SnsBg, string> = { get accent() { return t('ws.accent') }, get tint() { return t('smb.tint') }, get white() { return t('smb.white') }, get dark() { return t('smb.dark') } }
export const SNS_DEFAULT_BG: Record<SnsCardKind, SnsBg> = { cover: 'accent', problem: 'white', solve: 'tint', done: 'dark', people: 'white', contact: 'accent' }

// ---- 인쇄물 -------------------------------------------------------------------------------------------------------
export const PRINT_KINDS = ['card', 'menu', 'flyer', 'deck'] as const
export type PrintKind = (typeof PRINT_KINDS)[number]
export const PRINT_KIND_LABEL: Record<PrintKind, string> = { get card() { return t('pk.card') }, get menu() { return t('pk.menu') }, get flyer() { return t('pk.flyer') }, get deck() { return t('pk.deck') } }
export const PRINT_KIND_HINT: Record<PrintKind, string> = { get card() { return t('pkh.card') }, get menu() { return t('pkh.menu') }, get flyer() { return t('pkh.flyer') }, get deck() { return t('pkh.deck') } }
export const PRINT_STYLES = ['a', 'b'] as const
export type PrintStyle = (typeof PRINT_STYLES)[number]
/** 종류별로 고를 수 있는 안. 사진이 이끄는 메뉴판과 전단은 사진 자산이 없어 뺐다 */
export const PRINT_STYLE_OPTIONS: Record<PrintKind, PrintStyle[]> = { card: ['a', 'b'], menu: ['b'], flyer: ['b'], deck: ['a', 'b'] }
export const PRINT_STYLE_LABEL: Record<PrintKind, Partial<Record<PrintStyle, string>>> = {
  card: { get a() { return t('ps.cardA') }, get b() { return t('ps.cardB') } },
  menu: { get b() { return t('ps.menuB') } },
  flyer: { get b() { return t('ps.flyerB') } },
  deck: { get a() { return t('ps.deckA') }, get b() { return t('ps.deckB') } },
}
/** 종이 크기 선택지(명함과 덱은 하나뿐이라 고르지 않는다) */
export const PRINT_SIZES: Record<PrintKind, PaperId[]> = { card: ['card'], menu: ['a4', 'a3'], flyer: ['a4', 'a3', 'a2'], deck: ['a4'] }
export const SIZE_LABEL: Record<string, string> = { get a4() { return t('sz.a4') }, get a3() { return t('sz.a3') }, get a2() { return t('sz.a2') } }
export const MENU_SIZE_LABEL: Record<string, string> = { a4: 'A4', a3: 'A3' }

/** 전단·포스터에만 있는 칸(프로필에 없다): 작은 머리말, 큰 글, 기간, 덧붙임 */
export type News = { kicker: string; headline: string; period: string; note: string }
export const EMPTY_NEWS: News = { kicker: '', headline: '', period: '', note: '' }

export type PrintBody = {
  print: PrintKind
  style: PrintStyle
  size: PaperId
  /** 도형 마크 id(render/shapes.tsx) */
  mark: string
  /** 이 문서만의 강조색. 빈 글이면 프로젝트 기준 색 */
  accent: string
  news?: News
}
export const PRINT_LIMITS = { newsChars: 120, headlineChars: 60 }

export const STUDIO_KINDS = ['sns', ...PRINT_KINDS] as const
export type StudioKind = (typeof STUDIO_KINDS)[number]
export const STUDIO_LABEL: Record<StudioKind, string> = { get sns() { return t('sk.sns') }, get card() { return PRINT_KIND_LABEL.card }, get menu() { return PRINT_KIND_LABEL.menu }, get flyer() { return PRINT_KIND_LABEL.flyer }, get deck() { return PRINT_KIND_LABEL.deck } }
export const STUDIO_HINT: Record<StudioKind, string> = { get sns() { return t('skh.sns') }, get card() { return PRINT_KIND_HINT.card }, get menu() { return PRINT_KIND_HINT.menu }, get flyer() { return PRINT_KIND_HINT.flyer }, get deck() { return PRINT_KIND_HINT.deck } }
export const STUDIO_NAME: Record<StudioKind, string> = { get sns() { return t('sn.sns') }, get card() { return t('sn.card') }, get menu() { return t('sn.menu') }, get flyer() { return t('sn.flyer') }, get deck() { return t('sn.deck') } }

export type StudioDoc = { kind: 'sns'; body: SnsBody } | { kind: 'print'; body: PrintBody }

export const blankCards = (): SnsCardData[] => SNS_KINDS.map((kind, i) => ({ id: `c${i + 1}`, kind, lines: SNS_FIELDS[kind].map(() => ''), bg: SNS_DEFAULT_BG[kind] }))

export function startDoc(kind: StudioKind): StudioDoc {
  if (kind === 'sns') return { kind: 'sns', body: { follow: true, accent: '', cards: blankCards() } }
  return { kind: 'print', body: { print: kind, style: PRINT_STYLE_OPTIONS[kind][0], size: PRINT_SIZES[kind][0], mark: 'ring', accent: '', ...(kind === 'flyer' ? { news: { ...EMPTY_NEWS } } : {}) } }
}

/** 작업의 종류(작업 목록과 위 바에 보일 말) */
export const docKindOf = (d: StudioDoc): StudioKind => (d.kind === 'sns' ? 'sns' : d.body.print)

// ---- 저장 검사 -----------------------------------------------------------------------------------------------------
// oxlint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f]/
const HEX = /^#[0-9a-f]{6}$/i
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const textBad = (v: unknown, max: number) => typeof v !== 'string' || [...v].length > max || CONTROL.test(v)
const accentBad = (v: unknown) => typeof v !== 'string' || (v !== '' && !HEX.test(v))
const only = (o: Obj, keys: string[]) => Object.keys(o).find((k) => !keys.includes(k))

function snsBad(b: Obj): string | null {
  const stray = only(b, ['follow', 'accent', 'cards'])
  if (stray) return t('sdv.snsStray', { k: stray })
  if (typeof b.follow !== 'boolean') return t('sdv.follow')
  if (accentBad(b.accent)) return t('sdv.accent')
  const cards = b.cards
  if (!Array.isArray(cards) || cards.length < 1 || cards.length > SNS_LIMITS.cards) return t('sdv.cards', { n: SNS_LIMITS.cards })
  for (const c of cards) {
    if (!isObj(c) || only(c, ['id', 'kind', 'lines', 'bg'])) return t('sdv.card')
    if (typeof c.id !== 'string' || !/^[\w-]{1,20}$/.test(c.id)) return t('sdv.cardId')
    if (!(SNS_KINDS as readonly unknown[]).includes(c.kind)) return t('sdv.cardKind')
    if (!(SNS_BGS as readonly unknown[]).includes(c.bg)) return t('sdv.cardBg')
    const n = SNS_FIELDS[c.kind as SnsCardKind].length
    if (!Array.isArray(c.lines) || c.lines.length > n || c.lines.some((l) => textBad(l, SNS_LIMITS.lineChars))) return t('sdv.cardLines', { n, c: SNS_LIMITS.lineChars })
  }
  return null
}

function printBad(b: Obj): string | null {
  const stray = only(b, ['print', 'style', 'size', 'mark', 'accent', 'news'])
  if (stray) return t('sdv.printStray', { k: stray })
  if (!(PRINT_KINDS as readonly unknown[]).includes(b.print)) return t('sdv.printKind')
  const kind = b.print as PrintKind
  if (!(PRINT_STYLE_OPTIONS[kind] as readonly unknown[]).includes(b.style)) return t('sdv.style')
  if (!(PRINT_SIZES[kind] as readonly unknown[]).includes(b.size)) return t('sdv.size')
  if (typeof b.mark !== 'string' || !/^[a-z0-9-]{1,20}$/.test(b.mark)) return t('icv.mark')
  if (accentBad(b.accent)) return t('sdv.accent')
  if (b.news !== undefined) {
    if (kind !== 'flyer') return t('sdv.newsOnly')
    const n = b.news
    if (!isObj(n) || only(n, Object.keys(EMPTY_NEWS))) return t('sdv.news')
    if (textBad(n.kicker, PRINT_LIMITS.newsChars) || textBad(n.period, PRINT_LIMITS.newsChars) || textBad(n.note, PRINT_LIMITS.newsChars)) return t('sdv.newsChars', { n: PRINT_LIMITS.newsChars })
    // 큰 글은 줄바꿈으로 세 줄까지
    // oxlint-disable-next-line no-control-regex
    if (typeof n.headline !== 'string' || [...n.headline].length > PRINT_LIMITS.headlineChars * 2 || n.headline.split('\n').length > 3 || /[\u0000-\u0009\u000b-\u001f]/.test(n.headline)) return t('sdv.headline', { n: PRINT_LIMITS.headlineChars * 2 })
  }
  return null
}

/** 문서 본문 꼴 검사(저장과 백업 가져오기 공용). 문제가 있으면 이유, 없으면 null */
export function validateDocBody(kind: 'sns' | 'print', body: unknown): string | null {
  if (!isObj(body)) return t('sdv.notObj')
  return kind === 'sns' ? snsBad(body) : printBad(body)
}

/** 저장된 본문을 문서로 읽는다. 깨졌으면 null */
export function readDoc(kind: 'sns' | 'print', body: unknown): StudioDoc | null {
  return validateDocBody(kind, body) === null ? ({ kind, body } as StudioDoc) : null
}

/** 소개서 덱 장 수 */
export const DECK_COUNT = DECK_COUNT_FIXED
