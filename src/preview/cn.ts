// clsx 와 tailwind-merge 의 경량 대체. 미리보기 런타임(iframe)에 들어가므로 작게 둔다. React 를 쓰지 않는 순수 함수라 시험할 수 있다.

export type ClassValue = string | number | bigint | boolean | null | undefined | ClassValue[] | { [k: string]: unknown }

export function clsx(...inputs: ClassValue[]): string {
  const out: string[] = []
  const add = (v: ClassValue) => {
    if (!v) return
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint') out.push(String(v))
    else if (Array.isArray(v)) v.forEach(add)
    else if (typeof v === 'object') for (const k in v) if ((v as Record<string, unknown>)[k]) out.push(k)
  }
  inputs.forEach(add)
  return out.join(' ')
}

// 같은 그룹의 클래스는 뒤에 온 것만 남긴다. 그룹을 모르는 클래스는 그대로 둔다(진짜 tailwind-merge 보다 거칠다)
const GROUPS: [string, RegExp][] = [
  ['text-size', /^text-(?:xs|sm|base|lg|xl|[2-9]xl|\[\d[\w.]*\])$/],
  ['text-align', /^text-(?:left|center|right|justify|start|end)$/],
  ['text-color', /^text-(?!xs$|sm$|base$|lg$|xl$|\dxl$)[\w[\]#./%()-]+$/],
  ['font-weight', /^font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/],
  ['leading', /^leading-/],
  ['tracking', /^tracking-/],
  ['bg-color', /^bg-(?!clip|origin|none$|gradient|repeat|cover|contain|center|fixed|local|scroll)[\w[\]#./%()-]+$/],
  ['rounded', /^rounded(?:-(?:none|sm|md|lg|xl|[2-9]xl|full|\[[^\]]+\]))?$/],
  ['border-w', /^border(?:-\d+|-\[\d[^\]]*\])?$/],
  ['border-color', /^border-(?!\d|collapse|separate|spacing|solid|dashed|dotted|double|none|hidden|[xytrblse]-)[\w[\]#./%()-]+$/],
  ['shadow', /^shadow(?:-(?:sm|md|lg|xl|2xl|none|inner))?$/],
  ['display', /^(?:block|inline-block|inline|flex|inline-flex|grid|inline-grid|hidden|contents|table)$/],
  ['flex-dir', /^flex-(?:row|col)(?:-reverse)?$/],
  ['items', /^items-/],
  ['justify', /^justify-/],
  ['gap-x', /^gap-x-/],
  ['gap-y', /^gap-y-/],
  ['w', /^w-/],
  ['h', /^h-/],
  ['min-h', /^min-h-/],
  ['max-w', /^max-w-/],
  ['p', /^p-/],
  ['px', /^px-/],
  ['py', /^py-/],
  ['pt', /^pt-/],
  ['pb', /^pb-/],
  ['pl', /^pl-/],
  ['pr', /^pr-/],
  ['m', /^-?m-/],
  ['mx', /^-?mx-/],
  ['my', /^-?my-/],
  ['mt', /^-?mt-/],
  ['mb', /^-?mb-/],
  ['ml', /^-?ml-/],
  ['mr', /^-?mr-/],
  ['opacity', /^opacity-/],
  ['overflow', /^overflow-(?:auto|hidden|visible|scroll|clip)$/],
  ['position', /^(?:static|fixed|absolute|relative|sticky)$/],
]
const GAP_ALL = /^gap-(?![xy]-)/

const groupOf = (cls: string): string | null => {
  // 변형(md:, hover:, dark:)은 그룹 앞에 붙여 따로 센다. 대괄호 안의 콜론은 변형이 아니다
  let depth = 0
  let cut = -1
  for (let i = 0; i < cls.length; i++) {
    const c = cls[i]
    if (c === '[') depth++
    else if (c === ']') depth--
    else if (c === ':' && depth === 0) cut = i
  }
  const variants = cut >= 0 ? cls.slice(0, cut + 1) : ''
  const base = (cut >= 0 ? cls.slice(cut + 1) : cls).replace(/^!/, '')
  if (GAP_ALL.test(base)) return `${variants}gap`
  for (const [g, re] of GROUPS) if (re.test(base)) return variants + g
  return null
}

export function twMerge(...inputs: ClassValue[]): string {
  const list = clsx(...inputs).split(/\s+/).filter(Boolean)
  const last = new Map<string, number>()
  list.forEach((c, i) => {
    const g = groupOf(c)
    if (g) last.set(g, i)
  })
  return list.filter((c, i) => {
    const g = groupOf(c)
    return !g || last.get(g) === i
  }).join(' ')
}

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(...inputs))
