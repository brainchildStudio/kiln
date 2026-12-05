// 스튜디오 작업대의 문서 모양: SNS 카드 묶음, 인쇄물(명함, 메뉴판, 전단·포스터, 소개서 덱) 한 건.
// 팀 스튜디오(d13e689)의 builder/sns/model.ts, builder/print/model.ts 를 킬른에 맞게 줄였다.
// 줄인 것: 「이 작업물만 다르게」 로 굳혀 담는 글 값(own, kept)은 없다(글은 늘 프로젝트 프로필에서 온다, 색만 문서마다 덮을 수 있음),
// 사진 자리(shots)와 사진 쪽 안(메뉴판 사진형, 전단 사진형), 로고 심볼 샘플 id(도형 마크 id 로 바꿈), 글꼴 짝(Pretendard 하나), 브랜드 킷 연결.
// 저장 검사도 읽으니 React, DOM 을 쓰지 않는다(백업 검사가 이 파일을 읽는다).
import { DECK_TITLES, type PaperId } from './render/print/units'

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
  cover: ['제목'],
  problem: ['제목', '설명 1', '설명 2'],
  solve: ['풀이 1', '풀이 2', '풀이 3'],
  done: ['한 것 1', '한 것 2', '한 것 3'],
  people: ['제목'],
  contact: ['연락처 1', '연락처 2'],
}
export const SNS_KIND_LABEL: Record<SnsCardKind, string> = { cover: '표지', problem: '문제', solve: '해결', done: '지금까지', people: '사람들', contact: '안내' }
export const SNS_BG_LABEL: Record<SnsBg, string> = { accent: '강조색', tint: '연한 색', white: '흰색', dark: '검정' }
export const SNS_DEFAULT_BG: Record<SnsCardKind, SnsBg> = { cover: 'accent', problem: 'white', solve: 'tint', done: 'dark', people: 'white', contact: 'accent' }

// ---- 인쇄물 -------------------------------------------------------------------------------------------------------
export const PRINT_KINDS = ['card', 'menu', 'flyer', 'deck'] as const
export type PrintKind = (typeof PRINT_KINDS)[number]
export const PRINT_KIND_LABEL: Record<PrintKind, string> = { card: '명함', menu: '메뉴판', flyer: '전단·포스터', deck: '소개서 덱' }
export const PRINT_KIND_HINT: Record<PrintKind, string> = { card: '사람마다 앞뒤 한 장', menu: '메뉴가 많으면 두 쪽', flyer: 'A4 전단, A3·A2 포스터', deck: '투자 소개 10장, 16:9' }
export const PRINT_STYLES = ['a', 'b'] as const
export type PrintStyle = (typeof PRINT_STYLES)[number]
/** 종류별로 고를 수 있는 안. 사진이 이끄는 메뉴판과 전단은 사진 자산이 없어 뺐다 */
export const PRINT_STYLE_OPTIONS: Record<PrintKind, PrintStyle[]> = { card: ['a', 'b'], menu: ['b'], flyer: ['b'], deck: ['a', 'b'] }
export const PRINT_STYLE_LABEL: Record<PrintKind, Partial<Record<PrintStyle, string>>> = {
  card: { a: '글자 중심', b: '색면과 마크' },
  menu: { b: '글만으로' },
  flyer: { b: '색면과 큰 글자' },
  deck: { a: '밝은 판', b: '어두운 판' },
}
/** 종이 크기 선택지(명함과 덱은 하나뿐이라 고르지 않는다) */
export const PRINT_SIZES: Record<PrintKind, PaperId[]> = { card: ['card'], menu: ['a4', 'a3'], flyer: ['a4', 'a3', 'a2'], deck: ['a4'] }
export const SIZE_LABEL: Record<string, string> = { a4: 'A4 전단', a3: 'A3 포스터', a2: 'A2 포스터' }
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
export const STUDIO_LABEL: Record<StudioKind, string> = { sns: 'SNS 카드', ...PRINT_KIND_LABEL }
export const STUDIO_HINT: Record<StudioKind, string> = { sns: '세로 4:5, 최대 10장', ...PRINT_KIND_HINT }
export const STUDIO_NAME: Record<StudioKind, string> = { sns: '새 SNS 카드', card: '새 명함', menu: '새 메뉴판', flyer: '새 전단', deck: '새 소개서 덱' }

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
  if (stray) return `SNS 카드 묶음에 알 수 없는 칸이 있음(${stray}).`
  if (typeof b.follow !== 'boolean') return '프로필 따름 값이 올바르지 않음.'
  if (accentBad(b.accent)) return '강조색은 비우거나 #RRGGBB 꼴이어야 함.'
  const cards = b.cards
  if (!Array.isArray(cards) || cards.length < 1 || cards.length > SNS_LIMITS.cards) return `카드는 1~${SNS_LIMITS.cards}장이어야 함.`
  for (const c of cards) {
    if (!isObj(c) || only(c, ['id', 'kind', 'lines', 'bg'])) return '카드 꼴이 올바르지 않음.'
    if (typeof c.id !== 'string' || !/^[\w-]{1,20}$/.test(c.id)) return '카드 번호가 올바르지 않음.'
    if (!(SNS_KINDS as readonly unknown[]).includes(c.kind)) return '카드 종류가 올바르지 않음.'
    if (!(SNS_BGS as readonly unknown[]).includes(c.bg)) return '카드 바탕이 올바르지 않음.'
    const n = SNS_FIELDS[c.kind as SnsCardKind].length
    if (!Array.isArray(c.lines) || c.lines.length > n || c.lines.some((l) => textBad(l, SNS_LIMITS.lineChars))) return `카드 글은 ${n}줄 이하, 줄마다 ${SNS_LIMITS.lineChars}자까지의 글이어야 함.`
  }
  return null
}

function printBad(b: Obj): string | null {
  const stray = only(b, ['print', 'style', 'size', 'mark', 'accent', 'news'])
  if (stray) return `인쇄물에 알 수 없는 칸이 있음(${stray}).`
  if (!(PRINT_KINDS as readonly unknown[]).includes(b.print)) return '인쇄물 종류가 올바르지 않음.'
  const kind = b.print as PrintKind
  if (!(PRINT_STYLE_OPTIONS[kind] as readonly unknown[]).includes(b.style)) return '이 종류에서 쓸 수 없는 안.'
  if (!(PRINT_SIZES[kind] as readonly unknown[]).includes(b.size)) return '이 종류에서 쓸 수 없는 종이 크기.'
  if (typeof b.mark !== 'string' || !/^[a-z0-9-]{1,20}$/.test(b.mark)) return '마크 값이 올바르지 않음.'
  if (accentBad(b.accent)) return '강조색은 비우거나 #RRGGBB 꼴이어야 함.'
  if (b.news !== undefined) {
    if (kind !== 'flyer') return '소식은 전단·포스터에만 있음.'
    const n = b.news
    if (!isObj(n) || only(n, Object.keys(EMPTY_NEWS))) return '소식 꼴이 올바르지 않음.'
    if (textBad(n.kicker, PRINT_LIMITS.newsChars) || textBad(n.period, PRINT_LIMITS.newsChars) || textBad(n.note, PRINT_LIMITS.newsChars)) return `소식 글은 ${PRINT_LIMITS.newsChars}자까지.`
    // 큰 글은 줄바꿈으로 세 줄까지
    // oxlint-disable-next-line no-control-regex
    if (typeof n.headline !== 'string' || [...n.headline].length > PRINT_LIMITS.headlineChars * 2 || n.headline.split('\n').length > 3 || /[\u0000-\u0009\u000b-\u001f]/.test(n.headline)) return `큰 글은 세 줄, ${PRINT_LIMITS.headlineChars * 2}자까지.`
  }
  return null
}

/** 문서 본문 꼴 검사(저장과 백업 가져오기 공용). 문제가 있으면 이유, 없으면 null */
export function validateDocBody(kind: 'sns' | 'print', body: unknown): string | null {
  if (!isObj(body)) return '문서 본문이 객체가 아님.'
  return kind === 'sns' ? snsBad(body) : printBad(body)
}

/** 저장된 본문을 문서로 읽는다. 깨졌으면 null */
export function readDoc(kind: 'sns' | 'print', body: unknown): StudioDoc | null {
  return validateDocBody(kind, body) === null ? ({ kind, body } as StudioDoc) : null
}

/** 소개서 덱 장 수 */
export const DECK_COUNT = DECK_TITLES.length
