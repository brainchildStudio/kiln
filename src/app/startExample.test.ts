import { beforeEach, describe, expect, it, vi } from 'vitest'

const createProject = vi.fn(async (name: string) => ({ id: 'p1', name }))
const createExampleWork = vi.fn()
const removeProject = vi.fn(async (_id: string) => {})
vi.mock('../store/projects', () => ({ createProject: (n: string) => createProject(n) }))
vi.mock('../store/db', () => ({ removeProject: (id: string) => removeProject(id) }))
vi.mock('./example', () => ({ createExampleWork: (id: string) => createExampleWork(id) }))

import { startExample } from './startExample'

beforeEach(() => vi.clearAllMocks())

describe('startExample', () => {
  it('성공하면 시안 화면 주소를 돌려주고 프로젝트를 지우지 않는다', async () => {
    createExampleWork.mockResolvedValue({ id: 'w1' })
    expect(await startExample()).toBe('/w/w1')
    expect(createExampleWork).toHaveBeenCalledWith('p1')
    expect(removeProject).not.toHaveBeenCalled()
  })
  it('시안을 만들다 실패하면 방금 만든 프로젝트를 지우고 오류를 그대로 던진다', async () => {
    const boom = new Error('분석 실패')
    createExampleWork.mockRejectedValue(boom)
    await expect(startExample()).rejects.toBe(boom)
    expect(removeProject).toHaveBeenCalledWith('p1')
  })
  it('지우다 또 실패해도 처음 오류를 던진다', async () => {
    const boom = new Error('분석 실패')
    createExampleWork.mockRejectedValue(boom)
    removeProject.mockRejectedValueOnce(new Error('삭제 실패'))
    await expect(startExample()).rejects.toBe(boom)
  })
  it('프로젝트 만들기가 실패하면 지울 것이 없다', async () => {
    createProject.mockRejectedValueOnce(new Error('저장 실패'))
    await expect(startExample()).rejects.toThrow('저장 실패')
    expect(removeProject).not.toHaveBeenCalled()
  })
})
