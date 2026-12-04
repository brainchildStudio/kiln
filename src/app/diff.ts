export interface DiffLine {
  k: 'ctx' | 'del' | 'add'
  s: string
}

// 줄 단위 비교(최장 공통 부분열). 너무 큰 입력은 전부 바뀐 것으로 본다
export function lineDiff(a: string[], b: string[]): DiffLine[] {
  const n = a.length
  const m = b.length
  if (n * m > 4_000_000) return [...a.map((s) => ({ k: 'del' as const, s })), ...b.map((s) => ({ k: 'add' as const, s }))]
  const w = m + 1
  const t = new Uint32Array((n + 1) * w)
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1])
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) out.push({ k: 'ctx', s: a[i++] }), j++
    else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) out.push({ k: 'del', s: a[i++] })
    else out.push({ k: 'add', s: b[j++] })
  }
  while (i < n) out.push({ k: 'del', s: a[i++] })
  while (j < m) out.push({ k: 'add', s: b[j++] })
  return out
}
