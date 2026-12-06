// 렌더 실측 결과(iframe 이 보낸 audit)를 점검 탭이 쓰기 좋은 모양으로 만든다. 점수와 굽기 조건에는 들어가지 않는다.
import { withoutStatic, type AuditItem, type AuditReport } from '../preview/measure'

export type Theme = 'light' | 'dark'

export interface MeasureView {
  /** 지금 테마에서 잰 것 가운데 정적 점검이 이미 잡은 것과 어두운 모드 전용을 뺀 나머지 */
  items: AuditItem[]
  /** 어두운 모드에서만 생긴 대비 문제. 밝은 모드 실측이나 어두운 모드 실측이 없으면 null(비교할 수 없음) */
  darkOnly: AuditItem[] | null
  truncated: boolean
  skipped: number
  /** 잰 폭(px) */
  width: number
  /** 캔버스에 핀으로 그릴 것(items 와 지금 테마의 어두운 모드 전용) */
  pins: AuditItem[]
}

export const itemKey = (i: AuditItem) => `${i.kind}:${i.el ?? 'r'}:${i.rect.join(',')}`
const sameSpot = (a: AuditItem, b: AuditItem) => (a.el !== null && b.el !== null ? a.el === b.el : a.rect.join() === b.rect.join())

/** 어두운 모드에서만 대비가 모자란 요소: 어두운 모드 실측에는 있고 같은 요소의 밝은 모드 실측에는 없는 것 */
export function darkOnlyOf(light: AuditReport, dark: AuditReport): AuditItem[] {
  const lightBad = light.items.filter((i) => i.kind === 'contrast')
  return dark.items.filter((i) => i.kind === 'contrast' && !lightBad.some((l) => sameSpot(l, i)))
}

export function measureViewOf(light: AuditReport | undefined, dark: AuditReport | undefined, theme: Theme, open: { ruleId: string; el: number | null }[]): MeasureView | null {
  const now = theme === 'dark' ? dark : light
  if (!now && !dark) return null
  const only = light && dark ? withoutStatic(darkOnlyOf(light, dark), open) : null
  const onlyKeys = new Set((only ?? []).map(itemKey))
  const items = now ? withoutStatic(now.items, open).filter((i) => !(theme === 'dark' && onlyKeys.has(itemKey(i)))) : []
  return {
    items,
    darkOnly: only,
    truncated: !!now?.truncated,
    skipped: now?.skipped ?? 0,
    width: (now ?? dark)!.width,
    pins: theme === 'dark' ? [...items, ...(only ?? [])] : items,
  }
}
