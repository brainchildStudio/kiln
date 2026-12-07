import { execFileSync, spawnSync, spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { beforeAll, describe, expect, test } from 'vitest'

const root = resolve(__dirname, '../../..')
const cli = resolve(root, 'packages/kiln/dist/cli.js')
const example = resolve(root, 'src/lint/vendor/transfer-confirm.example.tsx')
const run = (...args: string[]) => spawnSync('node', [cli, ...args], { encoding: 'utf8' })

beforeAll(() => {
  execFileSync('node', [resolve(root, 'node_modules/vite/bin/vite.js'), 'build', '--config', resolve(root, 'packages/kiln/vite.config.ts')], { cwd: root, stdio: 'pipe' })
}, 120_000)

describe('kiln CLI', () => {
  test('check lists violations and exits 1', () => {
    const r = run('check', example)
    expect(r.status).toBe(1)
    expect(r.stdout).toContain('color/token-only')
    expect(r.stdout).toContain('42 violations')
  })

  test('messages and fixes are English by default, Korean with --lang ko', () => {
    const en = run('check', example).stdout
    // 「」 and quotes hold text copied from the checked code
    // and the Korean-tone rules name the Korean endings on purpose (해요, 합니다)
    const outside = en.replace(/「[^」]*」/g, '').replace(/"[^"]*"/g, '').replace(/\((?:for example )?~[^)]*\)|해요|합니다/g, '')
    expect(outside).not.toMatch(/[가-힣]/)
    expect(en).toContain('is not in the style')
    expect(run('check', example, '--lang', 'ko').stdout).toContain('직접 썼어요')
  })
  test('check --json', () => {
    const r = run('check', example, '--json')
    const j = JSON.parse(r.stdout)
    expect(j.files[0].violations).toHaveLength(42)
    expect(j.files[0].violations[0]).toMatchObject({ rule: expect.any(String), line: expect.any(Number), fix: expect.any(String) })
  })

  test('--style changes the config and a bad code is rejected', () => {
    expect(run('check', example, '--style', 'kiln1.h220.r8.s100.u8.mcalm.f1').status).toBe(1)
    const bad = run('check', example, '--style', 'nope')
    expect(bad.status).toBe(2)
    expect(bad.stderr).toContain('Not a Kiln style code')
  })

  test('--design reads a DESIGN.md exported by tokens', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kiln-'))
    const md = run('tokens', '--style', 'kiln1.h220.r8.s100.u4.mcalm.f1', '--format', 'md').stdout
    writeFileSync(join(dir, 'DESIGN.md'), md)
    const r = run('check', example, '--design', join(dir, 'DESIGN.md'))
    expect(r.stdout).toContain('Style: design')
  })

  test('fix --write lowers the violation count', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kiln-'))
    const f = join(dir, 'a.tsx')
    copyFileSync(example, f)
    expect(run('fix', f, '--write').status).toBe(0)
    expect(readFileSync(f, 'utf8')).toContain('var(--')
    expect(JSON.parse(run('check', f, '--json').stdout).files[0].violations).toHaveLength(14)
  })

  test('tokens css and json', () => {
    expect(run('tokens').stdout).toContain('--accent-default')
    expect(() => JSON.parse(run('tokens', '--format', 'json').stdout)).not.toThrow()
  })
})

describe('kiln MCP (stdio)', () => {
  test('initialize, tools/list, check_code', async () => {
    const p = spawn('node', [cli, 'mcp'], { stdio: ['pipe', 'pipe', 'inherit'] })
    const lines: string[] = []
    let buf = ''
    const waiters: (() => void)[] = []
    p.stdout.on('data', (d) => {
      buf += d
      const parts = buf.split('\n')
      buf = parts.pop()!
      lines.push(...parts.filter(Boolean))
      waiters.splice(0).forEach((w) => w())
    })
    const send = (m: object) => p.stdin.write(JSON.stringify(m) + '\n')
    const reply = async (id: number) => {
      for (;;) {
        const hit = lines.map((l) => JSON.parse(l)).find((m) => m.id === id)
        if (hit) return hit
        await new Promise<void>((r) => waiters.push(r))
      }
    }
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } })
    expect((await reply(1)).result.serverInfo.name).toBe('kiln')
    send({ jsonrpc: '2.0', method: 'notifications/initialized' })
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
    expect((await reply(2)).result.tools.map((t: { name: string }) => t.name).sort()).toEqual(['check_code', 'get_tokens', 'suggest_fix'])
    send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'check_code', arguments: { code: readFileSync(example, 'utf8'), lang: 'react' } } })
    const out = JSON.parse((await reply(3)).result.content[0].text)
    expect(out.violations).toHaveLength(42)
    expect(out.score).toBeLessThan(100)
    p.kill()
  }, 30_000)
})
