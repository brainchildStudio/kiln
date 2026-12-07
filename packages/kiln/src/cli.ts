import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { check, fix, FORMATS, langOf, localize, resolveStyle, tokens, type ExportKind, type OutLang, type ResolvedStyle } from './core'

const HELP = `kiln - check code against your DESIGN.md

Usage
  kiln check <files...> [--design DESIGN.md | --style kiln1....] [--json] [--lang en|ko]
  kiln fix <file> [--design ... | --style ...] [--write]
  kiln tokens [--design ... | --style ...] [--format css|json|md]
  kiln mcp                      start the MCP server (stdio)

Files: .tsx .jsx .html. Exit code 1 when violations are found.`

interface Args {
  pos: string[]
  design?: string
  style?: string
  format?: string
  json: boolean
  write: boolean
  /** 결과 문구 언어. 기본 영어 */
  lang: OutLang
}

function parseArgs(argv: string[]): Args {
  const a: Args = { pos: [], json: false, write: false, lang: 'en' }
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i]
    const val = () => {
      const v = argv[++i]
      if (v === undefined) throw new Error(`${t} needs a value`)
      return v
    }
    if (t === '--design') a.design = val()
    else if (t === '--style') a.style = val()
    else if (t === '--format') a.format = val()
    else if (t === '--json') a.json = true
    else if (t === '--lang') {
      const v = val()
      if (v !== 'en' && v !== 'ko') throw new Error('--lang must be en or ko')
      a.lang = v
    }
    else if (t === '--write') a.write = true
    else if (t.startsWith('--')) throw new Error(`Unknown option ${t}`)
    else a.pos.push(t)
  }
  return a
}

function styleOf(a: Args): ResolvedStyle {
  if (a.design !== undefined) {
    if (!existsSync(a.design)) throw new Error(`DESIGN.md not found: ${a.design}`)
    return resolveStyle({ design: readFileSync(a.design, 'utf8') })
  }
  return resolveStyle({ style: a.style })
}

function runCheck(a: Args): number {
  if (!a.pos.length) throw new Error('kiln check needs at least one file')
  const s = styleOf(a)
  const files = a.pos.map((file) => {
    const lang = langOf(file)
    if (!lang) throw new Error(`Unsupported file type: ${file} (use .tsx .jsx .html)`)
    if (!existsSync(file)) throw new Error(`File not found: ${file}`)
    const r = check(lang, readFileSync(file, 'utf8'), s)
    return { file, ...r, findings: localize(r.findings, a.lang) }
  })
  const total = files.reduce((n, f) => n + f.findings.length, 0) + files.filter((f) => f.parseError).length
  if (a.json) {
    const out = files.map((f) => ({
      file: f.file,
      score: f.score,
      errors: f.errors,
      warnings: f.warnings,
      parseError: f.parseError ?? null,
      violations: f.findings.map((v) => ({ rule: v.ruleId, severity: v.severity, line: v.line, col: v.col, message: v.message, fix: v.how, fixable: v.fixable })),
    }))
    console.log(JSON.stringify({ style: s.source, files: out, violations: total }, null, 2))
  } else {
    console.log(`Style: ${s.source}${s.note ? ` (${s.note})` : ''}`)
    for (const f of files) {
      console.log(`\n${f.file}  score ${f.score}  ${f.errors} errors, ${f.warnings} warnings`)
      if (f.parseError) console.log(`  ${f.parseError.line}  parse error  ${f.parseError.message}`)
      for (const v of f.findings) console.log(`  ${v.line}:${v.col}  ${v.severity.padEnd(5)}  ${v.ruleId}  ${v.message}\n        fix: ${v.how}${v.fixable ? '  [auto]' : ''}`)
    }
    const errors = files.reduce((n, f) => n + f.errors, 0)
    console.log(`\n${files.length} file${files.length === 1 ? '' : 's'}, ${total} violation${total === 1 ? '' : 's'} (${errors} errors)`)
  }
  return total > 0 ? 1 : 0
}

function runFix(a: Args): number {
  const file = a.pos[0]
  if (!file || a.pos.length > 1) throw new Error('kiln fix takes exactly one file')
  const lang = langOf(file)
  if (!lang) throw new Error(`Unsupported file type: ${file}`)
  if (!existsSync(file)) throw new Error(`File not found: ${file}`)
  const r = fix(lang, readFileSync(file, 'utf8'), styleOf(a))
  if (a.write) {
    writeFileSync(file, r.text)
    console.error(`${file}: fixed ${r.fixed}, ${r.remaining} remaining`)
  } else {
    process.stdout.write(r.text)
    console.error(`fixed ${r.fixed}, ${r.remaining} remaining (use --write to save)`)
  }
  return 0
}

function runTokens(a: Args): number {
  const f = (a.format ?? 'css') as ExportKind
  if (!FORMATS.includes(f)) throw new Error(`--format must be one of ${FORMATS.join(', ')}`)
  process.stdout.write(tokens(styleOf(a), f))
  return 0
}

async function main(): Promise<number> {
  const [cmd, ...rest] = process.argv.slice(2)
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    console.log(HELP)
    return 0
  }
  if (cmd === 'mcp') {
    const { serve } = await import('./mcp')
    await serve()
    return -1 // stay alive
  }
  const a = parseArgs(rest)
  if (cmd === 'check') return runCheck(a)
  if (cmd === 'fix') return runFix(a)
  if (cmd === 'tokens') return runTokens(a)
  throw new Error(`Unknown command ${cmd}\n\n${HELP}`)
}

main().then(
  (code) => {
    if (code >= 0) process.exitCode = code
  },
  (e: Error) => {
    console.error(`kiln: ${e.message}`)
    process.exitCode = 2
  },
)
