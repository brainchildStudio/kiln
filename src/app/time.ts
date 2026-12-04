// 「12분 전」 「어제」 「12월 1일」 꼴의 고친 때
export function ago(t: number, now = Date.now()): string {
  const m = Math.floor((now - t) / 60000)
  if (m < 1) return '방금'
  if (m < 60) return `${m}분 전`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}시간 전`
  const d = new Date(t)
  const today = new Date(now)
  const y = new Date(now)
  y.setDate(today.getDate() - 1)
  if (d.toDateString() === y.toDateString()) return '어제'
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}
