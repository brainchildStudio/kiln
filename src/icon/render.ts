import { t as tx } from '../i18n'
// 아이콘 그리기. 모든 조각을 SVG 글로 만든다(화면 미리보기, SVG 내보내기, PNG 내보내기가 같은 그림).
// 마크 경로는 스튜디오의 도형 마크(MARKS)를 그대로 읽는다. 색은 프로젝트 스타일 기준의 강조색(accentOf)에서 나온다.
// 넣는 값은 저장 검사를 거친 색(#rrggbb)과 마크 id 뿐이고, 글은 이스케이프한다. React, DOM 을 쓰지 않는다.
import { colorPairOf } from '../profile/pairs'
import type { ProjectProfile } from '../profile/model'
import { accentOf } from '../studio/apply'
import { FONT, contrast, onColor, suggestColors } from '../studio/render/color'
import { MARKS } from '../studio/render/shapes'
import type { IconBody } from './model'

export const MARK_FALLBACK = 'ring'

/** 마크 도형이 가장 가는 곳의 두께(마크 지름 대비). 작은 크기에서 보이는지 점검에 쓴다 */
export const MARK_THIN: Record<string, number> = { ring: 0.2, dot: 1, square: 1, diamond: 1, bars: 0.2, arch: 0.24 }
/** 선이 이 두께(px) 아래로 내려가면 흐려진다 */
export const MIN_STROKE_PX = 2
/** 가장 작은 쓰임(파비콘) */
export const SMALLEST_PX = 16

export type IconColors = { primary: string; secondary: string; ink: string; paper: string; end: string; fg: string }

const mixBlack = (hex: string, amount: number) => {
  const n = parseInt(hex.slice(1), 16)
  const ch = (c: number) => Math.round(c * (1 - amount)).toString(16).padStart(2, '0')
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`
}

/** 문서가 쓰는 색 넷과 바탕 끝색, 마크 색. 주색은 문서가 덮은 색, 없으면 프로필 강조색, 그것도 없으면 앱 기본 */
export function colorsOf(profile: Pick<ProjectProfile, 'accent'>, own = ''): IconColors {
  const primary = accentOf(profile, own)
  const sug = suggestColors(primary)
  return { primary, secondary: colorPairOf(primary)?.secondary || sug.secondary, ink: sug.ink, paper: sug.paper, end: mixBlack(primary, 0.45), fg: onColor(primary) }
}

/** 로고 글자: 문서가 적은 글, 없으면 프로필 영문 이름, 없으면 이름 */
export const wordOf = (body: Pick<IconBody, 'word'>, profile: Pick<ProjectProfile, 'name' | 'nameEn'>): string => body.word.trim() || profile.nameEn.trim() || profile.name.trim()

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const num = (n: number) => String(Math.round(n * 100) / 100)

type Tone = { kind: 'color'; c: IconColors } | { kind: 'mono'; color: string }

/** 100 x 100 칸 안의 마크 바탕과 그림. (x, y) 에서 size 만큼 */
function badge(body: IconBody, tone: Tone, x: number, y: number, size: number, uid: string, shapeOverride?: IconBody['shape']): string {
  const m = MARKS[body.mark] ?? MARKS[MARK_FALLBACK]
  const shape = shapeOverride ?? body.shape
  const k = size / 100
  const gs = body.glyph / 100
  const glyphT = `translate(${num(50 - 50 * gs)} ${num(50 - 50 * gs)}) scale(${gs})`
  const rule = m.evenodd ? ' fill-rule="evenodd"' : ''
  const base = (fill: string) => (shape === 'round' ? `<circle cx="50" cy="50" r="50" fill="${fill}"/>` : `<rect width="100" height="100" rx="${shape === 'soft' ? 22 : 0}" fill="${fill}"/>`)
  let defs = ''
  let body2: string
  if (tone.kind === 'mono') {
    // 한 색 바탕에서 마크 자리를 도려낸다
    defs = `<mask id="m-${uid}"><rect width="100" height="100" fill="#fff"/><path transform="${glyphT}" d="${m.path}" fill="#000"${rule}/></mask>`
    body2 = `<g mask="url(#m-${uid})">${base(tone.color)}</g>`
  } else if (body.bg === 'gradient') {
    defs = `<linearGradient id="g-${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${tone.c.primary}"/><stop offset="1" stop-color="${tone.c.end}"/></linearGradient>`
    body2 = `${base(`url(#g-${uid})`)}<path transform="${glyphT}" d="${m.path}" fill="${tone.c.fg}"${rule}/>`
  } else body2 = `${base(tone.c.primary)}<path transform="${glyphT}" d="${m.path}" fill="${tone.c.fg}"${rule}/>`
  return `${defs ? `<defs>${defs}</defs>` : ''}<g transform="translate(${num(x)} ${num(y)}) scale(${num(k)})">${body2}</g>`
}

const svg = (w: number, h: number, inner: string, label: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${num(w)} ${num(h)}" width="${num(w)}" height="${num(h)}" role="img" aria-label="${esc(label)}">${inner}</svg>`

/** 글 폭 어림(em 단위). 한글과 한자는 1, 대문자와 숫자는 0.68, 공백은 0.3, 그 밖은 0.56 */
export function emWidth(s: string): number {
  let n = 0
  for (const c of s) n += /[ᄀ-ᇿ㄰-㆏가-힯　-鿿]/.test(c) ? 1 : /[A-Z0-9]/.test(c) ? 0.68 : /\s/.test(c) ? 0.3 : 0.56
  return n
}
const wScale = (w: number) => 1 + (w - 500) / 3000

/** 마크 하나. 정사각 칸 */
export function markSvg(body: IconBody, c: IconColors, size = 100, shape?: IconBody['shape']): string {
  return svg(size, size, badge(body, { kind: 'color', c }, 0, 0, size, `${body.mark}${c.primary.slice(1)}${shape ?? ''}`, shape), tx('wi.mark'))
}

type Lockup = { w: number; h: number; svg: string }
const FS = 46, PAD = 12, GAP = 26

/** 가로형: 마크와 로고 글자 */
export function lockupH(body: IconBody, c: IconColors, word: string, tone: 'color' | 'black' | 'white', textColor?: string): Lockup {
  const tw = emWidth(word) * FS * wScale(body.weight)
  const w = PAD * 2 + 100 + GAP + tw
  const h = 100 + PAD * 2
  const t: Tone = tone === 'color' ? { kind: 'color', c } : { kind: 'mono', color: tone === 'black' ? '#000000' : '#ffffff' }
  const ink = textColor ?? (tone === 'color' ? c.ink : tone === 'black' ? '#000000' : '#ffffff')
  const text = word ? `<text x="${PAD + 100 + GAP}" y="${PAD + 50}" font-family='${FONT}' font-weight="${body.weight}" font-size="${FS}" fill="${ink}" dominant-baseline="central">${esc(word)}</text>` : ''
  return { w, h, svg: svg(w, h, badge(body, t, PAD, PAD, 100, `h${tone}${body.mark}${c.primary.slice(1)}`) + text, word || tx('wi.mark')) }
}

/** 세로형: 마크 위, 로고 글자 아래 */
export function lockupV(body: IconBody, c: IconColors, word: string): Lockup {
  const tw = emWidth(word) * 36 * wScale(body.weight)
  const w = Math.max(100, tw) + PAD * 2
  const h = PAD + 100 + 22 + 36 + PAD
  const text = word ? `<text x="${num(w / 2)}" y="${PAD + 100 + 22 + 18}" text-anchor="middle" font-family='${FONT}' font-weight="${body.weight}" font-size="36" fill="${c.ink}" dominant-baseline="central">${esc(word)}</text>` : ''
  return { w, h, svg: svg(w, h, badge(body, { kind: 'color', c }, (w - 100) / 2, PAD, 100, `v${body.mark}${c.primary.slice(1)}`) + text, word || tx('wi.mark')) }
}

/** 앱 아이콘: 운영체제가 모서리를 깎으니 바탕이 가득 찬 네모 */
export const appIconSvg = (body: IconBody, c: IconColors, size: number) => markSvg(body, c, size, 'square')

/** 작은 크기에서 마크의 가장 가는 선이 이 크기(px) 아래면 흐려진다. 점검과 화면 안내가 같이 읽는다 */
export function minVisiblePx(body: Pick<IconBody, 'mark' | 'glyph'>): number {
  const thin = MARK_THIN[body.mark] ?? 1
  return Math.ceil(MIN_STROKE_PX / (thin * (body.glyph / 100)))
}

/** 마크가 바탕과 얼마나 대비되는지(그라데이션이면 더 나쁜 쪽) */
export function glyphContrast(body: Pick<IconBody, 'bg'>, c: IconColors): number {
  return Math.min(contrast(c.fg, c.primary), body.bg === 'gradient' ? contrast(c.fg, c.end) : 99)
}
