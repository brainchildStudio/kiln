// 프로젝트 프로필 한 벌. 팀 스튜디오(d13e689)의 브랜드 프로필 v3 에서 이름, 업종, 한 줄 소개, 강조색, 이야기 다섯 칸만 가져왔다.
// 가게 정보, 메뉴, 사람, 글꼴 짝, 종류(shop, team)는 가져오지 않았다. React, DOM, IndexedDB 를 쓰지 않는다(백업 검사도 이 파일을 읽는다).
import { ACCENT_CHOICES } from './pairs'

export const PROFILE_VERSION = 1
export const PROFILE_LIMITS = { nameChars: 60, industryChars: 40, taglineChars: 120, oneLinerChars: 120, storyLines: 8, storyLineChars: 200 }

/** 이야기 다섯 칸: 한 줄 이야기와 줄 목록 넷 */
export const STORY_LISTS = ['problem', 'solution', 'traction', 'roadmap'] as const
export type StoryList = (typeof STORY_LISTS)[number]
export type ProfileStory = { oneLiner: string } & Record<StoryList, string[]>

export interface ProjectProfile {
  version: typeof PROFILE_VERSION
  /** 브랜드 이름. 프로젝트 이름과 따로 적는다 */
  name: string
  industry: string
  tagline: string
  /** 색 짝의 주색. 빈 글이면 앱 기본 */
  accent: string
  story: ProfileStory
}

export const defaultProfile = (): ProjectProfile => ({
  version: PROFILE_VERSION,
  name: '',
  industry: '',
  tagline: '',
  accent: '',
  story: { oneLiner: '', problem: [], solution: [], traction: [], roadmap: [] },
})

const STORY_LABEL: Record<StoryList, string> = { problem: '풀려는 문제', solution: '해결 방법', traction: '지금까지 한 것', roadmap: '앞으로 할 일' }
// oxlint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/
const KEYS = ['version', 'name', 'industry', 'tagline', 'accent', 'story']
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
  const bad = text(p.name, L.nameChars, '이름') ?? text(p.industry, L.industryChars, '업종') ?? text(p.tagline, L.taglineChars, '한 줄 소개')
  if (bad) return bad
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

/** 저장된 값을 프로필로 읽는다. 없거나 깨졌으면 기본값(프로필이 생기기 전 프로젝트, 손상된 값) */
export function profileOf(project: { profile?: unknown } | undefined): ProjectProfile {
  const p = project?.profile
  return p !== undefined && validateProfile(p) === null ? (p as ProjectProfile) : defaultProfile()
}

/** 화면에서 적은 값의 제어 문자를 지운다 */
// oxlint-disable-next-line no-control-regex
export const stripControl = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, '')
