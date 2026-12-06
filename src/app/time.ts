import { t as tr } from '../i18n'

// 「12분 전」 「어제」 「12월 1일」 꼴의 고친 때
export function ago(t: number, now = Date.now()): string {
  const m = Math.floor((now - t) / 60000)
  if (m < 1) return tr('time.now')
  if (m < 60) return tr('time.min', { n: m })
  const h = Math.floor(m / 60)
  if (h < 24) return tr('time.hour', { n: h })
  const d = new Date(t)
  const today = new Date(now)
  const y = new Date(now)
  y.setDate(today.getDate() - 1)
  if (d.toDateString() === y.toDateString()) return tr('time.yest')
  return tr('time.date', { m: d.getMonth() + 1, mon: d.toLocaleString('en', { month: 'short' }), d: d.getDate() })
}
