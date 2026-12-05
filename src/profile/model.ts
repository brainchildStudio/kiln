// 프로젝트 프로필 한 벌. 팀 스튜디오(d13e689)의 브랜드 프로필 v3 에서 가져왔다. 1단계에는 이름, 업종, 한 줄 소개, 강조색, 이야기 다섯 칸,
// 2단계(스튜디오 작업대)에서 영문 이름, 웹, 메일, 장소, 메뉴·서비스, 사람, 이야기 네 칸(시장, 수익 구조, 경쟁, 요청)을 더했다(버전 2).
// 글꼴 짝과 종류(shop, team)는 가져오지 않았다(글꼴은 Pretendard 하나). React, DOM, IndexedDB 를 쓰지 않는다(백업 검사도 이 파일을 읽는다).
import { ACCENT_CHOICES } from './pairs'

export const PROFILE_VERSION = 2
export const PROFILE_LIMITS = {
  nameChars: 60, nameEnChars: 60, industryChars: 40, taglineChars: 120, webChars: 100, emailChars: 100,
  addressChars: 120, hoursChars: 120, phoneChars: 30,
  offers: 30, offerNameChars: 40, offerPriceChars: 30, offerDescChars: 120,
  members: 20, memberNameChars: 40, memberRoleChars: 40,
  oneLinerChars: 120, storyLines: 8, storyLineChars: 200,
}

/** 이야기 아홉 칸: 한 줄 이야기와 줄 목록 여덟. 시장, 수익 구조, 경쟁, 요청은 소개서 덱이 읽는다. 경쟁 한 줄은 표의 한 행이고 칸은 「|」 로 가른다(첫 줄은 머리 행) */
export const STORY_LISTS = ['problem', 'solution', 'traction', 'market', 'businessModel', 'competition', 'roadmap', 'ask'] as const
export type StoryList = (typeof STORY_LISTS)[number]
export type ProfileStory = { oneLiner: string } & Record<StoryList, string[]>

export type ProfileOffer = { name: string; price: string; desc: string }
export type ProfileMember = { name: string; role: string; phone: string; email: string; showOnCard: boolean }

export interface ProjectProfile {
  version: typeof PROFILE_VERSION
  /** 브랜드 이름. 프로젝트 이름과 따로 적는다 */
  name: string
  nameEn: string
  industry: string
  tagline: string
  web: string
  email: string
  place: { address: string; hours: string; phone: string }
  offers: ProfileOffer[]
  members: ProfileMember[]
  /** 색 짝의 주색. 빈 글이면 앱 기본 */
  accent: string
  story: ProfileStory
}

export const defaultProfile = (): ProjectProfile => ({
  version: PROFILE_VERSION,
  name: '',
  nameEn: '',
  industry: '',
  tagline: '',
  web: '',
  email: '',
  place: { address: '', hours: '', phone: '' },
  offers: [],
  members: [],
  accent: '',
  story: { oneLiner: '', problem: [], solution: [], traction: [], market: [], businessModel: [], competition: [], roadmap: [], ask: [] },
})

export const STORY_LABEL: Record<StoryList, string> = { problem: '풀려는 문제', solution: '해결 방법', traction: '지금까지 한 것', market: '시장', businessModel: '수익 구조', competition: '경쟁', roadmap: '앞으로 할 일', ask: '요청' }
// oxlint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/
const KEYS = ['version', 'name', 'nameEn', 'industry', 'tagline', 'web', 'email', 'place', 'offers', 'members', 'accent', 'story']
const PLACE_KEYS = ['address', 'hours', 'phone']
const OFFER_KEYS = ['name', 'price', 'desc']
const MEMBER_KEYS = ['name', 'role', 'phone', 'email', 'showOnCard']
const STORY_KEYS = ['oneLiner', ...STORY_LISTS]

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

const text = (v: unknown, max: number, label: string): string | null =>
  typeof v !== 'string' ? `${label} 값이 글이 아닙니다.` : [...v].length > max ? `${label} 은(는) ${max}자까지입니다.` : CONTROL.test(v) ? `${label} 에 제어 문자는 쓸 수 없습니다.` : null

/** 프로필 꼴 검사(저장, 백업 가져오기 공용). 문제가 있으면 이유, 없으면 null */
export function validateProfile(p: unknown): string | null {
  if (!isObj(p)) return '프로필이 객체가 아닙니다.'
  const stray = Object.keys(p).find((k) => !KEYS.includes(k))
  if (stray) return `프로필에 알 수 없는 칸이 있습니다(${stray}).`
  if (p.version !== PROFILE_VERSION) return `프로필 버전은 ${PROFILE_VERSION} 이어야 합니다.`
  const L = PROFILE_LIMITS
  const bad = text(p.name, L.nameChars, '이름') ?? text(p.nameEn, L.nameEnChars, '영문 이름') ?? text(p.industry, L.industryChars, '업종') ?? text(p.tagline, L.taglineChars, '한 줄 소개') ?? text(p.web, L.webChars, '웹 주소') ?? text(p.email, L.emailChars, '메일')
  if (bad) return bad
  const pl = p.place
  if (!isObj(pl) || Object.keys(pl).some((k) => !PLACE_KEYS.includes(k))) return '장소 칸이 올바르지 않습니다.'
  const badPlace = text(pl.address, L.addressChars, '주소') ?? text(pl.hours, L.hoursChars, '영업시간') ?? text(pl.phone, L.phoneChars, '전화')
  if (badPlace) return badPlace
  if (!Array.isArray(p.offers)) return '메뉴·서비스 목록이 올바르지 않습니다.'
  if (p.offers.length > L.offers) return `메뉴·서비스는 ${L.offers}개까지입니다.`
  for (const o of p.offers) {
    if (!isObj(o) || Object.keys(o).some((k) => !OFFER_KEYS.includes(k))) return '메뉴·서비스 항목이 올바르지 않습니다.'
    const t = text(o.name, L.offerNameChars, '메뉴 이름') ?? text(o.price, L.offerPriceChars, '가격') ?? text(o.desc, L.offerDescChars, '메뉴 설명')
    if (t) return t
  }
  if (!Array.isArray(p.members)) return '사람 목록이 올바르지 않습니다.'
  if (p.members.length > L.members) return `사람은 ${L.members}명까지입니다.`
  for (const m of p.members) {
    if (!isObj(m) || Object.keys(m).some((k) => !MEMBER_KEYS.includes(k))) return '사람 항목이 올바르지 않습니다.'
    const t = text(m.name, L.memberNameChars, '사람 이름') ?? text(m.role, L.memberRoleChars, '직함') ?? text(m.phone, L.phoneChars, '사람 전화') ?? text(m.email, L.emailChars, '사람 메일')
    if (t) return t
    if (typeof m.showOnCard !== 'boolean') return '명함에 보이기 값이 올바르지 않습니다.'
  }
  if (typeof p.accent !== 'string' || !ACCENT_CHOICES.includes(p.accent.toLowerCase())) return '강조색이 정해 둔 색 짝이 아닙니다.'
  const s = p.story
  if (!isObj(s)) return '이야기 칸이 객체가 아닙니다.'
  const sx = Object.keys(s).find((k) => !STORY_KEYS.includes(k))
  if (sx) return `이야기 칸에 알 수 없는 값이 있습니다(${sx}).`
  const one = text(s.oneLiner, L.oneLinerChars, '한 줄 이야기')
  if (one) return one
  for (const k of STORY_LISTS) {
    const v = s[k]
    if (!Array.isArray(v)) return `${STORY_LABEL[k]} 목록이 올바르지 않습니다.`
    if (v.length > L.storyLines) return `${STORY_LABEL[k]} 은(는) ${L.storyLines}줄까지입니다.`
    const t = v.map((x) => text(x, L.storyLineChars, STORY_LABEL[k])).find((m) => m)
    if (t) return t
  }
  return null
}

/** 옛 판 프로필을 지금 판으로 올린다(검사는 안 한다). 1판(이름, 업종, 한 줄 소개, 강조색, 이야기 다섯 칸)에는 새 칸을 빈 값으로 더한다. 모르는 판이면 그대로 둔다 */
export function migrateProfile(raw: unknown): unknown {
  if (!isObj(raw) || raw.version !== 1) return raw
  const d = defaultProfile()
  const story = isObj(raw.story) ? raw.story : {}
  return { ...d, ...raw, version: PROFILE_VERSION, story: { ...d.story, ...story } }
}

/** 저장된 값을 프로필로 읽는다. 없거나 깨졌으면 기본값(프로필이 생기기 전 프로젝트, 손상된 값). 1판 값은 올려서 읽는다 */
export function profileOf(project: { profile?: unknown } | undefined): ProjectProfile {
  const p = migrateProfile(project?.profile)
  return p !== undefined && validateProfile(p) === null ? (p as ProjectProfile) : defaultProfile()
}

/** 화면에서 적은 값의 제어 문자를 지운다 */
// oxlint-disable-next-line no-control-regex
export const stripControl = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, '')
