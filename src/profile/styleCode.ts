// 스타일 코드: 내 스타일(다이얼과 강조색)을 한 줄로 옮기는 꼴. 앱에서 복사해 Figma 플러그인에 붙여 넣는다.
// 꼴: kiln1.h220.r8.s100.u4.mcalm.f1[.a3b82f6]  (a 는 강조색 헥스, 없으면 기본)
import { MOTIONS, type Motion } from '../lint/vendor/src/tokens/engine.ts'
import { ACCENT_CHOICES } from './pairs'
import { DIAL_RANGE, type StyleDials } from './style'

const HEAD = 'kiln1'

export function encodeStyle(d: StyleDials, accent: string): string {
  const parts = [HEAD, `h${d.hue}`, `r${d.radius}`, `s${d.scale}`, `u${d.unit}`, `m${d.motion}`, `f${d.fix ? 1 : 0}`]
  if (accent) parts.push(`a${accent.replace(/^#/, '').toLowerCase()}`)
  return parts.join('.')
}

/** 읽을 수 없으면 null. 앞뒤 공백과 대소문자는 너그럽게 */
export function decodeStyle(raw: string): { dials: StyleDials; accent: string } | null {
  const parts = raw.trim().toLowerCase().split('.')
  if (parts[0] !== HEAD) return null
  const m = new Map<string, string>()
  for (const p of parts.slice(1)) {
    if (!/^[a-z][0-9a-z]+$/.test(p) || m.has(p[0])) return null
    m.set(p[0], p.slice(1))
  }
  const num = (k: keyof typeof DIAL_RANGE): number | null => {
    const v = m.get(k[0])
    if (v === undefined || !/^\d+$/.test(v)) return null
    const n = Number(v)
    const [lo, hi] = DIAL_RANGE[k]
    return n >= lo && n <= hi ? n : null
  }
  const hue = num('hue'), radius = num('radius'), scale = num('scale'), unit = num('unit')
  const motion = m.get('m') as Motion | undefined
  const fix = m.get('f')
  if (hue === null || radius === null || scale === null || unit === null || !motion || !MOTIONS.includes(motion) || (fix !== '0' && fix !== '1')) return null
  let accent = ''
  const a = m.get('a')
  if (a !== undefined) {
    const hex = `#${a}`
    const hit = ACCENT_CHOICES.find((c) => c.toLowerCase() === hex)
    if (!hit) return null
    accent = hit
  }
  return { dials: { hue, radius, scale, unit, motion, fix: fix === '1' }, accent }
}
