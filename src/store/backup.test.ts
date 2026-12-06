import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, test } from 'vitest'
import { defaultProfile } from '../profile/model'
import { BackupError, backupText, exportAll, importAll, parseBackup } from './backup'
import { clearAll, getKeys, listModels, listProjects, listVersions, listWorks, getDoc, getScene, putDoc, putModel, putScene, saveProject, save, setKey, writeAll, type Project, type Version, type Work } from './db'

const project: Project = { id: 'p1', name: '프로젝트', style: { kind: 'default' }, profile: { ...defaultProfile(), name: '달빛', accent: '#2563eb' }, createdAt: 1, updatedAt: 2 }
const work: Work = { id: 'w1', projectId: 'p1', bench: 'screen', name: '시안', lang: 'react', currentId: 'v2', example: false, createdAt: 1, updatedAt: 2 }
const work3d: Work = { id: 'w3', projectId: 'p1', bench: '3d', name: '3D', lang: 'html', currentId: '', example: false, createdAt: 1, updatedAt: 2 }
const ver = (id: string, parentId: string | null): Version => ({
  id,
  workId: 'w1',
  parentId,
  source: parentId ? 'manual' : 'original',
  lang: 'react',
  code: `<div>${id}</div>`,
  violations: [{ n: 1, ruleId: 'R1', severity: 'warn', message: 'm', how: 'h', line: 1, col: 2, snippet: 's', fixable: false, el: null }],
  score: 93,
  exceptions: [{ ruleId: 'R1', line: 1, col: 2, reason: '이유' }],
  createdAt: 5,
})
const workStudio: Work = { id: 'ws', projectId: 'p1', bench: 'studio', name: '명함', lang: 'html', currentId: '', example: false, createdAt: 1, updatedAt: 2 }
const studioBody = { print: 'card', style: 'a', size: 'card', mark: 'ring', accent: '#2563eb' }
const workIcon: Work = { id: 'wi', projectId: 'p1', bench: 'icon', name: '아이콘', lang: 'html', currentId: '', example: false, createdAt: 1, updatedAt: 2 }
const iconBody = { mark: 'arch', shape: 'soft', bg: 'solid', glyph: 70, word: 'Moon', weight: 900, accent: '#2563eb', sizes: [16, 512] }
const GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 1, 2, 3, 4, 250, 251, 252, 253, 254, 255])

async function seed() {
  await saveProject(project)
  await save(work, [ver('v1', null), ver('v2', 'v1')])
  await save(work3d)
  await putScene({ workId: 'w3', state: { assetId: 'm1' }, size: 1024, angles: ['front', 'side'], firedSig: 'sig', updatedAt: 9 })
  await putModel({ id: 'm1', projectId: 'p1', name: '몽이', kind: 'character', blob: new Blob([GLB], { type: 'model/gltf-binary' }), thumb: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), createdAt: 3 })
  await save(workStudio)
  await putDoc({ workId: 'ws', kind: 'print', body: studioBody, firedSig: 's', updatedAt: 4 })
  await save(workIcon)
  await putDoc({ workId: 'wi', kind: 'brand', body: iconBody, firedSig: 'i', updatedAt: 6 })
  await setKey('anthropic', 'sk-secret-value')
}

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer())

beforeEach(async () => {
  await clearAll()
})

describe('백업 내보내기와 가져오기', () => {
  test('지웠다가 가져오면 프로젝트, 작업, 판(예외 포함), 장면, 3D 파일, 스튜디오 문서가 그대로 돌아오고 키는 담기지 않는다', async () => {
    await seed()
    const text = backupText(await exportAll())
    expect(text).not.toContain('sk-secret-value')
    expect(JSON.parse(text)).not.toHaveProperty('keys')

    await clearAll()
    expect(await listProjects()).toEqual([])

    const count = await importAll(parseBackup(text))
    expect(count).toEqual({ projects: 1, works: 4, versions: 2, models: 1, docs: 2 })
    const [p] = await listProjects()
    expect(p.profile).toEqual(project.profile)
    expect((await listWorks()).map((w) => w.id).sort()).toEqual(['w1', 'w3', 'wi', 'ws'])
    const d = (await getDoc('ws'))!
    expect(d.kind).toBe('print')
    expect(d.body).toEqual(studioBody)
    expect(d.firedSig).toBe('s')
    const di = (await getDoc('wi'))!
    expect(di.kind).toBe('brand')
    expect(di.body).toEqual(iconBody)
    expect(di.firedSig).toBe('i')
    const vs = await listVersions('w1')
    expect(vs.map((v) => v.id)).toEqual(['v1', 'v2'])
    expect(vs[1].exceptions).toEqual([{ ruleId: 'R1', line: 1, col: 2, reason: '이유' }])
    expect(vs[1].violations[0].ruleId).toBe('R1')
    expect((await getScene('w3'))!.angles).toEqual(['front', 'side'])
    const [m] = await listModels('p1')
    expect(await bytes(m.blob)).toEqual(GLB)
    expect(m.blob.type).toBe('model/gltf-binary')
    expect(await bytes(m.thumb!)).toEqual(new Uint8Array([1, 2, 3]))
    // 키는 지운 채로 남는다
    expect(await getKeys()).toEqual({})
  })

  test('가져와도 지금 있는 키는 그대로, 같은 번호는 덮어쓰고 다른 것은 남는다', async () => {
    await seed()
    const text = backupText(await exportAll())
    await saveProject({ ...project, name: '바뀐 이름' })
    await saveProject({ ...project, id: 'p9', name: '다른 프로젝트' })
    await importAll(parseBackup(text))
    const all = await listProjects()
    expect(all.map((p) => p.name).sort()).toEqual(['다른 프로젝트', '프로젝트'])
    expect(await getKeys()).toEqual({ anthropic: 'sk-secret-value' })
  })

  const base = async () => {
    await seed()
    return JSON.parse(backupText(await exportAll()))
  }
  const rejects = async (mut: (b: any) => void, msg: RegExp) => {
    const b = await base()
    mut(b)
    expect(() => parseBackup(JSON.stringify(b))).toThrow(BackupError)
    expect(() => parseBackup(JSON.stringify(b))).toThrow(msg)
  }

  test('틀린 파일은 이유를 알리며 거절한다', async () => {
    expect(() => parseBackup('not json')).toThrow('JSON 파일이 아님')
    expect(() => parseBackup('{"format":"other"}')).toThrow('킬른에서 내보낸')
    await rejects((b) => (b.version = 9), /버전 9/)
    await rejects((b) => (b.keys = []), /키가 들어갈 수 없음/)
    await rejects((b) => (b.extra = 1), /알 수 없는 칸/)
    await rejects((b) => (b.projects[0].profile.accent = '#123456'), /색 짝/)
    await rejects((b) => (b.works[0].projectId = 'nope'), /프로젝트가 백업에 없음/)
    await rejects((b) => (b.works[0].currentId = 'nope'), /지금 판/)
    await rejects((b) => (b.versions[1].parentId = 'nope'), /부모 판/)
    await rejects((b) => (b.versions[0].workId = 'nope'), /속한 작업/)
    await rejects((b) => b.versions.push({ ...b.versions[0] }), /겹침/)
    await rejects((b) => (b.versions[0].exceptions[0].reason = 5), /예외 항목/)
    await rejects((b) => (b.scenes[0].workId = 'nope'), /속한 작업/)
    await rejects((b) => (b.models[0].blob.base64 = '!!!'), /파일을 읽지 못함/)
    await rejects((b) => (b.models[0].blob.base64 = btoa('PNG....')), /3D 파일\(glb\)이 아님/)
    await rejects((b) => (b.projects[0].id = '../x'), /번호 꼴/)
    await rejects((b) => (b.projects[0].dials = { hue: 400 }), /hue/)
    await rejects((b) => (b.projects[0].dials = { zoom: 1 }), /zoom/)
    await rejects((b) => (b.docs[1].workId = 'nope'), /속한 studio 작업/)
    await rejects((b) => (b.docs[0].body.mark = 'A B'), /마크 값/)
    await rejects((b) => (b.docs[0].body.sizes = [7]), /PNG 크기/)
    await rejects((b) => (b.docs[0].workId = 'w3'), /속한 아이콘 작업/)
    await rejects((b) => (b.version = 2), /아이콘 문서가 들어갈 수 없음/)
  })

  test('형식 1 백업(스튜디오 문서 칸이 없는 것)도 읽고, 옛 판 프로필은 올려서 담는다', async () => {
    const b = await (async () => {
      await seed()
      return JSON.parse(backupText(await exportAll()))
    })()
    b.version = 1
    delete b.docs
    b.works = b.works.filter((w: Work) => w.bench !== 'studio' && w.bench !== 'icon')
    const { version: _v, ...old } = b.projects[0].profile
    b.projects[0].profile = { version: 1, name: old.name, industry: old.industry, tagline: old.tagline, accent: old.accent, story: { oneLiner: '', problem: [], solution: [], traction: [], roadmap: [] } }
    await clearAll()
    const count = await importAll(parseBackup(JSON.stringify(b)))
    expect(count.docs).toBe(0)
    const [p] = await listProjects()
    expect((p.profile as { version: number }).version).toBe(2)
  })

  test('가져오는 도중 쓰기가 실패하면 아무것도 바뀌지 않는다', async () => {
    await seed()
    const before = (await listWorks()).length
    const bad = { ...work, id: undefined } as unknown as Work
    await expect(writeAll({ projects: [{ ...project, name: '새 이름' }], works: [bad], versions: [], scenes: [], models: [], docs: [] })).rejects.toThrow()
    expect((await listProjects())[0].name).toBe('프로젝트')
    expect((await listWorks()).length).toBe(before)
  })
})
