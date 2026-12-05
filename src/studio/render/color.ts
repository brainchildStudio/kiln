// 스튜디오 색 계산과 글꼴. 팀 스튜디오(d13e689)의 render/sections.ts, builder/brand/model.ts 의 색 식에서 가져왔다. DOM 을 쓰지 않는다.

/** 글꼴은 Pretendard 하나 */
export const FONT = '"Pretendard Variable", Pretendard, sans-serif'
export const HEX = /^#[0-9a-f]{6}$/i
/** 미리보기에서 빈 칸을 알리는 색 */
export const RED = '#e5484d'

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const toHex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`

/** WCAG 상대 휘도 */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
/** 이 바탕 위 글자는 흰색과 검정 중 더 읽히는 쪽 */
export const onColor = (bg: string) => (contrast(bg, '#ffffff') >= contrast(bg, '#0a0a0a') ? '#ffffff' : '#0a0a0a')
/** 강조색 위에 올릴 글자색(#fff 또는 #0a0a0a) */
export const onAccent = (hex: string) => (HEX.test(hex) ? (onColor(hex) === '#ffffff' ? '#fff' : '#0a0a0a') : '#fff')

/** 강조색을 흰색과 섞은 옅은 바탕(0~1, 1 이면 원색) */
export function tint(hex: string, amount: number): string {
  if (!HEX.test(hex)) return '#f5f5f5'
  const [r, g, b] = rgb(hex)
  const mix = (c: number) => Math.round(255 - (255 - c) * amount)
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`
}

function hsl(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex).map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}
function fromHsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return toHex(f(0) * 255, f(8) * 255, f(4) * 255)
}

/** 주색에서 나머지 셋을 뽑는다. 보조색은 색상환에서 옮긴 짝, 글자색은 주색 기운이 도는 아주 어두운 색, 바탕색은 아주 옅은 색 */
export function suggestColors(primary: string): { secondary: string; ink: string; paper: string } {
  const [h, s] = hsl(primary)
  const sat = Math.max(0.35, Math.min(0.85, s))
  return { secondary: fromHsl((h + 150) % 360, sat, 0.55), ink: fromHsl(h, Math.min(0.35, s), 0.1), paper: fromHsl(h, Math.min(0.5, s), 0.97) }
}
