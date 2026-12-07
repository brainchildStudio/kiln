// 굽기 묶음: 코드 파일, 스타일 CSS, 점수 보고서(md)를 zip 한 덩어리로 만든다. 브라우저 안에서만 돈다.
import { strToU8, zipSync } from 'fflate'
import { fileOf } from '../lint/fileOf'
import { RULES } from '../lint/vendor/rules/rules.ts'
import type { Source, Version } from '../store/db'
import { exceptedFindings, openFindings } from '../store/exceptions'
import { t, type Key } from '../i18n'

// 점수 보고서 파일(md)에 들어가는 이름. 파일 내용은 언어와 무관하게 한국어로 고정한다
export const SOURCE_NAME: Record<Source, string> = { original: '원본', autofix: '자동 고침', 'lane:claude': 'Claude', 'lane:gpt': 'GPT', manual: '직접 고침', fired: '구운 버전', image: '이미지에서', site: '다시 가져옴' }

/** 화면에 보이는 버전 이름 */
export const sourceName = (s: Source) => t(`src.v.${s}` as Key)

export interface Bundle {
  workName: string
  /** 굽는 버전(지금 버전) */
  version: Version
  /** 작업의 모든 버전(이력용) */
  versions: Version[]
  tokensCss: string
  /** 하네스에서 복사한 파일 머리에 적힌 출처 커밋(없으면 빈 문자열) */
  checkerCommit: string
  parts: { code: boolean; tokens: boolean; report: boolean }
}

/** 복사한 토큰 CSS 첫 줄 `출처: ai-design-harness @ <hash>` 에서 커밋을 읽는다 */
export const checkerCommitOf = (css: string) => css.match(/ai-design-harness @ ([0-9a-f]{7,40})/)?.[1] ?? ''

export const ZIP_NAME = (workName: string) => `${workName.trim().replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ') || 'kiln'}-kiln.zip`

const stamp = (t: number) => {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function buildReport(b: Bundle): string {
  const v = b.version
  const open = openFindings(v)
  const excepted = exceptedFindings(v)
  const L: string[] = []
  L.push(`규칙 ${RULES.length}개, 고칠 곳 ${open.length}, 예외 ${excepted.length}`)
  L.push('')
  L.push(`# ${b.workName} 점수 보고서`)
  L.push('')
  L.push(`- 점수: ${v.score}점 (오류 ${open.filter((f) => f.severity === 'error').length}, 경고 ${open.filter((f) => f.severity === 'warn').length})`)
  L.push(`- 구운 버전: ${SOURCE_NAME[v.source]}`)
  L.push(`- 코드: ${v.lang === 'react' ? 'React + Tailwind' : 'HTML'}`)
  L.push(`- 검사기 출처: ai-design-harness${b.checkerCommit ? ` @ ${b.checkerCommit}` : ''}`)
  L.push('')
  L.push('## 규칙별 결과')
  L.push('')
  L.push('| 규칙 | 심각도 | 결과 | 고칠 곳 | 예외 |')
  L.push('|---|---|---|---|---|')
  for (const r of RULES) {
    const o = open.filter((f) => f.ruleId === r.id).length
    const x = excepted.filter((e) => e.finding.ruleId === r.id).length
    L.push(`| ${r.id} ${r.title} | ${r.severity === 'error' ? '오류' : '경고'} | ${o > 0 ? '고칠 곳' : x > 0 ? '예외' : '통과'} | ${o} | ${x} |`)
  }
  L.push('')
  L.push('## 예외와 사유')
  L.push('')
  if (excepted.length === 0) L.push('예외 없음')
  for (const { finding: f, rec } of excepted) L.push(`- ${f.ruleId} (${f.line}행): ${f.message}\n  - 사유: ${rec.reason.trim()}`)
  L.push('')
  L.push('## 버전 이력')
  L.push('')
  const byId = new Map(b.versions.map((x) => [x.id, x]))
  const depth = (x: Version) => {
    let d = 0
    for (let p = x.parentId ? byId.get(x.parentId) : undefined; p; p = p.parentId ? byId.get(p.parentId) : undefined) d++
    return d
  }
  for (const x of [...b.versions].sort((a, c) => a.createdAt - c.createdAt)) L.push(`${'  '.repeat(depth(x))}- ${SOURCE_NAME[x.source]}, ${x.score}점, 고칠 곳 ${openFindings(x).length}, ${stamp(x.createdAt)}`)
  L.push('')
  return L.join('\n')
}

export function buildZip(b: Bundle): Uint8Array {
  const files: Record<string, Uint8Array> = {}
  if (b.parts.code) files[fileOf(b.version.lang)] = strToU8(b.version.code)
  if (b.parts.tokens) files['tokens.css'] = strToU8(b.tokensCss)
  if (b.parts.report) files['kiln-report.md'] = strToU8(buildReport(b))
  return zipSync(files)
}
