// lucide-react 아이콘을 미리보기에 주는 쪽(부모 앱). 전 아이콘 데이터(public/preview/lucide.json)는 iframe 이 아니라 여기서만 받고,
// 사용자 코드에 쓰인 이름만 골라 srcdoc 에 넣는다. 데이터가 없거나 모르는 이름이면 런타임이 자리표시 SVG 를 그린다.

export type LucideData = { i: Record<string, string>; n: Record<string, string> }

/** import { A, B as C, type D } from 'lucide-react' 의 A, B 와 import * as L 의 L.X 의 X. import type 은 뺀다 */
export function usedLucideNames(src: string): string[] {
  const out = new Set<string>()
  for (const m of src.matchAll(/import\s+(?!type\b)\{([^}]*)\}\s*from\s*['"]lucide-react['"]/g)) {
    for (const part of m[1].split(',')) {
      const s = part.trim()
      if (!s || /^type\s/.test(s)) continue
      out.add(s.split(/\s+as\s+/)[0].trim())
    }
  }
  for (const m of src.matchAll(/import\s*\*\s*as\s+([\w$]+)\s*from\s*['"]lucide-react['"]/g)) {
    const ns = m[1].replace(/\$/g, '\\$')
    for (const u of src.matchAll(new RegExp(`(?<![\\w$.])${ns}\\.([A-Za-z_$][\\w$]*)`, 'g'))) out.add(u[1])
  }
  out.delete('default')
  return [...out]
}

const toStem = (data: LucideData, name: string): string | undefined => {
  const stripped = name.replace(/^Lucide(?=[A-Z])/, '').replace(/(?<=.)Icon$/, '')
  const stem = data.n[stripped] ?? stripped.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase()
  if (data.i[stem]) return stem
  // 숫자가 낀 이름(Grid2x2, Rotate3d)은 단순 변환으로 못 맞춘다
  const lower = stripped.toLowerCase()
  return Object.keys(data.i).find((k) => k.replace(/-/g, '') === lower)
}

/** 쓰인 이름 -> 안쪽 SVG. 모르는 이름은 빠진다 */
export function resolveLucide(data: LucideData, names: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const name of names) {
    const stem = toStem(data, name)
    if (stem) out[name] = data.i[stem]
  }
  return out
}

let loading: Promise<LucideData | null> | undefined
/** 한 번만 받아 둔다. 실패하면 null 이고 다음에 다시 시도한다 */
export function fetchLucide(origin: string): Promise<LucideData | null> {
  loading ??= fetch(`${origin}/preview/lucide.json`)
    .then((r) => (r.ok ? (r.json() as Promise<LucideData>) : null))
    .catch(() => null)
    .then((d) => {
      if (!d) loading = undefined
      return d
    })
  return loading
}

/** 코드에 쓰인 lucide 아이콘의 데이터를 srcdoc 에 넣을 <script> 로. 쓴 게 없거나 데이터를 못 받으면 빈 문자열 */
export async function lucideScript(src: string, origin: string, load: (origin: string) => Promise<LucideData | null> = fetchLucide): Promise<string> {
  const names = usedLucideNames(src)
  if (!names.length) return ''
  const data = await load(origin)
  if (!data) return ''
  const icons = resolveLucide(data, names)
  if (!Object.keys(icons).length) return ''
  return `<script>window.__KILN_ICONS=${JSON.stringify(icons).replace(/</g, '\\u003c')}</script>`
}
