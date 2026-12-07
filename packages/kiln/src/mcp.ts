import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { check, fix, resolveStyle, tokens, localize } from './core'

const style = {
  design: z.string().optional().describe('Contents of a DESIGN.md (YAML front matter). Omit to use the default style.'),
  style: z.string().optional().describe('A Kiln style code, e.g. kiln1.h220.r8.s100.u4.mcalm.f1. Use instead of design.'),
  outLang: z.enum(['en', 'ko']).optional().describe('Language of messages and fixes. Default en.'),
}
const lang = z.enum(['react', 'html']).describe('react for TSX/JSX, html for HTML')

const text = (t: string) => ({ content: [{ type: 'text' as const, text: t }] })
const fail = (e: unknown) => ({ isError: true, content: [{ type: 'text' as const, text: e instanceof Error ? e.message : String(e) }] })

export async function serve() {
  const server = new McpServer({ name: 'kiln', version: '0.1.0' })

  server.registerTool(
    'check_code',
    { description: 'Check UI code against a design style. Returns violations (rule, line, message, fix) and a 0-100 score.', inputSchema: { code: z.string(), lang, ...style } },
    ({ code, lang, design, style, outLang }) => {
      try {
        const s = resolveStyle({ design, style })
        const r = check(lang, code, s)
        const out = {
          style: s.source,
          score: r.score,
          errors: r.errors,
          warnings: r.warnings,
          parseError: r.parseError ?? null,
          violations: localize(r.findings, outLang ?? 'en').map((v) => ({ rule: v.ruleId, severity: v.severity, line: v.line, col: v.col, message: v.message, fix: v.how, fixable: v.fixable })),
        }
        return text(JSON.stringify(out, null, 2))
      } catch (e) {
        return fail(e)
      }
    },
  )

  server.registerTool(
    'suggest_fix',
    { description: 'Apply the safe automatic fixes and return the fixed code plus how many violations remain.', inputSchema: { code: z.string(), lang, ...style } },
    ({ code, lang, design, style }) => {
      try {
        const r = fix(lang, code, resolveStyle({ design, style }))
        return text(JSON.stringify({ fixed: r.fixed, remaining: r.remaining, code: r.text }, null, 2))
      } catch (e) {
        return fail(e)
      }
    },
  )

  server.registerTool(
    'get_tokens',
    { description: 'Export the design tokens of a style as DESIGN.md, CSS variables or JSON.', inputSchema: { format: z.enum(['css', 'json', 'md']).default('css'), ...style } },
    ({ format, design, style }) => {
      try {
        return text(tokens(resolveStyle({ design, style }), format))
      } catch (e) {
        return fail(e)
      }
    },
  )

  await server.connect(new StdioServerTransport())
}
