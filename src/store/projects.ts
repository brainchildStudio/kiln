// 프로젝트를 만들고 고치는 규칙. 프로젝트 하나가 스타일 기준 한 벌을 가진다.
import { STORY_LISTS, defaultProfile, profileOf, validateProfile, type ProjectProfile } from '../profile/model'
import { dialsOf, lintConfigOf, overridesOf, sameDials, defaultDials, tokensCssOf, validateOverrides, type StyleDials } from '../profile/style'
import type { LintConfig } from '../lint/vendor/tools/ds-lint/types.ts'
import { RULES, type Rule } from '../lint/vendor/rules/rules.ts'
import { t } from '../i18n'
import { listProjects, newId, saveProject, type Project } from './db'

/** 프로젝트의 스타일 기준을 풀어 낸 것. 앱에 들어 있는 기본 묶음에 프로젝트 프로필의 강조색을 얹는다 */
export interface ResolvedStyle {
  name: string
  tokensCss: string
  rules: Rule[]
  colors: string[]
  /** 저장된 다이얼 값(기본값 위에 얹은 전체) */
  dials: StyleDials
  /** 기본 스타일이 아니면 true(강조색을 넣었거나 다이얼을 바꿈) */
  custom: boolean
  /** 검사 설정. 기본 스타일이면 없다(앱의 기본 검사) */
  lintConfig?: LintConfig
}

export function styleOf(project: Pick<Project, 'style' | 'profile' | 'dials'> | undefined): ResolvedStyle {
  const { accent, name } = profileOf(project)
  const dials = dialsOf(project, accent)
  const tokensCss = tokensCssOf(dials, accent)
  const custom = !!accent || !sameDials(dials, defaultDials(accent))
  return { custom, name: custom ? t('style.named', { name: name.trim() || t('pj.kind') }) : t('style.default'), tokensCss, rules: RULES, colors: colorsOf(tokensCss), dials, lintConfig: lintConfigOf(dials, accent) }
}

/** 다이얼 값을 프로젝트에 저장한다(기본값과 다른 칸만). 꼴이 틀리면 던지고 아무것도 쓰지 않는다 */
export async function saveDials(project: Project, dials: StyleDials): Promise<Project> {
  const next = { ...project, dials: overridesOf(dials, profileOf(project).accent), updatedAt: Date.now() }
  const bad = validateOverrides(next.dials)
  if (bad) throw new Error(bad)
  await saveProject(next)
  return next
}

/** 대비 기준 단계(AA, AAA)를 프로젝트에 저장한다. AA 는 기본이라 칸을 지운다 */
export async function saveContrast(project: Project, level: 'AA' | 'AAA'): Promise<Project> {
  const { contrast: _old, ...rest } = project
  const next: Project = { ...rest, ...(level === 'AAA' ? { contrast: level } : {}), updatedAt: Date.now() }
  await saveProject(next)
  return next
}

const SWATCHES = ['accent-500', 'accent-default', 'text-default', 'text-muted', 'surface-sunken', 'line-default', 'status-positive', 'status-negative', 'status-warning', 'series-2', 'series-3', 'series-4']

/** 토큰 CSS 에서 대표 색 값만 뽑는다(스타일 기준 미리보기용) */
export function colorsOf(css: string): string[] {
  return SWATCHES.map((n) => css.match(new RegExp(`--${n}:\\s*(#[0-9a-fA-F]{3,8})\\b`))?.[1]).filter((c): c is string => !!c)
}

/** 글자 단계와 간격 단계 개수 */
export function stepsOf(css: string) {
  return { type: (css.match(/--text-(?:xs|sm|base|lg|xl|\d?xl):\s*\d+px/g) ?? []).length, space: (css.match(/--space-\d+:/g) ?? []).length }
}

export async function createProject(name: string): Promise<Project> {
  const now = Date.now()
  const project: Project = { id: newId(), name: name.trim() || t('pj.untitled'), style: { kind: 'default' }, profile: defaultProfile(), createdAt: now, updatedAt: now }
  await saveProject(project)
  return project
}

export async function renameProject(project: Project, name: string): Promise<Project> {
  const next = { ...project, name, updatedAt: Date.now() }
  await saveProject(next)
  return next
}

/** 가장 먼저 만든 프로젝트. 하나도 없으면 기본 프로젝트를 만든다(예시 작업이 들어갈 곳) */
export async function ensureDefaultProject(): Promise<Project> {
  const all = await listProjects()
  if (all.length) return all.reduce((a, b) => (a.createdAt <= b.createdAt ? a : b))
  return createProject(t('pj.defaultName'))
}

/** 프로필을 저장한다. 꼴이 틀리면 던지고 아무것도 쓰지 않는다 */
export async function saveProfile(project: Project, raw: ProjectProfile): Promise<Project> {
  // 줄 칸의 빈 줄과 앞뒤 공백은 저장 때 정리한다
  const lines = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean)
  const story = { ...raw.story }
  for (const k of STORY_LISTS) story[k] = lines(raw.story[k])
  // 이름 없는 메뉴와 사람은 저장 때 걷는다
  const profile: ProjectProfile = { ...raw, story, offers: raw.offers.filter((o) => o.name.trim()), members: raw.members.filter((m) => m.name.trim()) }
  const bad = validateProfile(profile)
  if (bad) throw new Error(bad)
  const next = { ...project, profile, updatedAt: Date.now() }
  await saveProject(next)
  return next
}
