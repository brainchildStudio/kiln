import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { parseSync } from 'oxc-parser'
import { host } from '../lint/vendor/tools/ds-lint/host.ts'
import { analyze, autofix } from '../lint/analyze'
import example from '../lint/vendor/transfer-confirm.example.tsx?raw'
import { getWork, listVersions, listWorks, removeWork } from './db'
import { addVersion, createWork, detectLang, guessName } from './works'

host.parse = parseSync as never

describe('저장소', () => {
  test('작업 만들기, 자동 고침 판, 삭제', async () => {
    const { work, version } = await createWork({ projectId: 'p1', name: '송금', lang: 'react', code: example, analysis: analyze('react', example), example: true })
    expect(version.source).toBe('original')
    expect(version.violations).toHaveLength(42)
    const fixed = autofix('react', example).text
    const r = await addVersion(work, version, 'autofix', fixed, analyze('react', fixed))
    expect(r.version.parentId).toBe(version.id)
    expect(r.version.violations).toHaveLength(14)
    expect((await getWork(work.id))!.currentId).toBe(r.version.id)
    const vs = await listVersions(work.id)
    expect(vs.map((v) => v.source)).toEqual(['original', 'autofix'])
    await removeWork(work.id)
    expect(await getWork(work.id)).toBeUndefined()
    expect(await listVersions(work.id)).toEqual([])
    expect(await listWorks()).toEqual([])
  })
})

describe('가져오기 보조', () => {
  test('언어 감지', () => {
    expect(detectLang('')).toBeNull()
    expect(detectLang('<!doctype html><html></html>')).toBe('html')
    expect(detectLang('<div class="a">hi</div>')).toBe('html')
    expect(detectLang('export default function A(){ return <div className="a"/> }')).toBe('react')
  })
  test('이름 짓기', () => {
    expect(guessName('html', '<h1>요금제 안내</h1>')).toBe('요금제 안내')
    expect(guessName('react', 'export function TransferConfirm(){ return <div/> }')).toBe('Transfer Confirm')
  })
})
