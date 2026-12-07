// Node-side core: turns a style source (DESIGN.md, a Kiln style code, or the default) into a lint config,
// then checks, fixes and exports. Reuses the app's pure modules; only the parser is plugged in here.
import { parseSync } from 'oxc-parser'
import { host } from '../../../src/lint/vendor/tools/ds-lint/host.ts'
import { analyze, autofix, type Analysis, type FixResult, type Lang } from '../../../src/lint/analyze'
import { decodeStyle } from '../../../src/profile/styleCode'
import { howEn, messageEn } from '../../../src/lint/english'
import { readDesignStyle } from '../../../src/profile/designMd'
import { defaultDials, exportsOf, lintConfigOf, type ExportKind, type StyleDials } from '../../../src/profile/style'

host.parse = parseSync as never

export type { Analysis, FixResult, Lang, ExportKind }

export interface StyleSource {
  /** Text of a DESIGN.md (Stitch-style YAML front matter) */
  design?: string
  /** A Kiln style code such as kiln1.h220.r8.s100.u4.mcalm.f1 */
  style?: string
}

export interface ResolvedStyle {
  dials: StyleDials
  accent: string
  /** Where the dials came from */
  source: 'design' | 'style' | 'default'
  /** Dials read from DESIGN.md that were confident enough to use */
  note?: string
}

export function resolveStyle(src: StyleSource = {}): ResolvedStyle {
  if (src.design !== undefined && src.style !== undefined) throw new Error('Give either a DESIGN.md or a style code, not both.')
  if (src.style !== undefined) {
    const s = decodeStyle(src.style)
    if (!s) throw new Error(`Not a Kiln style code: ${src.style}`)
    return { dials: s.dials, accent: s.accent, source: 'style' }
  }
  if (src.design !== undefined) {
    const r = readDesignStyle(src.design)
    if (!r) throw new Error('Could not read design tokens from this DESIGN.md (expected YAML front matter with colors, typography, rounded or spacing).')
    const used = Object.keys(r.read.overrides)
    return {
      dials: { ...defaultDials(), ...r.read.overrides },
      accent: '',
      source: 'design',
      note: used.length ? `read from DESIGN.md: ${used.join(', ')}` : 'no dial was read with confidence; defaults used',
    }
  }
  return { dials: defaultDials(), accent: '', source: 'default' }
}

export const configOf = (s: ResolvedStyle) => lintConfigOf(s.dials, s.accent)

export const langOf = (file: string): Lang | null => (/\.(tsx|jsx)$/i.test(file) ? 'react' : /\.html?$/i.test(file) ? 'html' : null)

export const check = (lang: Lang, code: string, s: ResolvedStyle): Analysis => analyze(lang, code, configOf(s))
export const fix = (lang: Lang, code: string, s: ResolvedStyle): FixResult => autofix(lang, code, configOf(s))
export const tokens = (s: ResolvedStyle, format: ExportKind): string => exportsOf(s.dials, s.accent)[format]

export const FORMATS: ExportKind[] = ['css', 'json', 'md']

/** 결과 문구의 언어. 검사기 원문은 한국어라 en 이면 앱과 같은 번역 표(src/lint/english.ts)로 옮긴다 */
export type OutLang = 'en' | 'ko'
export const localize = <F extends { message: string; how: string; ruleId: string }>(findings: F[], lang: OutLang): F[] =>
  lang === 'ko' ? findings : findings.map((v) => ({ ...v, message: messageEn(v.message), how: howEn(v.how, v.ruleId) }))
