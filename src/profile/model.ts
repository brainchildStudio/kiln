// 프로젝트 프로필 한 벌. 팀 스튜디오(d13e689)의 브랜드 프로필 v3 에서 가져왔다. 1단계에는 이름, 업종, 한 줄 소개, 강조색, 이야기 다섯 칸,
// 2단계(스튜디오 작업대)에서 영문 이름, 웹, 메일, 장소, 메뉴·서비스, 사람, 이야기 네 칸(시장, 수익 구조, 경쟁, 요청)을 더했다(버전 2).
// 글꼴 짝과 종류(shop, team)는 가져오지 않았다(글꼴은 Pretendard 하나). React, DOM, IndexedDB 를 쓰지 않는다(백업 검사도 이 파일을 읽는다).
import { t } from '../i18n'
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

export const STORY_LABEL = (k: StoryList) => t(`sb.${({ businessModel: 'model' } as Record<string, string>)[k] ?? k}` as 'sb.problem')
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
  typeof v !== 'string' ? t('pf.notText', { label }) : [...v].length > max ? t('pf.tooLong', { label, max }) : CONTROL.test(v) ? t('pf.control', { label }) : null

/** 프로필 꼴 검사(저장, 백업 가져오기 공용). 문제가 있으면 이유, 없으면 null */
export function validateProfile(p: unknown): string | null {
  if (!isObj(p)) return t('pf.notObj')
  const stray = Object.keys(p).find((k) => !KEYS.includes(k))
  if (stray) return t('pf.stray', { k: stray })
  if (p.version !== PROFILE_VERSION) return t('pf.version', { v: PROFILE_VERSION })
  const L = PROFILE_LIMITS
  const bad = text(p.name, L.nameChars, t('c.name')) ?? text(p.nameEn, L.nameEnChars, t('sb.nameEn')) ?? text(p.industry, L.industryChars, t('sb.industry')) ?? text(p.tagline, L.taglineChars, t('sb.tagline')) ?? text(p.web, L.webChars, t('sb.web')) ?? text(p.email, L.emailChars, t('sb.mail'))
  if (bad) return bad
  const pl = p.place
  if (!isObj(pl) || Object.keys(pl).some((k) => !PLACE_KEYS.includes(k))) return t('pf.place')
  const badPlace = text(pl.address, L.addressChars, t('sb.address')) ?? text(pl.hours, L.hoursChars, t('sb.hours')) ?? text(pl.phone, L.phoneChars, t('sb.phone'))
  if (badPlace) return badPlace
  if (!Array.isArray(p.offers)) return t('pf.offersBad')
  if (p.offers.length > L.offers) return t('pf.offersMax', { n: L.offers })
  for (const o of p.offers) {
    if (!isObj(o) || Object.keys(o).some((k) => !OFFER_KEYS.includes(k))) return t('pf.offerBad')
    const msg = text(o.name, L.offerNameChars, t('pf.offerName')) ?? text(o.price, L.offerPriceChars, t('sb.price')) ?? text(o.desc, L.offerDescChars, t('pf.offerDesc'))
    if (msg) return msg
  }
  if (!Array.isArray(p.members)) return t('pf.membersBad')
  if (p.members.length > L.members) return t('pf.membersMax', { n: L.members })
  for (const m of p.members) {
    if (!isObj(m) || Object.keys(m).some((k) => !MEMBER_KEYS.includes(k))) return t('pf.memberBad')
    const msg = text(m.name, L.memberNameChars, t('pf.memberName')) ?? text(m.role, L.memberRoleChars, t('sb.role')) ?? text(m.phone, L.phoneChars, t('pf.memberPhone')) ?? text(m.email, L.emailChars, t('pf.memberMail'))
    if (msg) return msg
    if (typeof m.showOnCard !== 'boolean') return t('pf.showBad')
  }
  if (typeof p.accent !== 'string' || !ACCENT_CHOICES.includes(p.accent.toLowerCase())) return t('pf.accentBad')
  const s = p.story
  if (!isObj(s)) return t('pf.storyBad')
  const sx = Object.keys(s).find((k) => !STORY_KEYS.includes(k))
  if (sx) return t('pf.storyStray', { k: sx })
  const one = text(s.oneLiner, L.oneLinerChars, t('sb.oneLiner'))
  if (one) return one
  for (const k of STORY_LISTS) {
    const v = s[k]
    if (!Array.isArray(v)) return t('pf.listBad', { label: STORY_LABEL(k) })
    if (v.length > L.storyLines) return t('pf.listMax', { label: STORY_LABEL(k), n: L.storyLines })
    const msg = v.map((x) => text(x, L.storyLineChars, STORY_LABEL(k))).find((m) => m)
    if (msg) return msg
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
