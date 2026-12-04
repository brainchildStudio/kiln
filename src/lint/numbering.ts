import type { Finding } from './analyze'

// 고친 판의 위반 번호는 부모 판과 같게 유지한다(핀 번호가 판마다 바뀌면 비교가 안 된다).
// 같은 규칙, 같은 요소, 같은 문구를 우선으로, 문구가 바뀌었으면 규칙과 요소만으로 짝짓는다. 짝이 없으면 새 번호.
export function carryNumbers(parent: Finding[], next: Finding[]): Finding[] {
  const free = new Map(parent.map((p) => [p.n, p]))
  let top = Math.max(0, ...parent.map((p) => p.n))
  const take = (match: (p: Finding) => boolean, f: Finding) => {
    for (const p of free.values()) {
      if (match(p)) {
        free.delete(p.n)
        return { ...f, n: p.n }
      }
    }
    return null
  }
  const out: (Finding | null)[] = next.map(() => null)
  next.forEach((f, i) => (out[i] = take((p) => p.ruleId === f.ruleId && p.el === f.el && p.message === f.message, f)))
  next.forEach((f, i) => {
    if (!out[i]) out[i] = take((p) => p.ruleId === f.ruleId && p.el === f.el, f)
  })
  return out.map((o, i) => o ?? { ...next[i], n: ++top })
}
