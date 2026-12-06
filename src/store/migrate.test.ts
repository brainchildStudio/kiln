import 'fake-indexeddb/auto'
import { describe, expect, test } from 'vitest'
import { defaultProfile } from '../profile/model'
import { getDoc, getKeys, getProject, getScene, getWork, listModels, listProjects, listTasks, listVersions, listWorks, open, putDoc, putModel, putScene, removeModel, resetConnection } from './db'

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
    expect(projects[0].profile).toEqual(defaultProfile())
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

// v3 저장소(장면·3D 파일 칸 없음)를 v4 로 올려도 기존 데이터가 그대로이고 새 칸이 생기는지 본다
function seedV3(project: object, work: object) {
  return new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('kiln', 3)
    req.onupgradeneeded = () => {
      const db = req.result
      db.createObjectStore('works', { keyPath: 'id' })
      db.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
      db.createObjectStore('keys', { keyPath: 'provider' })
      db.createObjectStore('projects', { keyPath: 'id' })
    }
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction(['projects', 'works'], 'readwrite')
      tx.objectStore('projects').put(project)
      tx.objectStore('works').put(work)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => reject(tx.error)
    }
    req.onerror = () => reject(req.error)
  })
}

describe('v3 에서 v4 로 올리기', () => {
  test('기존 프로젝트와 작업은 그대로, 장면과 3D 파일 칸이 새로 생긴다', async () => {
    // 앞 시험이 열어 둔 연결을 닫아야 저장소를 지울 수 있다
    ;(await open()).close()
    resetConnection()
    await new Promise<void>((r) => {
      const d = indexedDB.deleteDatabase('kiln')
      d.onsuccess = () => r()
    })
    const project = { id: 'p1', name: '내 프로젝트', style: { kind: 'default' }, createdAt: 1, updatedAt: 2 }
    const work = { id: 'w1', projectId: 'p1', bench: 'screen', name: '작업', lang: 'react', currentId: 'v1', example: false, createdAt: 1, updatedAt: 2 }
    await seedV3(project, work)
    resetConnection()
    const db = await open()
    expect([...db.objectStoreNames].sort()).toEqual(['docs', 'keys', 'models', 'projects', 'scenes', 'tasks', 'versions', 'works'])
    expect((await getProject('p1'))!.name).toBe('내 프로젝트')
    // v5 로 함께 올라오며 프로필이 기본값으로 붙는다
    expect((await getProject('p1'))!.profile).toEqual(defaultProfile())
    expect((await getWork('w1'))!.bench).toBe('screen')

    // 새 칸에 쓰고 읽는다. 3D 파일은 프로젝트별로 나뉜다
    await putScene({ workId: 'w3', state: { assetId: 'm1' }, size: 1024, angles: ['front'], firedSig: null, updatedAt: 5 })
    expect((await getScene('w3'))!.size).toBe(1024)
    const blob = new Blob([new Uint8Array([103, 108, 84, 70])])
    await putModel({ id: 'm1', projectId: 'p1', name: '몽이', kind: 'character', blob, createdAt: 1 })
    await putModel({ id: 'm2', projectId: 'p2', name: '다른 프로젝트', kind: 'icon', blob, createdAt: 2 })
    expect((await listModels('p1')).map((m) => m.id)).toEqual(['m1'])
    await removeModel('m1')
    expect(await listModels('p1')).toEqual([])
  })
})

// v4 저장소(프로젝트에 프로필 없음)를 v5 로 올리면 기본 프로필이 붙고 나머지는 그대로
describe('v4 에서 v5 로 올리기', () => {
  test('프로필이 없던 프로젝트에 기본 프로필이 붙고, 이미 있는 프로필은 그대로', async () => {
    ;(await open()).close()
    resetConnection()
    await new Promise<void>((r) => {
      const d = indexedDB.deleteDatabase('kiln')
      d.onsuccess = () => r()
    })
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('kiln', 4)
      req.onupgradeneeded = () => {
        const db = req.result
        db.createObjectStore('works', { keyPath: 'id' })
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
        db.createObjectStore('keys', { keyPath: 'provider' })
        db.createObjectStore('projects', { keyPath: 'id' })
        db.createObjectStore('scenes', { keyPath: 'workId' })
        db.createObjectStore('models', { keyPath: 'id' }).createIndex('projectId', 'projectId')
      }
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction(['projects'], 'readwrite')
        tx.objectStore('projects').put({ id: 'a', name: 'A', style: { kind: 'default' }, createdAt: 1, updatedAt: 2 })
        tx.objectStore('projects').put({ id: 'b', name: 'B', style: { kind: 'default' }, profile: { ...defaultProfile(), accent: '#2563eb' }, createdAt: 1, updatedAt: 2 })
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
    })
    resetConnection()
    await open()
    expect((await getProject('a'))!.profile).toEqual(defaultProfile())
    expect((await getProject('b'))!.profile!.accent).toBe('#2563eb')
    expect((await getProject('a'))!.name).toBe('A')
  })
})

describe('v5 에서 v6 로 올리기', () => {
  test('기존 프로젝트와 작업은 그대로, 문서 칸이 새로 생겨 쓰고 읽는다', async () => {
    ;(await open()).close()
    resetConnection()
    await new Promise<void>((r) => {
      const d = indexedDB.deleteDatabase('kiln')
      d.onsuccess = () => r()
    })
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('kiln', 5)
      req.onupgradeneeded = () => {
        const db = req.result
        db.createObjectStore('works', { keyPath: 'id' })
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
        db.createObjectStore('keys', { keyPath: 'provider' })
        db.createObjectStore('projects', { keyPath: 'id' })
        db.createObjectStore('scenes', { keyPath: 'workId' })
        db.createObjectStore('models', { keyPath: 'id' }).createIndex('projectId', 'projectId')
      }
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction(['projects', 'works'], 'readwrite')
        tx.objectStore('projects').put({ id: 'a', name: 'A', style: { kind: 'default' }, profile: defaultProfile(), createdAt: 1, updatedAt: 2 })
        tx.objectStore('works').put({ id: 'w1', projectId: 'a', bench: '3d', name: '3D', lang: 'html', currentId: '', example: false, createdAt: 1, updatedAt: 2 })
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
    })
    resetConnection()
    const db = await open()
    expect([...db.objectStoreNames]).toContain('docs')
    expect((await getProject('a'))!.name).toBe('A')
    expect((await getWork('w1'))!.bench).toBe('3d')
    await putDoc({ workId: 's1', kind: 'sns', body: { follow: true, accent: '', cards: [] }, firedSig: null, updatedAt: 3 })
    expect((await getDoc('s1'))!.kind).toBe('sns')
  })
})

describe('v6 에서 v7 로 올리기', () => {
  test('기존 프로젝트는 그대로, 스타일 다이얼 칸만 비어 있는 채로 붙고 이미 있는 값은 건드리지 않는다', async () => {
    ;(await open()).close()
    resetConnection()
    await new Promise<void>((r) => {
      const d = indexedDB.deleteDatabase('kiln')
      d.onsuccess = () => r()
    })
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('kiln', 6)
      req.onupgradeneeded = () => {
        const db = req.result
        db.createObjectStore('works', { keyPath: 'id' })
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
        db.createObjectStore('keys', { keyPath: 'provider' })
        db.createObjectStore('projects', { keyPath: 'id' })
        db.createObjectStore('scenes', { keyPath: 'workId' })
        db.createObjectStore('models', { keyPath: 'id' }).createIndex('projectId', 'projectId')
        db.createObjectStore('docs', { keyPath: 'workId' })
      }
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction(['projects'], 'readwrite')
        tx.objectStore('projects').put({ id: 'a', name: 'A', style: { kind: 'default' }, profile: { ...defaultProfile(), accent: '#2563eb' }, createdAt: 1, updatedAt: 2 })
        tx.objectStore('projects').put({ id: 'b', name: 'B', style: { kind: 'default' }, profile: defaultProfile(), dials: { radius: 12 }, createdAt: 1, updatedAt: 2 })
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
    })
    resetConnection()
    const a = (await getProject('a'))!
    expect(a.name).toBe('A')
    expect(a.profile!.accent).toBe('#2563eb')
    expect(a.dials).toEqual({})
    expect((await getProject('b'))!.dials).toEqual({ radius: 12 })
  })
})

// v7 저장소를 v8 로 올리면 tasks 칸이 생기고 기존 데이터는 그대로
describe('v7 에서 v8 로 올리기', () => {
  test('작업 목록 칸이 생기고 프로젝트는 그대로', async () => {
    ;(await open()).close()
    resetConnection()
    await new Promise<void>((r) => {
      const d = indexedDB.deleteDatabase('kiln')
      d.onsuccess = () => r()
    })
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('kiln', 7)
      req.onupgradeneeded = () => {
        const db = req.result
        db.createObjectStore('works', { keyPath: 'id' })
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('workId', 'workId')
        db.createObjectStore('keys', { keyPath: 'provider' })
        db.createObjectStore('scenes', { keyPath: 'workId' })
        db.createObjectStore('models', { keyPath: 'id' }).createIndex('projectId', 'projectId')
        db.createObjectStore('docs', { keyPath: 'workId' })
        db.createObjectStore('projects', { keyPath: 'id' })
      }
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction('projects', 'readwrite')
        tx.objectStore('projects').put({ id: 'a', name: 'A', style: { kind: 'default' }, profile: defaultProfile(), dials: {}, createdAt: 1, updatedAt: 2 })
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => reject(tx.error)
      }
      req.onerror = () => reject(req.error)
    })
    resetConnection()
    const db = await open()
    expect([...db.objectStoreNames]).toContain('tasks')
    expect((await getProject('a'))!.name).toBe('A')
    expect(await listTasks('a')).toEqual([])
  })
})
