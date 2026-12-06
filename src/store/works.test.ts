import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { parseSync } from 'oxc-parser'
import { host } from '../lint/vendor/tools/ds-lint/host.ts'
import { analyze, autofix } from '../lint/analyze'
import example from '../lint/vendor/transfer-confirm.example.tsx?raw'
import { getWork, listTasks, listVersions, listWorks, putTask, removeWork, save, type Version, type Work } from './db'
import { addVersion, createWork, detectLang, guessName, isProtected, latestFetchOf, originOf, removeVersion, setCurrent } from './works'
import { newTask } from './tasks'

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

describe('작업 지우기와 판 보호', () => {
  const work: Work = { id: 'wx', projectId: 'p1', bench: 'screen', name: '일로 만든 작업', lang: 'react', currentId: 'a', example: false, createdAt: 1, updatedAt: 1 }
  const ver = (id: string, parentId: string | null, source: Version['source'], createdAt: number): Version => ({ id, workId: 'wx', parentId, source, lang: 'react', code: `<div>${id}</div>`, violations: [], score: 100, exceptions: [], createdAt })

  test('작업을 지우면 그 작업에 묶인 일(tasks)도 함께 지워지고 다른 일은 남는다', async () => {
    await save(work, [ver('a', null, 'lane:claude', 1)])
    const mine = { ...newTask({ projectId: 'p1', prompt: '러닝', refs: [], agents: ['anthropic'], target: 85, fallbackName: 'x' }), id: 'k-mine', workId: 'wx', repId: 'a', status: 'ready' as const }
    const other = { ...newTask({ projectId: 'p1', prompt: '다른', refs: [], agents: ['anthropic'], target: 85, fallbackName: 'x' }), id: 'k-other', workId: 'wother', status: 'ready' as const }
    await putTask(mine)
    await putTask(other)
    await removeWork('wx')
    expect((await listTasks('p1')).map((k) => k.id)).toEqual(['k-other'])
  })

  test('일로 만든 작업은 맨 첫 판이 원본처럼 보호되고 비교 기준이 된다', () => {
    const vs = [ver('a', null, 'lane:claude', 1), ver('b', 'a', 'lane:gpt', 2), ver('c', 'b', 'manual', 3)]
    expect(originOf(vs)!.id).toBe('a')
    expect(vs.map((v) => isProtected(v, vs))).toEqual([true, false, false])
    // 가져온 작업은 그대로 원본
    const imported = [ver('o', null, 'original', 1), ver('x', 'o', 'autofix', 2)]
    expect(originOf(imported)!.id).toBe('o')
  })
  test('다시 확인은 가장 최근에 받아 온 판과 견주고, 다시 가져온 판은 지울 수 있다', () => {
    const vs = [ver('o', null, 'original', 1), ver('x', 'o', 'autofix', 2), ver('s', 'o', 'site', 3), ver('y', 's', 'manual', 4)]
    expect(latestFetchOf(vs)!.id).toBe('s')
    expect(originOf(vs)!.id).toBe('o')
    expect(isProtected(vs[2], vs)).toBe(false)
    expect(latestFetchOf([ver('a', null, 'lane:claude', 1)])!.id).toBe('a')
  })

  test('첫 판은 지울 수 없고, 마지막 하나 남은 판을 지우려 해도 던진다(undefined 접근 없음)', async () => {
    const vs = [ver('a', null, 'lane:claude', 1), ver('b', 'a', 'lane:gpt', 2)]
    await expect(removeVersion(work, vs, 'a')).rejects.toThrow()
    const r = await removeVersion({ ...work, currentId: 'b' }, vs, 'b')
    expect(r.work.currentId).toBe('a')
    const lone = [{ ...ver('z', 'gone', 'manual', 5) }]
    await expect(removeVersion({ ...work, currentId: 'z' }, lone, 'z')).rejects.toThrow()
  })

  test('없는 판으로 지금 판을 바꾸려 하면 바꾸지 않는다', async () => {
    await save(work, [ver('a', null, 'lane:claude', 1)])
    expect(await setCurrent(work, 'deleted')).toBe(work)
    expect((await getWork('wx'))!.currentId).toBe('a')
  })
})
