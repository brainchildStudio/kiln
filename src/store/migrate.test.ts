import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { getKeys, getProject, getWork, listProjects, listVersions, listWorks, open, resetConnection } from './db'

// v2 저장소(프로젝트 없음)를 손으로 만들고, v3 로 열었을 때 기존 데이터가 그대로 기본 프로젝트에 들어가는지 본다
function seedV2(works: object[], versions: object[], keys: object[]) {
  return new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('kiln', 2)
    req.onupgradeneeded = () => {
      const db = req.result
      db.createObjectStore('works', { keyPath: 'id' })
      db.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
      db.createObjectStore('keys', { keyPath: 'provider' })
    }
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction(['works', 'versions', 'keys'], 'readwrite')
      works.forEach((w) => tx.objectStore('works').put(w))
      versions.forEach((v) => tx.objectStore('versions').put(v))
      keys.forEach((k) => tx.objectStore('keys').put(k))
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => reject(tx.error)
    }
    req.onerror = () => reject(req.error)
  })
}

describe('v2 에서 v3 로 올리기', () => {
  test('기존 작업은 기본 프로젝트 하나로 들어가고 판과 키는 그대로', async () => {
    const w = (id: string, createdAt: number, updatedAt: number) => ({ id, name: `작업 ${id}`, lang: 'react', currentId: `v-${id}`, example: false, createdAt, updatedAt })
    const v = (id: string) => ({ id: `v-${id}`, workId: id, parentId: null, source: 'original', lang: 'react', code: `<div>${id}</div>`, violations: [], score: 100, exceptions: [], createdAt: 5 })
    await seedV2([w('a', 10, 20), w('b', 30, 40)], [v('a'), v('b')], [{ provider: 'anthropic', key: 'sk-test', savedAt: 1 }])
    resetConnection()
    await open()

    const projects = await listProjects()
    expect(projects).toHaveLength(1)
    expect(projects[0].style).toEqual({ kind: 'default' })
    expect(projects[0].createdAt).toBe(10)
    expect(projects[0].updatedAt).toBe(40)

    const works = await listWorks()
    expect(works.map((x) => x.id).sort()).toEqual(['a', 'b'])
    for (const x of works) {
      expect(x.projectId).toBe(projects[0].id)
      expect(x.bench).toBe('screen')
    }
    expect((await getWork('a'))!.name).toBe('작업 a')
    expect((await listVersions('b'))[0].code).toBe('<div>b</div>')
    expect(await getKeys()).toEqual({ anthropic: 'sk-test' })
    expect(await getProject(projects[0].id)).toBeTruthy()
  })

  test('작업이 없던 저장소는 프로젝트를 만들지 않는다', async () => {
    ;(await open()).close()
    await new Promise<void>((r) => {
      resetConnection()
      const d = indexedDB.deleteDatabase('kiln')
      d.onsuccess = () => r()
    })
    await seedV2([], [], [])
    resetConnection()
    await open()
    expect(await listProjects()).toEqual([])
  })
})
