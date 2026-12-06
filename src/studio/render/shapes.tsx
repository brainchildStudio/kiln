import { t } from '../../i18n'
// 도형 마크. 로고 자산이 생기기 전까지 명함, 메뉴판, 전단, 덱의 심볼 자리에 쓰는, 직접 그린 단순 도형이다.
// 나중에 로고 자산을 끼울 때는 MARKS 에 항목을 더하면 된다(같은 크기 100 x 100 안에 path 한 줄).
import type { CSSProperties } from 'react'

export const MARKS: Record<string, { label: string; path: string; evenodd?: boolean }> = {
  ring: { get label() { return t('mk.ring') }, path: 'M50 6a44 44 0 1 0 0 88a44 44 0 1 0 0-88zm0 20a24 24 0 1 1 0 48a24 24 0 1 1 0-48z', evenodd: true },
  dot: { get label() { return t('ic.round') }, path: 'M50 6a44 44 0 1 0 0 88a44 44 0 1 0 0-88z' },
  square: { get label() { return t('ic.square') }, path: 'M12 12h76v76h-76z' },
  diamond: { get label() { return t('mk.diamond') }, path: 'M50 4l46 46l-46 46l-46-46z' },
  bars: { get label() { return t('mk.bars') }, path: 'M10 58h20v32h-20zm30-28h20v60h-20zm30-26h20v86h-20z' },
  arch: { get label() { return t('mk.arch') }, path: 'M10 92v-42a40 40 0 0 1 80 0v42h-24v-42a16 16 0 0 0-32 0v42z', evenodd: true },
}
export const MARK_IDS = Object.keys(MARKS)

/** 심볼만, 아무 색으로 */
export function Glyph({ mark, size, color, style }: { mark: string; size: number; color: string; style?: CSSProperties }) {
  const m = MARKS[mark] ?? MARKS.ring
  return (
    <svg aria-hidden viewBox="0 0 100 100" width={size} height={size} style={{ display: 'block', flexShrink: 0, ...style }}>
      <path d={m.path} fill={color} fillRule={m.evenodd ? 'evenodd' : undefined} />
    </svg>
  )
}

/** 둥근 바탕 위 심볼 */
export function Badge({ mark, size, bg, fg }: { mark: string; size: number; bg: string; fg: string }) {
  return (
    <span aria-hidden style={{ display: 'flex', flexShrink: 0, alignItems: 'center', justifyContent: 'center', width: size, height: size, borderRadius: '50%', background: bg }}>
      <Glyph mark={mark} size={size * 0.5} color={fg} />
    </span>
  )
}
