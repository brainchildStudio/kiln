// 프로젝트를 만들고 고치는 규칙. 프로젝트 하나가 스타일 기준 한 벌을 가진다.
import defaultTokens from '../lint/vendor/default-tokens.css?raw'
import { RULES, type Rule } from '../lint/vendor/rules/rules.ts'
import { DEFAULT_PROJECT_NAME, listProjects, newId, saveProject, type Project } from './db'

/** 프로젝트의 스타일 기준을 풀어 낸 것. 지금은 앱에 들어 있는 기본 묶음 하나뿐 */
export interface ResolvedStyle {
  name: string
  tokensCss: string
  rules: Rule[]
  colors: string[]
}

export function styleOf(project: Pick<Project, 'style'> | undefined): ResolvedStyle {
  void project
  return { name: '기본 스타일', tokensCss: defaultTokens, rules: RULES, colors: colorsOf(defaultTokens) }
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
  const project: Project = { id: newId(), name: name.trim() || '이름 없는 프로젝트', style: { kind: 'default' }, createdAt: now, updatedAt: now }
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
  return createProject(DEFAULT_PROJECT_NAME)
}
