import { t } from '../i18n'
// 프로젝트 프로필을 SNS 카드와 인쇄물이 받는 꼴로 바꾼다. 팀 스튜디오(d13e689)의 profile/apply.ts 중 teamInfoOf, snsSourceOf, followSns 와
// sns-data.ts 의 시작 카드, 따름 계산을 옮겼다. 사이트용 blockBrandOf 와 브랜드 킷용 followBrand 는 옮기지 않았다.
// React, DOM 을 쓰지 않는다.
import type { ProjectProfile } from '../profile/model'
import { HEX } from './render/color'
import type { PersonInfo, TeamInfo } from './render/types'
import { noName, type PrintProfile } from './render/print/units'
import { SNS_DEFAULT_BG, SNS_FIELDS, SNS_KINDS, SNS_LIMITS, SNS_PROFILE_KINDS, type SnsBody, type SnsCardData, type SnsCardKind } from './model'

/** 앱 기본 스타일 기준의 강조색(기본 토큰 CSS 의 accent-500). 시험이 이 값과 토큰 CSS 가 같은지 본다 */
export const DEFAULT_ACCENT = '#00a061'

/** 지금 쓰는 강조색. 문서가 덮은 색(own)이 있으면 그것, 없으면 프로필, 그것도 없으면 앱 기본 */
export const accentOf = (p: Pick<ProjectProfile, 'accent'>, own = ''): string => (HEX.test(own) ? own.toLowerCase() : HEX.test(p.accent) ? p.accent.toLowerCase() : DEFAULT_ACCENT)

/** 그림 쪽이 받는 값. 이름이 비면 중립 이름 */
export function teamInfoOf(p: ProjectProfile, accent = accentOf(p)): TeamInfo {
  const name = p.name.trim() || noName()
  return { name, nameEn: p.nameEn.trim() || name, tagline: p.tagline.trim(), web: p.web.trim(), email: p.email.trim(), accent }
}

/** SNS 카드 글감 */
export type SnsSource = {
  team: TeamInfo
  /** 한 줄(표지), 문제, 해결, 지금까지(시작 카드가 복사해 오는 이야기 줄) */
  story: { oneLine: string; problem: string[]; solve: string[]; done: string[] }
  people: [string, PersonInfo][]
  /** 화면에서만 빈 줄 자리에 흐리게 보이는 예시 글(저장, 내보내기에는 들어가지 않는다) */
  examples: Partial<Record<'problem' | 'solve' | 'done' | 'people', string[]>>
}

/** 빈 프로필일 때 문제, 해결, 지금까지, 사람들 카드에 흐리게 보이는 안내 문구. 어느 브랜드의 글도 아닌 자리표시 */
export const SNS_EXAMPLE: SnsSource['examples'] = {
  get problem() { return [t('ex.p1'), t('ex.p2'), t('ex.p3')] },
  get solve() { return [t('ex.s1'), t('ex.s2'), t('ex.s3')] },
  get done() { return [t('ex.d1'), t('ex.d2'), t('ex.d3')] },
  get people() { return [t('ex.people')] },
}

const nonEmpty = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean)

/** 명함에 보이기로 한 사람이 「사람들」 카드에 나온다 */
export function snsSourceOf(p: ProjectProfile, accent = accentOf(p)): SnsSource {
  const team = teamInfoOf(p, accent)
  const people = p.members.filter((m) => m.showOnCard && m.name.trim()).map((m): [string, PersonInfo] => [m.name.trim(), { name: m.name.trim(), ...(m.role.trim() ? { role: m.role.trim() } : {}) }])
  const s = p.story
  return { team, story: { oneLine: s.oneLiner.trim() || team.tagline, problem: nonEmpty(s.problem), solve: nonEmpty(s.solution), done: nonEmpty(s.traction) }, people, examples: SNS_EXAMPLE }
}

// 문서 줄은 저장 검사를 넘을 수 있다: 제어 문자는 공백으로, 코드포인트 기준 상한으로 자르고, 줄 수는 종류의 글 칸 수에 맞춘다
// oxlint-disable-next-line no-control-regex
const clean = (l: string) => [...l.replace(/[\u0000-\u001f]/g, ' ')].slice(0, SNS_LIMITS.lineChars).join('')
const pad = (kind: SnsCardKind, lines: string[]) => SNS_FIELDS[kind].map((_, i) => clean(lines[i] ?? ''))

/** 프로필에서 복사해 오는 시작 카드 여섯 장. 비어 있는 칸은 빈 글로 둔다 */
export function startCards(src: SnsSource): SnsCardData[] {
  const [problem = '', ...rest] = src.story.problem
  const contact = [src.team.web, src.team.email].filter(Boolean)
  const shown = src.people.slice(0, 6).length
  const lines: Record<SnsCardKind, string[]> = {
    cover: [src.story.oneLine || src.team.name],
    problem: [problem, ...rest.slice(0, 2)],
    solve: src.story.solve.slice(0, 3),
    done: src.story.done.slice(0, 3),
    people: [shown ? t('ex.peopleN', { n: shown }) : ''],
    contact,
  }
  return SNS_KINDS.map((kind, i) => ({ id: `c${i + 1}`, kind, lines: pad(kind, lines[kind]), bg: SNS_DEFAULT_BG[kind] }))
}

/** 프로필을 따르는 묶음의 카드: 표지, 안내, 사람들 카드의 글을 지금 프로필에서 다시 뽑아 덮는다(바탕, 종류, 나머지 카드는 그대로) */
export function followCards(cards: SnsCardData[], src: SnsSource): SnsCardData[] {
  const fresh = startCards(src)
  return cards.map((c) => (SNS_PROFILE_KINDS.includes(c.kind) ? { ...c, lines: fresh.find((f) => f.kind === c.kind)?.lines ?? c.lines } : c))
}

/** 저장소에서 꺼낼 때 프로필을 따르는 묶음의 글을 지금 프로필 값으로 덮는다 */
export function followSns(b: SnsBody, p: ProjectProfile): SnsBody {
  return b.follow ? { ...b, cards: followCards(b.cards, snsSourceOf(p, accentOf(p, b.accent))) } : b
}

/** 카드 한 장의 확인할 점. 없으면 null. 글 칸이 비어 있으면 잡는다 */
export function snsIssueOf(c: SnsCardData): string | null {
  const l = c.lines.map((x) => x.trim())
  if (c.kind === 'solve' ? l.slice(0, 3).some((x) => !x) : c.kind === 'done' ? l.every((x) => !x) : !l[0]) return t('st2.textEmpty')
  return null
}

/** 글 칸이 전부 빈 카드(그대로 내보내면 빈 그림이 된다) */
export const snsCardEmpty = (c: SnsCardData) => c.lines.every((x) => !x.trim())

/** 내보낼 카드의 자리 번호들: 글이 전부 빈 카드는 뺀다 */
export const snsExportIdx = (cards: SnsCardData[]): number[] => cards.flatMap((c, i) => (snsCardEmpty(c) ? [] : [i]))

/** 인쇄물 그림이 읽는 프로필 */
export function printProfileOf(p: ProjectProfile, accent = accentOf(p)): PrintProfile {
  return {
    kind: p.offers.some((o) => o.name.trim()) ? 'shop' : 'team',
    industry: p.industry,
    brand: { name: p.name, nameEn: p.nameEn, tagline: p.tagline, web: p.web, email: p.email, accent },
    place: p.place,
    offers: p.offers,
    members: p.members,
    story: p.story,
  }
}

/** 파일 이름에 쓸 영문 이름 조각 */
export const fileSlug = (nameEn: string | undefined) => (nameEn ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'brand'
