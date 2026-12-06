import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { analyze } from '../lint/analyze'
import { clearAll, getKeys, getWork, listVersions, open, removeKey, setKey } from './db'
import { addVersion, createWork } from './works'

describe('키 저장', () => {
  test('넣기, 읽기, 덮어쓰기, 지우기', async () => {
    expect(await getKeys()).toEqual({})
    await setKey('anthropic', '  sk-ant-1 ')
    await setKey('openai', 'sk-2')
    expect(await getKeys()).toEqual({ anthropic: 'sk-ant-1', openai: 'sk-2' })
    await setKey('openai', 'sk-3')
    expect((await getKeys()).openai).toBe('sk-3')
    await removeKey('anthropic')
    expect(await getKeys()).toEqual({ openai: 'sk-3' })
  })
  test('이 기기 데이터 지우기는 키도 지운다', async () => {
    await setKey('anthropic', 'sk-ant-9')
    await clearAll()
    expect(await getKeys()).toEqual({})
  })
  test('localStorage 에는 쓰지 않는다', async () => {
    await setKey('anthropic', 'sk-ant-5')
    expect(typeof localStorage === 'undefined' || localStorage.length === 0).toBe(true)
    await clearAll()
  })
})

describe('v1 저장소 올리기', () => {
  test('옛 데이터가 남고 keys 칸이 생긴다', async () => {
    const db = await open()
    db.close()
    // v1 모양만 가진 새 저장소를 만들어 v2 로 올린다
    const { IDBFactory } = await import('fake-indexeddb')
    const g = globalThis as unknown as { indexedDB: IDBFactory }
    g.indexedDB = new IDBFactory()
    const v1 = await new Promise<IDBDatabase>((res) => {
      const r = indexedDB.open('kiln', 1)
      r.onupgradeneeded = () => {
        r.result.createObjectStore('works', { keyPath: 'id' })
        r.result.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
      }
      r.onsuccess = () => res(r.result)
    })
    const code = '<p>hi</p>'
    const tx = v1.transaction('works', 'readwrite')
    tx.objectStore('works').put({ id: 'old', name: '옛 작업', lang: 'html', currentId: 'v', example: false, createdAt: 1, updatedAt: 1 })
    await new Promise((r) => (tx.oncomplete = r))
    v1.close()
    const { resetConnection } = await import('./db')
    resetConnection()
    expect((await getWork('old'))?.name).toBe('옛 작업')
    await setKey('openai', 'sk-x')
    expect((await getKeys()).openai).toBe('sk-x')
    const { work, version } = await createWork({ projectId: 'p1', name: 'n', lang: 'html', code, analysis: analyze('html', code) })
    const r = await addVersion(work, version, 'lane:claude', code, analyze('html', code), { model: 'm', ms: 1200, tokens: 9 })
    expect((await listVersions(work.id)).find((v) => v.id === r.version.id)?.meta).toEqual({ model: 'm', ms: 1200, tokens: 9 })
  })
})

describe('Figma 토큰', () => {
  test('AI 키 목록에 안 나오고 이 기기 데이터 지우기로 지워진다', async () => {
    const { getFigmaToken, setFigmaToken } = await import('./db')
    await clearAll()
    await setFigmaToken('  figd_1 ')
    expect(await getFigmaToken()).toBe('figd_1')
    expect(await getKeys()).toEqual({})
    await clearAll()
    expect(await getFigmaToken()).toBe('')
  })
})
