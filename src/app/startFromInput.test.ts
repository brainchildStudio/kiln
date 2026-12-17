import { beforeEach, describe, expect, it, vi } from 'vitest'

const createProject = vi.fn(async (name: string) => ({ id: 'p1', name: name || '이름 없는 프로젝트' }))
const importInto = vi.fn(async () => ({ id: 'w1' }))
const importFromUrl = vi.fn()
const removeProject = vi.fn(async (_id: string) => {})
vi.mock('../store/db', () => ({ removeProject: (id: string) => removeProject(id) }))
vi.mock('../store/projects', () => ({ createProject: (n: string) => createProject(n) }))
vi.mock('./example', () => ({ importInto: (...a: unknown[]) => (importInto as (...x: unknown[]) => unknown)(...a) }))
vi.mock('./urlImport', () => ({ importFromUrl: (...a: unknown[]) => importFromUrl(...a) }))

import { projectNameFor, routeFor, startFromInput } from './startFromInput'

beforeEach(() => vi.clearAllMocks())

describe('projectNameFor', () => {
  it('주소는 호스트, 파일은 확장자 없는 이름, 그 밖은 비움', () => {
    expect(projectNameFor({ kind: 'url', url: 'https://shop.example.com/a?b=1' })).toBe('shop.example.com')
    expect(projectNameFor({ kind: 'code', lang: 'html', code: 'x', name: 'landing.html' })).toBe('landing')
    expect(projectNameFor({ kind: 'image', image: 'data:', name: 'home.png' })).toBe('home')
    expect(projectNameFor({ kind: 'code', lang: 'react', code: 'x' })).toBe('')
    expect(projectNameFor({ kind: 'style' })).toBe('')
  })
})

describe('routeFor', () => {
  it('스타일은 스타일 탭, 붙여넣기와 그림은 프로젝트 첫 화면의 가져오기 시트', () => {
    expect(routeFor({ kind: 'style' }, 'p1')).toEqual({ to: '/p/p1/style' })
    expect(routeFor({ kind: 'paste' }, 'p1')).toEqual({ to: '/p/p1', entry: { kind: 'paste' } })
    expect(routeFor({ kind: 'image', image: 'data:x' }, 'p1')).toEqual({ to: '/p/p1', entry: { kind: 'image', image: 'data:x' } })
  })
  it('코드와 주소 성공은 결과 화면, 주소 실패는 오류와 함께 첫 화면', () => {
    expect(routeFor({ kind: 'code', lang: 'react', code: 'x' }, 'p1', { workId: 'w9' })).toEqual({ to: '/w/w9' })
    expect(routeFor({ kind: 'url', url: 'https://a.com/' }, 'p1', { workId: 'w9' })).toEqual({ to: '/w/w9' })
    expect(routeFor({ kind: 'url', url: 'https://a.com/' }, 'p1', { urlError: 'x' })).toEqual({ to: '/p/p1', entry: { kind: 'url', url: 'https://a.com/', error: 'x' } })
    // Figma 프레임 주소는 토큰이 필요해 Figma 가져오기 시트로
    const fig = 'https://www.figma.com/design/AbC123/Login?node-id=12-34'
    expect(routeFor({ kind: 'url', url: fig }, 'p1')).toEqual({ to: '/p/p1', entry: { kind: 'figma', url: fig } })
    expect(projectNameFor({ kind: 'url', url: fig })).toBe('Figma')
  })
})

describe('startFromInput', () => {
  it('코드 가져오기가 실패하면 방금 만든 프로젝트를 지우고 오류를 그대로 던진다', async () => {
    const boom = new Error('가져오기 실패')
    importInto.mockRejectedValueOnce(boom)
    await expect(startFromInput({ kind: 'code', lang: 'html', code: '<p>hi</p>', name: 'a.html' })).rejects.toBe(boom)
    expect(removeProject).toHaveBeenCalledWith('p1')
  })
  it('주소를 받은 뒤 가져오기가 실패해도 프로젝트를 지운다. 지우다 실패해도 처음 오류를 던진다', async () => {
    const boom = new Error('가져오기 실패')
    importFromUrl.mockResolvedValue({ ok: true, input: { name: 'n', lang: 'html', code: '<p/>' } })
    importInto.mockRejectedValueOnce(boom)
    removeProject.mockRejectedValueOnce(new Error('삭제 실패'))
    await expect(startFromInput({ kind: 'url', url: 'https://x.dev/p' })).rejects.toBe(boom)
    expect(removeProject).toHaveBeenCalledWith('p1')
  })
  it('성공하면 프로젝트를 지우지 않는다', async () => {
    await startFromInput({ kind: 'code', lang: 'html', code: '<p>hi</p>', name: 'a.html' })
    expect(removeProject).not.toHaveBeenCalled()
  })
  it('코드는 프로젝트를 만들고 가져와 결과 화면으로', async () => {
    const r = await startFromInput({ kind: 'code', lang: 'html', code: '<p>hi</p>', name: 'a.html' })
    expect(createProject).toHaveBeenCalledWith('a')
    expect(importInto).toHaveBeenCalledOnce()
    expect(r).toEqual({ to: '/w/w1' })
  })
  it('주소는 호스트 이름으로 만들고 가져오기에 성공하면 결과 화면으로', async () => {
    importFromUrl.mockResolvedValue({ ok: true, input: { name: 'n', lang: 'html', code: '<p/>' } })
    expect(await startFromInput({ kind: 'url', url: 'https://x.dev/p' })).toEqual({ to: '/w/w1' })
    expect(createProject).toHaveBeenCalledWith('x.dev')
  })
  it('주소 가져오기가 실패하면 프로젝트를 만들지 않고 오류만 돌려준다', async () => {
    importFromUrl.mockResolvedValue({ ok: false, error: 'boom' })
    const r = await startFromInput({ kind: 'url', url: 'https://x.dev/' })
    expect(createProject).not.toHaveBeenCalled()
    expect(importInto).not.toHaveBeenCalled()
    expect(r).toEqual({ to: '/', error: 'boom' })
  })
  it('Figma 주소는 가져오지 않고 프로젝트를 만들어 Figma 시트로', async () => {
    const fig = 'https://www.figma.com/design/AbC123/Login?node-id=12-34'
    const r = await startFromInput({ kind: 'url', url: fig })
    expect(importFromUrl).not.toHaveBeenCalled()
    expect(r).toEqual({ to: '/p/p1', entry: { kind: 'figma', url: fig } })
  })
  it('그림과 스타일은 가져오기 없이 프로젝트만 만든다', async () => {
    expect((await startFromInput({ kind: 'style' })).to).toBe('/p/p1/style')
    expect((await startFromInput({ kind: 'image', image: 'data:x' })).entry).toEqual({ kind: 'image', image: 'data:x' })
    expect(importInto).not.toHaveBeenCalled()
  })
})
