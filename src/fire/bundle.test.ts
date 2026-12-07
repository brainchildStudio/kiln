import { describe, expect, test } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Finding } from '../lint/analyze'
import type { Version } from '../store/db'
import { SOURCE_NAME, ZIP_NAME, buildReport, buildZip, checkerCommitOf, type Bundle } from './bundle'

const f = (n: number, ruleId: string, severity: 'error' | 'warn', line: number): Finding => ({ n, ruleId, severity, message: `문구 ${n}`, how: '', line, col: 3, snippet: '', fixable: false, el: null })
const ver = (o: Partial<Version>): Version => ({ id: 'a', workId: 'w', parentId: null, source: 'original', lang: 'react', code: 'export default function A() { return <div /> }\n', violations: [], score: 100, exceptions: [], createdAt: 1_700_000_000_000, ...o })

const orig = ver({ id: 'o', violations: [f(1, 'copy/haeyo', 'warn', 9)], score: 98 })
const manual = ver({ id: 'm', parentId: 'o', source: 'manual', violations: [f(1, 'copy/haeyo', 'warn', 9)], exceptions: [{ ruleId: 'copy/haeyo', line: 9, col: 3, reason: '법적 고지 원문이라 그대로 둠' }], score: 100, createdAt: 1_700_000_100_000 })
const bundle = (o: Partial<Bundle> = {}): Bundle => ({ workName: '송금 확인 화면', version: manual, versions: [orig, manual], tokensCss: ':root { --x: 1; }\n', checkerCommit: 'df625bef91ed', parts: { code: true, tokens: true, report: true }, ...o })

describe('확정 묶음', () => {
  test('zip 에는 코드, 토큰 CSS, 보고서가 들어 있다', () => {
    const files = unzipSync(buildZip(bundle()))
    expect(Object.keys(files).sort()).toEqual(['kiln-report.md', 'tokens.css', 'work.tsx'])
    expect(strFromU8(files['work.tsx'])).toBe(manual.code)
    expect(strFromU8(files['tokens.css'])).toBe(':root { --x: 1; }\n')
    expect(strFromU8(files['kiln-report.md'])).toContain('송금 확인 화면 점수 보고서')
  })
  test('html 판은 .html, 체크를 끈 파일은 빠진다', () => {
    const html = ver({ id: 'h', lang: 'html', code: '<h1>a</h1>' })
    const files = unzipSync(buildZip(bundle({ version: html, versions: [html], parts: { code: true, tokens: false, report: false } })))
    expect(Object.keys(files)).toEqual(['work.html'])
  })
  test('보고서 첫 줄과 예외 사유, 이력, 검사기 출처', () => {
    const md = buildReport(bundle())
    expect(md.split('\n')[0]).toBe(`규칙 ${RULES.length}개, 고칠 곳 0, 예외 1`)
    expect(md).toContain('점수: 100점')
    expect(md).toContain('사유: 법적 고지 원문이라 그대로 둠')
    expect(md).toContain('| copy/haeyo 설명 문장은 해요체 | 경고 | 예외 | 0 | 1 |')
    expect(md).toContain('- 원본, 98점, 고칠 곳 1')
    expect(md).toContain('  - 직접 고침, 100점, 고칠 곳 0')
    expect(md).toContain('ai-design-harness @ df625bef91ed')
    expect(md).not.toContain('—')
  })
  test('예외가 없으면 예외 없음, 사유가 빈 예외는 고칠 곳으로 센다', () => {
    const clean = ver({ id: 'c' })
    expect(buildReport(bundle({ version: clean, versions: [clean] }))).toContain('예외 없음')
    const blank = ver({ id: 'b', violations: [f(1, 'copy/haeyo', 'warn', 9)], exceptions: [{ ruleId: 'copy/haeyo', line: 9, col: 3, reason: '  ' }] })
    expect(buildReport(bundle({ version: blank, versions: [blank] })).split('\n')[0]).toBe(`규칙 ${RULES.length}개, 고칠 곳 1, 예외 0`)
  })
  test('파일 이름과 출처 읽기', () => {
    expect(ZIP_NAME('송금 확인 화면')).toBe('송금 확인 화면-kiln.zip')
    expect(ZIP_NAME('a/b:c')).toBe('a b c-kiln.zip')
    expect(checkerCommitOf('/* 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. x */')).toBe('df625bef91edb5059adabf0d29ec2574118b6d94')
    expect(SOURCE_NAME.fired).toBe('구운 버전')
  })
})
