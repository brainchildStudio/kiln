// 내보내기 형식 더하기: Tailwind v4 @theme, shadcn/ui 테마 CSS, DESIGN.md 자체 점검.
// 입력은 resolve() 가 만든 변수 한 벌(밝은 모드, 어두운 모드). 값은 전부 같은 다이얼에서 나오고, 내부 변수 이름은 파일에 새지 않는다.
// tokens.json 은 이미 DTCG($type/$value) 꼴이라 따로 만들지 않는다.
type Vars = Record<string, string>

// 내부 토큰 → shadcn 이름. 미리보기의 TW_THEME 매핑과 같은 짝이다
const SEMANTIC: [string, string][] = [
  ['background', '--surface-canvas'],
  ['foreground', '--text-default'],
  ['card', '--surface-raised'],
  ['card-foreground', '--text-default'],
  ['popover', '--surface-raised'],
  ['popover-foreground', '--text-default'],
  ['primary', '--accent-default'],
  ['primary-foreground', '--accent-on'],
  ['secondary', '--surface-sunken'],
  ['secondary-foreground', '--text-default'],
  ['muted', '--surface-sunken'],
  ['muted-foreground', '--text-muted'],
  ['accent', '--accent-soft'],
  ['accent-foreground', '--accent-text'],
  ['destructive', '--status-negative'],
  ['border', '--line-default'],
  ['input', '--line-default'],
  ['ring', '--focus-ring'],
  ['chart-1', '--series-1'],
  ['chart-2', '--series-2'],
  ['chart-3', '--series-3'],
  ['chart-4', '--series-4'],
  ['chart-5', '--series-5'],
]

/** var(--x) 로 이어진 값을 따라가 실제 값으로 */
function val(v: Vars, name: string): string {
  let x = v[name] ?? ''
  for (let i = 0; i < 4; i++) {
    const m = x.match(/^var\((--[\w-]+)\)$/)
    if (!m) break
    x = v[m[1]] ?? ''
  }
  return x
}

const semantic = (v: Vars, prefix: string, indent: string) => SEMANTIC.map(([k, t]) => `${indent}--${prefix}${k}: ${val(v, t)};`).join('\n')

/** shadcn/ui 테마 CSS. :root 는 밝은 모드, .dark 는 어두운 모드 */
export function toShadcn(light: Vars, dark: Vars): string {
  return [
    '/* Kiln style, shadcn/ui theme. Paste into your global CSS. */',
    ':root {',
    semantic(light, '', '  '),
    `  --radius: ${val(light, '--radius-4')};`,
    '}',
    '',
    '.dark {',
    semantic(dark, '', '  '),
    '}',
    '',
  ].join('\n')
}

const RAMP = (v: Vars, name: string) =>
  Object.keys(v)
    .filter((k) => k.startsWith(`--${name}-`) && /^\d+$/.test(k.slice(name.length + 3)))
    .map((k) => `  --color-${name === 'accent' ? 'brand' : name}-${k.slice(name.length + 3)}: ${v[k]};`)

/** Tailwind v4 @theme. 색, 반경, 간격 기준, 글자 크기를 Tailwind 변수 이름으로 쓴다. 어두운 모드는 .dark 에서 같은 색 이름을 덮는다 */
export function toTailwindTheme(light: Vars, dark: Vars): string {
  const radius = [['sm', '--radius-2'], ['md', '--radius-3'], ['lg', '--radius-4'], ['xl', '--radius-4']]
  const text = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl']
  const font = val(light, '--font-body')
  return [
    '/* Kiln style, Tailwind CSS v4 theme. Paste after @import "tailwindcss". */',
    '@custom-variant dark (&:where(.dark, .dark *));',
    '',
    '@theme {',
    ...SEMANTIC.map(([k, t]) => `  --color-${k}: ${val(light, t)};`),
    ...RAMP(light, 'accent'),
    ...RAMP(light, 'neutral'),
    ...radius.map(([k, t]) => `  --radius-${k}: ${val(light, t)};`),
    `  --spacing: ${val(light, '--space-1')};`,
    ...text.map((k) => `  --text-${k}: ${val(light, `--text-${k}`)};`),
    ...(font ? [`  --font-sans: ${font};`] : []),
    '}',
    '',
    '.dark {',
    ...SEMANTIC.map(([k, t]) => `  --color-${k}: ${val(dark, t)};`),
    '}',
    '',
  ].join('\n')
}

// ---- DESIGN.md 자체 점검 ----

export interface DesignIssue {
  kind: 'ref' | 'contrast'
  /** 어느 토큰인지(화면에 한 줄로 보인다) */
  detail: string
}

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
export const contrastOf = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// 글자색 / 바탕색 짝과 기준(일반 글자 4.5, 큰 글자 3)
const PAIRS: [string, string, number][] = [
  ['ink', 'canvas', 4.5],
  ['ink', 'surface', 4.5],
  ['ink-muted', 'canvas', 4.5],
  ['on-primary', 'primary', 4.5],
  ['accent-text', 'accent-soft', 4.5],
  ['accent-text', 'canvas', 4.5],
]

/** DESIGN.md 의 YAML 머리말을 읽어 참조가 깨졌는지, 글자와 바탕 대비가 AA 에 못 미치는지 본다. 공식 CLI 대신 쓰는 가벼운 검사 */
export function checkDesignMd(md: string): DesignIssue[] {
  const head = md.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
  const group = (name: string) => {
    const out: Record<string, string> = {}
    let on = false
    for (const line of head.split('\n')) {
      if (/^\S/.test(line)) on = line.startsWith(`${name}:`)
      else if (on) {
        const m = line.match(/^ {2}([\w-]+):\s*"?([^"]*)"?$/)
        if (m) out[m[1]] = m[2]
      }
    }
    return out
  }
  const colors = group('colors')
  const issues: DesignIssue[] = []
  const groups: Record<string, Record<string, string>> = { colors, typography: group('typography'), rounded: group('rounded'), spacing: group('spacing') }
  for (const m of head.matchAll(/"\{(colors|typography|rounded|spacing)\.([\w-]+)\}"/g)) if (groups[m[1]][m[2]] === undefined) issues.push({ kind: 'ref', detail: `${m[1]}.${m[2]}` })
  for (const [fg, bg, min] of PAIRS) {
    if (!/^#[0-9a-f]{6}$/i.test(colors[fg] ?? '') || !/^#[0-9a-f]{6}$/i.test(colors[bg] ?? '')) continue
    const r = contrastOf(colors[fg], colors[bg])
    if (r < min) issues.push({ kind: 'contrast', detail: `${fg} / ${bg} ${r.toFixed(1)}:1` })
  }
  return issues
}
