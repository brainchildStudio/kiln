// 살아 있는 토큰. 다이얼 다섯(Hue, Corners, Type, Spacing, Motion)과 대비 자동 고침 하나로 스타일 기준을 만든다.
// 엔진(하네스 토큰 엔진 사본)이 CSS 변수를 만들고, 검사 설정과 내보내기 세 파일도 같은 값에서 나온다.
// 저장은 프로젝트에 「기본값과 다른 칸만」 둔다(프로필 강조색이 바뀌면 안 건드린 칸은 따라간다). React, DOM, IndexedDB 를 쓰지 않는다.
import defaultTokens from '../lint/vendor/default-tokens.css?raw'
import { DEFAULT_CONFIG, type LintConfig } from '../lint/vendor/tools/ds-lint/types.ts'
import { DEFAULT_DIALS, MOTIONS, NUMBER_STEPS, TYPE_STEPS, buildTokens, type Dials, type Motion } from '../lint/vendor/src/tokens/engine.ts'
import { toDesignMd, toJson } from '../lint/vendor/src/tokens/export.ts'
import { toShadcn, toTailwindTheme } from './exportFormats'
import { dialsFor, swapCss, tokensCssFor } from './tokens'

export interface StyleDials {
  /** accent.hue 0..360 */
  hue: number
  /** radius 0..20 */
  radius: number
  /** scale 90..130(%). 큰 숫자 크기 */
  scale: number
  /** space.unit 3..8(px). 간격 단계의 단위 */
  unit: number
  motion: Motion
  /** 대비 자동 고침. 끄면 엔진이 밀어 낸 값을 되돌려 램프 그대로 둔다 */
  fix: boolean
}

export const DIAL_RANGE = { hue: [0, 360], radius: [0, 20], scale: [90, 130], unit: [3, 8] } as const
export const DIAL_KEYS = ['hue', 'radius', 'scale', 'unit', 'motion', 'fix'] as const

/** 프로젝트에 저장하는 값. 기본값과 다른 칸만 둔다 */
export type StyleOverrides = Partial<StyleDials>

const baseOf = (accent: string): Dials => (accent ? dialsFor(accent) : DEFAULT_DIALS)

export const defaultDials = (accent = ''): StyleDials => {
  const b = baseOf(accent)
  return { hue: b.hue, radius: b.radius, scale: b.scale, unit: 4, motion: b.motion, fix: true }
}

export const sameDials = (a: StyleDials, b: StyleDials) => DIAL_KEYS.every((k) => a[k] === b[k])

/** 저장 꼴 검사(저장, 백업 가져오기 공용). 문제가 있으면 이유, 없으면 null */
export function validateOverrides(v: unknown): string | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return 'dials: not an object'
  const o = v as Record<string, unknown>
  for (const k of Object.keys(o)) {
    if (!(DIAL_KEYS as readonly string[]).includes(k)) return `dials: unknown key ${k}`
    if (k === 'fix') {
      if (typeof o[k] !== 'boolean') return 'dials: fix must be boolean'
    } else if (k === 'motion') {
      if (!MOTIONS.includes(o[k] as Motion)) return 'dials: bad motion'
    } else {
      const [lo, hi] = DIAL_RANGE[k as keyof typeof DIAL_RANGE]
      const n = o[k]
      if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi) return `dials: ${k} out of range`
    }
  }
  return null
}

/** 저장된 값을 다이얼 전체로 읽는다. 없거나 깨졌으면 기본값 */
export function dialsOf(project: { dials?: unknown } | undefined, accent: string): StyleDials {
  const d = defaultDials(accent)
  const o = project?.dials
  return o !== undefined && validateOverrides(o) === null ? { ...d, ...(o as StyleOverrides) } : d
}

/** 저장할 값: 기본값과 다른 칸만 */
export function overridesOf(d: StyleDials, accent: string): StyleOverrides {
  const base = defaultDials(accent)
  return Object.fromEntries(DIAL_KEYS.filter((k) => d[k] !== base[k]).map((k) => [k, d[k]])) as StyleOverrides
}

/** 엔진 다이얼. 색상각을 돌리면 프리셋의 먹 버튼과 둘째 색은 놓고 색상각 램프가 브랜드 색이 된다 */
export function engineDials(d: StyleDials, accent: string): Dials {
  const b = baseOf(accent)
  const moved = d.hue !== b.hue
  return { ...b, hue: d.hue, radius: d.radius, scale: d.scale, motion: d.motion, primary: moved ? null : b.primary, secondary: moved ? null : b.secondary }
}

/** 간격 단계(--space-1..10)는 단위의 이 배수들 */
export const SPACE_MULT = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32]
const varOf =(token: string) => '--' + token.replace(/\./g, '-').replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())

interface Resolved {
  dials: Dials
  light: Record<string, string>
  dark: Record<string, string>
  /** 엔진이 대비를 맞추려고 밀어 낸 토큰 수(밝은 모드) */
  fixed: number
}

/** 다이얼 → 변수 두 벌. 대비 고침을 끄면 밀어 낸 값을 원래로, 간격은 단위의 배수로 다시 쓴다 */
export function resolve(d: StyleDials, accent: string): Resolved {
  const dials = engineDials(d, accent)
  const built = (theme: 'light' | 'dark') => {
    const t = buildTokens({ ...dials, theme })
    const vars = { ...t.vars }
    if (!d.fix) for (const f of t.fixes) if (vars[varOf(f.token)] === f.to) vars[varOf(f.token)] = f.from
    // 간격: 4px 단계 열(1 2 3 4 6 8 12 16 24 32)을 단위의 배수로. 단위 4 가 엔진의 기본 단계와 같다
    SPACE_MULT.forEach((m, i) => (vars[`--space-${i + 1}`] = `${m * d.unit}px`))
    return { vars, fixes: t.fixes }
  }
  const l = built('light')
  return { dials, light: l.vars, dark: built('dark').vars, fixed: l.fixes.length }
}

/** 이 스타일의 토큰 CSS. 기본 묶음과 같으면 앱에 들어 있는 기본 CSS 를 그대로 돌려준다 */
export function tokensCssOf(d: StyleDials, accent: string): string {
  if (sameDials(d, defaultDials(accent))) return tokensCssFor(accent)
  const r = resolve(d, accent)
  return swapCss(defaultTokens, r.light, r.dark)
}

/** 검사 설정. 기본 스타일이면 undefined(앱의 기본 검사 그대로). force 면 기본일 때도 같은 길로 만든다(바뀐 정도를 같은 잣대로 비교할 때) */
export function lintConfigOf(d: StyleDials, accent: string, force = false): LintConfig | undefined {
  if (!force && sameDials(d, defaultDials(accent))) return undefined
  const r = resolve(d, accent)
  const numbers = NUMBER_STEPS.map((s) => Math.round((s.px * d.scale) / 100))
  return {
    ...DEFAULT_CONFIG,
    tokenVars: r.light,
    tokenTheme: 'light',
    spaceStep: d.unit,
    typeScale: [...TYPE_STEPS.map((s) => s.px), ...numbers],
    typeTokens: Object.fromEntries(TYPE_STEPS.map((s) => [String(s.px), `--text-${s.name}`])),
  }
}

export const fixedCount = (d: StyleDials, accent: string) => resolve(d, accent).fixed

export type ExportKind = 'md' | 'css' | 'json' | 'tw' | 'shadcn'
// tokens.json 은 W3C DTCG 꼴($type/$value)이다
export const EXPORT_FILES: Record<ExportKind, string> = { md: 'DESIGN.md', css: 'tokens.css', json: 'tokens.json', tw: 'tailwind-theme.css', shadcn: 'shadcn-theme.css' }

/** 내보내기 다섯 파일. 하네스 export.ts 가 만들고, 엔진에 없는 두 다이얼(간격 단위, 대비 고침)은 그 위에 덧쓴다 */
export function exportsOf(d: StyleDials, accent: string): Record<ExportKind, string> {
  const dials = engineDials(d, accent)
  let md = toDesignMd(dials)
  if (d.unit !== 4) md = md.replace('## 6. 문구', `- 간격 단위: ${d.unit}px. \`--space-N\` 은 단위의 배수(1 2 3 4 6 8 12 16 24 32)예요\n\n## 6. 문구`)
  if (!d.fix) md = md.replace(/대비 자동 보정: \d+건 \(.*?\)/, '대비 자동 보정: 꺼짐 (엔진이 밀어 낸 값을 되돌려 램프 그대로 써요)')
  const json = JSON.parse(toJson(dials)) as { $extensions: { dials: Record<string, unknown> }; space: Record<string, { $value: string }> }
  const r = resolve(d, accent)
  for (const k of Object.keys(json.space)) json.space[k].$value = r.light[`--space-${k}`]
  json.$extensions.dials = { ...json.$extensions.dials, unit: d.unit, fix: d.fix }
  ;(json as { $description?: string }).$description = 'Kiln style tokens, made with the style dials.'
  return { md: designFrontmatter(d, r.light) + cleanMd(md), css: cleanCss(tokensCssOf(d, accent)), json: JSON.stringify(json, null, 2) + '\n', tw: toTailwindTheme(r.light, r.dark), shadcn: toShadcn(r.light, r.dark) }
}

// 엔진(다른 프로젝트 사본)이 붙이는 출처·프리셋 안내는 사용자에게 내보낼 파일에서 뺀다
const cleanCss = (css: string) => css.replace(/^(?:\s*\/\*[\s\S]*?\*\/)+\s*(?=:root)/, '/* Kiln style tokens, made with the style dials */\n')
const cleanMd = (md: string) =>
  md
    .replace(/^.*하네스에서 내보낸 디자인 규칙이에요\.$/m, '킬른 스타일 다이얼로 만든 디자인 규칙이에요.')
    .replace(/^- 프리셋: .*\n/m, '')
    .replace(/^- 다시 만드는 주소: .*\n/m, '')

/** DESIGN.md 머리말(Google Stitch 꼴의 YAML 토큰). 이 꼴을 읽는 다른 AI 도구와 킬른의 DESIGN.md 가져오기가 같은 값을 읽는다 */
export function designFrontmatter(d: StyleDials, v: Record<string, string>): string {
  const q = (s: string) => `"${s.replace(/"/g, "'")}"`
  const colors: [string, string][] = [
    ['primary', '--accent-default'],
    ['on-primary', '--accent-on'],
    ['accent', '--accent-500'],
    ['accent-text', '--accent-text'],
    ['accent-soft', '--accent-soft'],
    ['canvas', '--surface-canvas'],
    ['surface', '--surface-raised'],
    ['surface-sunken', '--surface-sunken'],
    ['ink', '--text-default'],
    ['ink-muted', '--text-muted'],
    ['ink-subtle', '--text-subtle'],
    ['hairline', '--line-default'],
    ['hairline-strong', '--line-strong'],
    ['positive', '--status-positive'],
    ['negative', '--status-negative'],
    ['warning', '--status-warning'],
  ]
  const type: [string, string, number][] = [
    ['display', '--text-3xl', 700],
    ['heading-lg', '--text-2xl', 700],
    ['heading-md', '--text-xl', 600],
    ['lead', '--text-lg', 500],
    ['body', '--text-base', 400],
    ['body-sm', '--text-sm', 400],
    ['caption', '--text-xs', 400],
  ]
  const rounded: [string, string][] = [
    ['xs', '--radius-1'],
    ['sm', '--radius-2'],
    ['md', '--radius-3'],
    ['lg', '--radius-4'],
  ]
  const spacing = ['xxs', 'xs', 'sm', 'md', 'lg', 'xl', 'xxl', 'section'].map((k, i): [string, string] => [k, `--space-${i + 1}`])
  const font = v['--font-body'] ?? 'system-ui, sans-serif'
  const lines = [
    '---',
    'version: alpha',
    'name: kiln-style',
    `description: ${q(`Kiln style. Accent hue ${d.hue}, corner radius ${d.radius}px, type scale ${d.scale}%, spacing unit ${d.unit}px. Use only these tokens.`)}`,
    '',
    'colors:',
    ...colors.filter(([, t]) => /^#[0-9a-f]{6}$/i.test(v[t] ?? '')).map(([k, t]) => `  ${k}: ${q(v[t])}`),
    '',
    'typography:',
    ...type.flatMap(([k, t, w]) => [`  ${k}:`, `    fontFamily: ${q(font)}`, `    fontSize: ${v[t]}`, `    fontWeight: ${w}`]),
    '',
    'rounded:',
    '  none: 0px',
    ...rounded.map(([k, t]) => `  ${k}: ${v[t]}`),
    '  full: 9999px',
    '',
    'spacing:',
    ...spacing.filter(([, t]) => v[t]).map(([k, t]) => `  ${k}: ${v[t]}`),
    '',
    'components:',
    '  button-primary:',
    '    backgroundColor: "{colors.primary}"',
    '    textColor: "{colors.on-primary}"',
    '    typography: "{typography.body}"',
    '    rounded: "{rounded.sm}"',
    '  card:',
    '    backgroundColor: "{colors.surface}"',
    '    textColor: "{colors.ink}"',
    '    rounded: "{rounded.lg}"',
    '  input:',
    '    backgroundColor: "{colors.canvas}"',
    '    textColor: "{colors.ink}"',
    '    rounded: "{rounded.sm}"',
    '  badge:',
    '    backgroundColor: "{colors.accent-soft}"',
    '    textColor: "{colors.accent-text}"',
    '    rounded: "{rounded.full}"',
    '---',
    '',
  ]
  return lines.join('\n')
}
