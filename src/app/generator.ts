// 생성기 결과(v0, Lovable 내보내기 등) 다듬기. 코드 한 덩어리의 "use client" 를 지우고,
// 여러 파일 zip 은 진입 컴포넌트를 골라 같은 zip 안의 파일로 풀리는 import 를 한 파일로 붙인다(상대 경로, @/ 별칭).
// 허용 목록(src/preview/allow.ts)의 import 는 그대로 두고, 그 밖의 패키지는 남겨 둬 점검이 안내하게 한다.
import { strFromU8, unzipSync } from 'fflate'
import { t, type Key } from '../i18n'
import { isAllowedImport } from '../preview/allow'

export class GeneratorError extends Error {
  constructor(key: Key, vars?: Record<string, string | number>) {
    super(t(key, vars))
  }
}

export const MAX_ZIP_BYTES = 5 * 1024 * 1024
const MAX_FILE_BYTES = 500 * 1024
const MAX_FILES = 400

/** 파일 맨 앞의 "use client" 같은 지시어를 지운다(앞의 주석은 둔다) */
export const cleanSource = (code: string): string => code.replace(/^﻿/, '').replace(/^((?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*)(['"])use (?:client|server)\2;?[^\S\n]*\r?\n?/, '$1')

// ── import 읽기 ──
interface Named {
  imported: string
  local: string
}
interface Imp {
  source: string
  def?: string
  ns?: string
  named: Named[]
  /** import type 이거나 부품이 모두 type 이라 실행에 필요 없다 */
  typeOnly: boolean
  /** 부품 없는 import './x.css' */
  bare: boolean
}

const IMPORT_RE = /^[ \t]*import\s+(?:(type)\s+)?(?:([\s\S]*?)\s+from\s+)?(['"])([^'"\n]+)\3[ \t]*;?[ \t]*$/gm

function parseClause(clause: string): Pick<Imp, 'def' | 'ns' | 'named'> & { allType: boolean } {
  const out: Pick<Imp, 'def' | 'ns' | 'named'> = { named: [] }
  let rest = clause.trim()
  const brace = /\{([\s\S]*)\}/.exec(rest)
  let allType = false
  if (brace) {
    const items = brace[1].split(',').map((x) => x.trim()).filter(Boolean)
    const real = items.filter((x) => !/^type\s/.test(x))
    allType = items.length > 0 && real.length === 0
    for (const it of real) {
      const m = /^([\w$]+)(?:\s+as\s+([\w$]+))?$/.exec(it)
      if (m) out.named.push({ imported: m[1], local: m[2] ?? m[1] })
    }
    rest = rest.replace(brace[0], '').trim()
  }
  const ns = /\*\s+as\s+([\w$]+)/.exec(rest)
  if (ns) out.ns = ns[1]
  else {
    const def = /^([\w$]+)\s*,?$/.exec(rest)
    if (def) out.def = def[1]
  }
  return { ...out, allType }
}

/** 코드에서 import 문을 떼어 내고 읽은 것과 남은 본문을 돌려준다 */
export function takeImports(code: string): { imports: Imp[]; body: string } {
  const imports: Imp[] = []
  const body = code.replace(IMPORT_RE, (_all, type: string | undefined, clause: string | undefined, _q, source: string) => {
    if (clause === undefined) imports.push({ source, named: [], typeOnly: false, bare: true })
    else {
      const c = parseClause(clause)
      imports.push({ source, def: c.def, ns: c.ns, named: c.named, typeOnly: !!type || (c.allType && !c.def && !c.ns), bare: false })
    }
    return ''
  })
  return { imports, body }
}

// ── 파일 찾기 ──
const EXTS = ['', '.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts', '/index.jsx', '/index.js']
const dirOf = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf('/')))
function normalize(p: string): string {
  const out: string[] = []
  for (const s of p.split('/')) {
    if (s === '..') out.pop()
    else if (s && s !== '.') out.push(s)
  }
  return out.join('/')
}

/** import 경로를 zip 안 파일로. 상대 경로는 불러오는 파일 기준, @/ 는 프로젝트 루트(또는 src) 기준. 못 찾으면 null */
export function resolveLocal(files: Record<string, string>, from: string, spec: string): string | null {
  const hit = (base: string) => EXTS.map((e) => base + e).find((c) => c in files) ?? null
  if (spec.startsWith('.')) return hit(normalize(`${dirOf(from)}/${spec}`))
  if (spec.startsWith('@/') || spec.startsWith('~/')) {
    const rel = spec.slice(2)
    // 루트가 어디든(zip 맨 위 폴더, src/) 그 경로로 끝나는 파일 가운데 가장 얕은 것
    const found = Object.keys(files)
      .filter((p) => EXTS.some((e) => p.endsWith(`/${rel}${e}`) || p === rel + e))
      .sort((a, b) => a.length - b.length)
    return found[0] ?? null
  }
  return null
}
const isLocalSpec = (s: string) => s.startsWith('.') || s.startsWith('@/') || s.startsWith('~/')

const SKIP_ENTRY = /(^|\/)(node_modules|components\/ui)\/|\.d\.ts$|(^|\/)(layout|main|index|_app|_document|vite-env|entry\.client|entry\.server)\.(tsx|jsx)$|\.(test|spec|stories)\./
const ENTRY_TIERS = [/(^|\/)app\/page\.(tsx|jsx)$/, /(^|\/)pages\/index\.(tsx|jsx)$/, /(^|\/)src\/App\.(tsx|jsx)$/, /(^|\/)App\.(tsx|jsx)$/, /(^|\/)src\/pages\/Index\.(tsx|jsx)$/, /(^|\/)page\.(tsx|jsx)$/]

/** 진입 컴포넌트: page.tsx, App.tsx 순으로 정해진 자리, 없으면 첫 default export 가 있는 JSX 파일 */
export function pickEntry(files: Record<string, string>): string | null {
  const paths = Object.keys(files).filter((p) => /\.(tsx|jsx)$/.test(p) && !SKIP_ENTRY.test(p)).sort((a, b) => a.length - b.length || a.localeCompare(b))
  for (const re of ENTRY_TIERS) {
    const hit = paths.find((p) => re.test(p))
    if (hit) return hit
  }
  const jsx = paths.filter((p) => /\bexport\s+default\b/.test(files[p]) && /<[A-Za-z]/.test(files[p]))
  return jsx.find((p) => !/(^|\/)components\//.test(p)) ?? jsx[0] ?? null
}

// ── 붙이기 ──
interface Mod {
  path: string
  imports: Imp[]
  body: string
  /** 안쪽 파일에서 내보낸 이름 -> 이 파일 안의 이름 */
  exports: Map<string, string>
  deps: { imp: Imp; path: string }[]
}

const DECL = /^(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm

/** 안쪽 파일의 export 를 걷어 낸다. 이름 목록은 exports 에 모은다 */
function unexport(body: string, tag: string): { body: string; exports: Map<string, string> } {
  const exports = new Map<string, string>()
  let n = 0
  let out = body
    .replace(/^[ \t]*export\s+default\s+(async\s+function|function|class)\s*\*?\s*([A-Za-z_$][\w$]*)?/gm, (_a, kw: string, name?: string) => {
      const id = name ?? `__default_${tag}_${n++}`
      exports.set('default', id)
      return `${kw} ${id}`
    })
    .replace(/^[ \t]*export\s+default\s+([A-Za-z_$][\w$]*)\s*;?[ \t]*$/gm, (_a, id: string) => (exports.set('default', id), ''))
    .replace(/^[ \t]*export\s+default\s+/gm, () => {
      const id = `__default_${tag}_${n++}`
      exports.set('default', id)
      return `const ${id} = `
    })
    .replace(/^[ \t]*export\s+(?=(?:async\s+)?(?:function|const|let|var|class|interface|type|enum)\b)/gm, '')
  out = out.replace(/^[ \t]*export\s*\{([^}]*)\}\s*;?[ \t]*$/gm, (_a, list: string) => {
    for (const it of list.split(',').map((x) => x.trim()).filter(Boolean)) {
      const m = /^([\w$]+)(?:\s+as\s+([\w$]+))?$/.exec(it)
      if (m) exports.set(m[2] ?? m[1], m[1])
    }
    return ''
  })
  if (/^[ \t]*export\s+(?:\*|\{[^}]*\}\s*from)/m.test(out)) throw new GeneratorError('gen.reexport')
  for (const m of body.matchAll(/^[ \t]*export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) exports.set(m[1], m[1])
  return { body: out, exports }
}

const declared = (body: string) => [...body.matchAll(DECL)].map((m) => m[1])

export interface Merged {
  code: string
  /** 진입으로 고른 파일 */
  entry: string
  /** 한 파일로 붙인 파일 수(진입 포함) */
  files: number
}

/** files: 경로 -> 소스. entry 를 안 주면 pickEntry 로 고른다 */
export function mergeFiles(files: Record<string, string>, entryPath?: string): Merged {
  const entry = entryPath ?? pickEntry(files)
  if (!entry || !(entry in files)) throw new GeneratorError('gen.noEntry')
  const mods = new Map<string, Mod>()
  const order: Mod[] = []
  const visiting = new Set<string>()
  const visit = (path: string): Mod => {
    const seen = mods.get(path)
    if (seen) return seen
    const { imports, body } = takeImports(cleanSource(files[path]))
    const mod: Mod = { path, imports, body, exports: new Map(), deps: [] }
    mods.set(path, mod)
    visiting.add(path)
    for (const imp of imports) {
      if (imp.typeOnly || imp.bare || !isLocalSpec(imp.source) || isAllowedImport(imp.source)) continue
      const target = resolveLocal(files, path, imp.source)
      if (!target) throw new GeneratorError('gen.unresolved', { name: imp.source, file: path })
      if (!/\.(tsx|ts|jsx|js)$/.test(target)) continue
      if (!visiting.has(target)) visit(target)
      mod.deps.push({ imp, path: target })
    }
    visiting.delete(path)
    if (path !== entry) {
      const u = unexport(body, String(order.length))
      mod.body = u.body
      mod.exports = u.exports
    }
    order.push(mod)
    return mod
  }
  visit(entry)

  // 바깥 import 를 출처별로 모은다(같은 이름은 한 번만)
  const ext = new Map<string, { def?: string; ns?: string; named: Map<string, string> }>()
  const aliases = new Map<string, string[]>()
  for (const m of order) {
    const al: string[] = []
    for (const imp of m.imports) {
      if (imp.typeOnly || imp.bare) continue
      const dep = m.deps.find((d) => d.imp === imp)
      if (!dep) {
        const e = ext.get(imp.source) ?? { named: new Map<string, string>() }
        if (imp.def) e.def ??= imp.def
        if (imp.ns) e.ns ??= imp.ns
        for (const n of imp.named) e.named.set(n.local, n.imported)
        ext.set(imp.source, e)
        continue
      }
      const target = mods.get(dep.path)!
      if (imp.ns) throw new GeneratorError('gen.namespace', { name: imp.source })
      const bind = (want: string, local: string) => {
        if (target.path === entry) return
        const from = target.exports.get(want) ?? want
        if (from !== local) al.push(`const ${local} = ${from}`)
      }
      if (imp.def) bind('default', imp.def)
      for (const n of imp.named) bind(n.imported, n.local)
    }
    aliases.set(m.path, al)
  }

  // 파일 사이 같은 이름의 선언은 한 파일로 붙이면 부딪친다
  const owner = new Map<string, string>()
  for (const m of order) {
    for (const name of declared(m.body)) {
      const prev = owner.get(name)
      if (prev && prev !== m.path) throw new GeneratorError('gen.conflict', { name })
      owner.set(name, m.path)
    }
  }

  const head = [...ext].map(([source, e]) => {
    const parts: string[] = []
    if (e.def) parts.push(e.def)
    if (e.ns) parts.push(`* as ${e.ns}`)
    const named = [...e.named].map(([local, imported]) => (local === imported ? local : `${imported} as ${local}`))
    if (named.length) parts.push(`{ ${named.join(', ')} }`)
    return parts.length ? `import ${parts.join(', ')} from '${source}'` : `import '${source}'`
  })
  const blocks = order.map((m) => [...(aliases.get(m.path) ?? []), m.body.trim()].filter(Boolean).join('\n'))
  return { code: `${[...head, '', ...blocks.flatMap((b) => [b, ''])].join('\n').trim()}\n`, entry, files: order.length }
}

/** zip 한 개를 읽어 코드 한 파일로. 코드 파일만 풀고 node_modules 와 큰 파일은 건너뛴다 */
export function codeFromZip(zip: Uint8Array): Merged {
  if (zip.byteLength > MAX_ZIP_BYTES) throw new GeneratorError('gen.tooBig')
  let raw: Record<string, Uint8Array>
  try {
    let count = 0
    raw = unzipSync(zip, { filter: (f) => /\.(tsx?|jsx?)$/.test(f.name) && !/(^|\/)node_modules\//.test(f.name) && f.originalSize <= MAX_FILE_BYTES && ++count <= MAX_FILES })
  } catch {
    throw new GeneratorError('gen.badZip')
  }
  const files: Record<string, string> = {}
  for (const [p, bytes] of Object.entries(raw)) if (!p.endsWith('/')) files[p] = strFromU8(bytes)
  return mergeFiles(files)
}
